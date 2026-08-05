# Low-Level Architecture

Concrete modules, middleware order, auth session mechanics, attempt lifecycle, and storage. Sources cited per section.

Related: [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) · [../04-backend/MIDDLEWARE.md](../04-backend/MIDDLEWARE.md) · [../06-business-logic/COMPLETE_BUSINESS_LOGIC.md](../06-business-logic/COMPLETE_BUSINESS_LOGIC.md)

---

## 1. API boot sequence

From `api/src/index.ts`:

1. Import `createApp`, `env`, `startAttemptSweeper`.
2. `createApp()` builds Express stack.
3. `app.listen(env.PORT, env.HOST, ...)`.
4. On listen callback: `startAttemptSweeper()`.
5. Set `server.requestTimeout = 10 * 60 * 1000` and `headersTimeout = EXPORT_TIMEOUT_MS + 5000`.

---

## 2. Express middleware stack (`createApp`)

Order in `api/src/app.ts`:

1. `trust proxy` = 1
2. `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })`
3. `cors({ origin: CORS_ORIGIN.split..., credentials: true, exposedHeaders: ['Content-Disposition'] })`
4. `cookieParser()`
5. `express.json({ limit: '2mb' })`
6. Static `/uploads` → `path.resolve(env.UPLOAD_DIR)`
7. `GET /health`
8. `app.use('/api', limiter)` — 120 req / 60s
9. Route mounts (auth gets additional `authLimiter` 20/60s)
10. `errorHandler`

---

## 3. Auth middleware algorithm

File: `api/src/middleware/auth.ts`.

```mermaid
flowchart TD
  A[Authorization Bearer present?] -->|no| U401[401 Unauthorized]
  A -->|yes| B[verifyToken JWT_SECRET]
  B --> C{payload.sid?}
  C -->|no| U401b[401 SESSION_INVALID]
  C -->|yes| D[Load AuthSession by sid]
  D --> E{session exists and absoluteExpiresAt > now?}
  E -->|no| REV[401 SESSION_REVOKED]
  E -->|yes| F{revokedAt set and no replacedById?}
  F -->|yes| REV
  F -->|no| G{typ student?}
  G -->|yes| H[Load Student: active + sessionVersion match + session.studentId]
  G -->|no| I[Load User: active + sessionVersion match + session.userId]
  H --> OK[req.auth = payload; next]
  I --> OK
```

`requireRoles(...roles)` / `requireAdmin` / `requireStudent` check `req.auth.role` (`JwtRole`: `'student' | 'admin'` from `lib/jwt.ts`).

### Router-level guards

| Router | Guard | Notes |
|--------|-------|-------|
| `students` | `use(requireAuth, requireAdmin)` after sample routes | Samples public |
| `questions` | same pattern | Samples public |
| `assessments`, `settings`, `reports`, `users` | `use(requireAuth, requireAdmin)` | All routes |
| `notifications` | `use(requireAuth)` | Any JWT role |
| `attempts` | per-route `requireAuth, requireStudent` | |
| `auth` | mixed | login/refresh public; others requireAuth |

---

## 4. Session / cookie constants

File: `api/src/lib/auth-sessions.ts`.

| Constant | Value | Meaning |
|----------|-------|---------|
| `REFRESH_COOKIE` | `levelup_rt` | HttpOnly refresh |
| `TRUSTED_DEVICE_COOKIE` | `levelup_td` | HttpOnly trusted device |
| `REFRESH_ABS_MS` | 7 days | Absolute session lifetime |
| `REFRESH_IDLE_MS` | 7 days | Idle/`expiresAt` window (reset on rotate) |
| `TRUSTED_DEVICE_MS` | 24 hours | Trusted device TTL |
| Cookie flags | `httpOnly`, `sameSite: 'lax'`, `path: '/'`, `secure` iff `NODE_ENV === 'production'` | |

Refresh rotation: create new `AuthSession` same `familyId`, mark old `revokedAt` + `replacedById`. Reuse of replaced token → `revokeFamily` + throw `REUSE`.

Single-session: login calls `revokeStudentSessions` / `revokeUserSessions`, increments `sessionVersion` on actor.

---

## 5. JWT payload

`api/src/lib/jwt.ts`:

```ts
{
  sub: string;           // userId or studentId
  role: 'student' | 'admin';
  schoolId: string | null;
  sid: string;           // AuthSession.id
  sessionVersion?: number;
  typ: 'student' | 'admin';
}
```

Signed with `env.JWT_SECRET`, `expiresIn: env.JWT_EXPIRES_IN`.

---

## 6. Attempt lifecycle (code paths)

File: `api/src/lib/attempt-lifecycle.ts` + `modules/attempts/routes.ts` + `lib/attempt-sweeper.ts`.

| Function | Behavior |
|----------|----------|
| `isTimeExpired` | `deadlineAt <= now` |
| `discardIncompleteAttempt` | Deletes attempt if status `in_progress` or `paused` |
| `discardAllIncompleteAttemptsForStudent` | Force-login path |
| `finalizeAttempt` | Sets `submitted` / `auto_submitted`, scores from responses, notifications, may set `Student.status = completed` |
| Sweeper | Every 15s: up to 100 `in_progress` with `deadlineAt <= now` → `finalizeAttempt(id, true)` |

### AttemptStatus enum vs usage

Prisma enum (`schema.prisma`): `not_started`, `in_progress`, `paused`, `voided`, `submitted`, `auto_submitted`.

| Value | Written by current `api/src`? | Notes |
|-------|-------------------------------|-------|
| `in_progress` | Yes — create on start | Default on model |
| `submitted` / `auto_submitted` | Yes — `finalizeAttempt` | |
| `paused` | No status write found | Still **read** in discard/finalize/start/submit guards |
| `voided` | No references in `api/src` | Enum leftover |
| `not_started` | Not written on `SubjectAttempt` | Used for `Student.status` reset in `POST /api/reports/prune` |

---

## 7. Answer scoring pipeline (low level)

Invoked from `POST /api/attempts/:attemptId/answer` (`modules/attempts/routes.ts`) via `lib/scoring` exports.

Objective types → `scoreObjective` (`scoring/objective.ts`).

Subjective (`short_text` / `long_text`) → `gradeSubjectiveAnswer` (`scoring/subjective-pipeline.ts`):

1. Heuristic short-circuit (`text-heuristic.ts`, thresholds in `scoring/types.ts`).
2. Else OpenRouter if `OPENROUTER_API_KEY` (`openrouter-grader.ts`).
3. Confidence ≥ `AI_CONFIDENCE_THRESHOLD` (0.8) auto-accept; else `needsReview`.

Admin manual score: `POST /api/reports/...` review endpoint updates `AttemptResponse` and recomputes attempt score (`reports/routes.ts`).

---

## 8. Storage provider

`api/src/lib/storage.ts`:

| `STORAGE_PROVIDER` | Class | Behavior |
|--------------------|-------|----------|
| `local` (default) | `LocalStorageProvider` | Writes under `UPLOAD_DIR`, URL `/uploads/{key}` |
| `s3` | `S3StorageProviderStub` | Throws “not configured yet” |

Path traversal guarded by `resolveSafe`.

---

## 9. Notifications helpers

`api/src/lib/notifications.ts`:

- `createNotification` → `prisma.notification.create`
- `notifySchoolAdmins` → active `Role.admin` users with `schoolId` match **or** `schoolId: null`

---

## 10. Web client low-level

| File | Role |
|------|------|
| `web/src/lib/api.ts` | `API_URL = import.meta.env.VITE_API_URL \|\| ''`; credentials include; 401 → refresh once |
| `web/src/lib/auth.tsx` | sessionStorage key `levelup.auth`; boot refresh if empty |
| `web/src/lib/quiz-session.ts` | Client quiz helpers (discard on leave — see frontend docs) |
| `web/vite.config.ts` | Dev proxy `/api`, `/uploads` → `:3000`; code-splitting groups |

---

## 11. Error envelope

`AppError` → `{ error, code? }` with HTTP status (`lib/errors.ts`). Zod → 400 + `details`. Multer size → 400 with size message from `UPLOAD_LIMITS`. Unmapped → 500 `{ error: 'Internal server error' }`.

---

## 12. Prisma client

Singleton `export const prisma = new PrismaClient()` (`lib/prisma.ts`). No middleware/extensions registered in that file.
