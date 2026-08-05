# Backend Architecture

Source-of-truth blueprint for the LevelUP API (`api/`). Derived only from code under `api/src/`.

## Runtime entry

| File | Role |
|------|------|
| [`api/src/index.ts`](../../api/src/index.ts) | Creates the Express app, listens on `env.HOST`:`env.PORT`, starts the attempt sweeper, configures long request timeouts for report exports |
| [`api/src/app.ts`](../../api/src/app.ts) | Builds the Express application: security middleware, CORS, JSON body, rate limits, static uploads, health, mounts routers, global error handler |

### Server timeouts ([`api/src/index.ts`](../../api/src/index.ts))

- `EXPORT_TIMEOUT_MS = 10 * 60 * 1000` (10 minutes)
- `server.requestTimeout = EXPORT_TIMEOUT_MS`
- `server.headersTimeout = EXPORT_TIMEOUT_MS + 5_000`
- Comment in source: large report exports (1000+ students × 40+ Q/subject) can take several minutes

### Process startup side effects

On listen success:

1. Log: `LevelUp API listening on http://${HOST}:${PORT}`
2. Call `startAttemptSweeper()` from [`api/src/lib/attempt-sweeper.ts`](../../api/src/lib/attempt-sweeper.ts)

## Configuration ([`api/src/config/env.ts`](../../api/src/config/env.ts))

Zod-parsed `process.env`:

| Variable | Required | Default | Notes |
|----------|----------|---------|-------|
| `DATABASE_URL` | yes | — | Prisma connection string |
| `JWT_SECRET` | yes | — | min length 16 |
| `JWT_EXPIRES_IN` | no | `15m` | Access JWT TTL |
| `PORT` | no | `3000` | |
| `HOST` | no | `0.0.0.0` | Comment: use `127.0.0.1` behind nginx in production |
| `UPLOAD_DIR` | no | `./uploads` | Local file root |
| `CORS_ORIGIN` | no | `http://localhost:5173` | Comma-separated origins |
| `OPENROUTER_API_KEY` | no | `''` | Empty disables AI grading path that needs a key |
| `OPENROUTER_MODEL` | no | `openai/gpt-4o-mini` | |
| `STORAGE_PROVIDER` | no | `local` | enum: `local` \| `s3` (`s3` is a stub that throws) |

## Layering

```
index.ts
  └── createApp() (app.ts)
        ├── helmet, cors, cookieParser, express.json(2mb)
        ├── rate limiters
        ├── GET /health, static /uploads
        ├── /api/* routers (modules/*/routes.ts)
        └── errorHandler (lib/errors.ts)

modules/*/routes.ts
  ├── middleware: requireAuth / requireAdmin / requireStudent / validateBody
  ├── lib/* domain helpers
  └── prisma (lib/prisma.ts)
```

There is **no** separate controller/service layer for most modules. Handlers live in route files. Exceptions:

- Reports list/filter/export logic: [`api/src/modules/reports/service.ts`](../../api/src/modules/reports/service.ts)
- Scoring: [`api/src/lib/scoring/`](../../api/src/lib/scoring/)
- Auth sessions: [`api/src/lib/auth-sessions.ts`](../../api/src/lib/auth-sessions.ts)
- Attempt lifecycle: [`api/src/lib/attempt-lifecycle.ts`](../../api/src/lib/attempt-lifecycle.ts)
- Assessment access windows: [`api/src/lib/assessment-access.ts`](../../api/src/lib/assessment-access.ts)

## HTTP surface (mount map)

From [`api/src/app.ts`](../../api/src/app.ts):

| Mount | Router | Rate limit |
|-------|--------|------------|
| `GET /health` | inline | none (outside `/api`) |
| `/uploads` | `express.static(UPLOAD_DIR)` | none |
| `/api/*` | all API routes | **120 req / 60s** |
| `/api/auth` | `authRouter` | **additional 20 req / 60s** |
| `/api/students` | `studentsRouter` | 120/min via `/api` |
| `/api/questions` | `questionsRouter` | 120/min |
| `/api/assessments` | `assessmentsRouter` | 120/min |
| `/api/settings` | `settingsRouter` | 120/min |
| `/api/notifications` | `notificationsRouter` | 120/min |
| `/api/attempts` | `attemptsRouter` | 120/min |
| `/api/reports` | `reportsRouter` | 120/min |
| `/api/users` | `usersRouter` | 120/min |

Cross-cutting app middleware order:

1. `trust proxy = 1`
2. `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })`
3. `cors({ origin: CORS_ORIGIN split/trim, credentials: true, exposedHeaders: ['Content-Disposition'] })`
4. `cookieParser()`
5. `express.json({ limit: '2mb' })`
6. Static + health
7. Rate limits + routers
8. `errorHandler`

## Module map

| Module | Path | Primary consumers |
|--------|------|-------------------|
| Auth | `modules/auth/routes.ts` | Students + admins (login, refresh, MFA, sessions) |
| Students | `modules/students/routes.ts` | Admin CRUD + import; public sample downloads |
| Questions | `modules/questions/routes.ts` | Admin CRUD, image upload, import; public samples |
| Assessments | `modules/assessments/routes.ts` | Admin CRUD, publish, close |
| Settings | `modules/settings/routes.ts` | Grades + subjects |
| Attempts | `modules/attempts/routes.ts` | Student assessment taking |
| Reports | `modules/reports/routes.ts` + `service.ts` | Admin dashboards, export, prune, review |
| Users | `modules/users/routes.ts` | Admin user management + avatar |
| Notifications | `modules/notifications/routes.ts` | In-app notifications for auth’d users |

## Data access

- Single Prisma client: [`api/src/lib/prisma.ts`](../../api/src/lib/prisma.ts) — `export const prisma = new PrismaClient()`
- Unique-constraint mapping: [`api/src/lib/prisma-errors.ts`](../../api/src/lib/prisma-errors.ts) → HTTP 409 `DUPLICATE`

## Background work

Only in-process background job: **attempt sweeper** (15s interval). See [BACKGROUND_JOBS.md](./BACKGROUND_JOBS.md).

**Not implemented in current project:** Redis/Bull queues, cron packages, email/SMS workers, webhook delivery workers, out-of-process job runners.

## Storage

[`api/src/lib/storage.ts`](../../api/src/lib/storage.ts):

- `local`: writes under `UPLOAD_DIR`, public URL `/uploads/{key}`
- `s3`: stub — `save`/`delete` throw “S3 storage is not configured yet”

Upload size caps: [`api/src/lib/upload-limits.ts`](../../api/src/lib/upload-limits.ts)

| Kind | Limit |
|------|-------|
| Avatar | 5 MB |
| Question image | 10 MB |
| Import (CSV/XLSX) | 15 MB |

## Scoring pipeline (overview)

Answer grading on `POST /api/attempts/:attemptId/answer`:

1. `scoreObjective` for MCQ / numerical / true-false / image types
2. For `short_text` / `long_text`: `gradeSubjectiveAnswer` (heuristic → OpenRouter → fallback review)
3. For other `needsReview` with API key: `scoreWithOpenRouter` + `applyAiGradingResult`

Details: [SERVICES.md](./SERVICES.md) scoring section.

## Auth model (overview)

- Access: Bearer JWT (`Authorization: Bearer …`), signed with `JWT_SECRET`, claims in [`api/src/lib/jwt.ts`](../../api/src/lib/jwt.ts)
- Refresh: httpOnly cookie `levelup_rt` (opaque, hashed in DB)
- Trusted device (admin MFA skip): cookie `levelup_td` (24h)
- Session rows: `AuthSession` via [`api/src/lib/auth-sessions.ts`](../../api/src/lib/auth-sessions.ts)
- Single-active-session enforced via `sessionVersion` + revoke-on-login

Details: [AUTHENTICATION.md](./AUTHENTICATION.md), [AUTHORIZATION.md](./AUTHORIZATION.md).

## Error model (overview)

Central handler [`api/src/lib/errors.ts`](../../api/src/lib/errors.ts) `errorHandler`. See [ERROR_HANDLING.md](./ERROR_HANDLING.md).

## Related docs in this folder

| Doc | Contents |
|-----|----------|
| [API_REFERENCE.md](./API_REFERENCE.md) | Endpoint catalog |
| [ENDPOINT_DOCUMENTATION.md](./ENDPOINT_DOCUMENTATION.md) | Exhaustive per-endpoint reference |
| [REQUEST_RESPONSE_EXAMPLES.md](./REQUEST_RESPONSE_EXAMPLES.md) | Example payloads |
| [AUTHENTICATION.md](./AUTHENTICATION.md) | Login, JWT, refresh, MFA, cookies |
| [AUTHORIZATION.md](./AUTHORIZATION.md) | Roles and route guards |
| [SERVICES.md](./SERVICES.md) | Lib services (scoring, storage, notifications, …) |
| [MIDDLEWARE.md](./MIDDLEWARE.md) | Auth + validate + app middleware |
| [BACKGROUND_JOBS.md](./BACKGROUND_JOBS.md) | Attempt sweeper |
| [ERROR_HANDLING.md](./ERROR_HANDLING.md) | Codes and shapes |
