# System Architecture

Source-of-truth overview of how LevelUP is composed and how requests flow at runtime. Derived from `api/src/`, `web/src/`, `docker-compose.yml`, and `HOW-TO-RUN.md`.

Related: [HIGH_LEVEL_ARCHITECTURE.md](./HIGH_LEVEL_ARCHITECTURE.md) · [LOW_LEVEL_ARCHITECTURE.md](./LOW_LEVEL_ARCHITECTURE.md) · [TECH_STACK.md](./TECH_STACK.md) · [../04-backend/API_ARCHITECTURE.md](../04-backend/API_ARCHITECTURE.md) · [../05-database/DATABASE_SCHEMA.md](../05-database/DATABASE_SCHEMA.md)

---

## 1. Product shape

LevelUP is **two standalone Node apps** plus Postgres. There is **no npm workspace** (`package.json` root description: install and run `api/` and `web/` separately).

| Process | Path | Default bind | Role |
|---------|------|--------------|------|
| API | `api/` | `HOST`/`PORT` → `0.0.0.0:3000` (`api/src/config/env.ts`, `api/src/index.ts`) | Express REST + Prisma + in-process attempt sweeper |
| Web | `web/` | Vite `0.0.0.0:5173` (`web/vite.config.ts`) | React SPA (student + admin) |
| Database | Docker service `db` | `5432:5432` (`docker-compose.yml`) | PostgreSQL 16 Alpine |

Compose comment and `HOW-TO-RUN.md`: API and web are **not** Dockerized for local-first workflow. Production Docker for api/web: **Not implemented in current project** (comment only in `docker-compose.yml`).

---

## 2. Runtime topology

```mermaid
flowchart LR
  Browser["Browser SPA<br/>web/ :5173"]
  API["Express API<br/>api/ :3000"]
  PG[(PostgreSQL<br/>:5432)]
  FS["Local uploads<br/>UPLOAD_DIR"]
  OR["OpenRouter HTTP<br/>optional"]

  Browser -->|"/api, /uploads proxy (dev)<br/>or VITE_API_URL"| API
  API --> PG
  API --> FS
  API -.->|"OPENROUTER_API_KEY set"| OR
```

### Dev proxy

`web/vite.config.ts` proxies `/api` and `/uploads` to `http://localhost:3000` so same-origin cookies work when `VITE_API_URL` is empty (`web/.env.example`).

### Production split hosts

Documented in `HOW-TO-RUN.md` / `docs/PRODUCTION-HOSTING.md`: static web + API on VPS behind nginx. Unit example: `deploy/levelup-api.service.example` (`NODE_ENV=production`, `node dist/index.js`).

---

## 3. API process internals

Entry: `api/src/index.ts` → `createApp()` from `api/src/app.ts` → listen → `startAttemptSweeper()`.

| Layer | Implementation | Source |
|-------|----------------|--------|
| HTTP framework | Express 4 | `api/package.json`, `app.ts` |
| Security headers | `helmet` (CORP `cross-origin`) | `app.ts` |
| CORS | origins from `CORS_ORIGIN` (comma-split), `credentials: true` | `app.ts` |
| Cookies | `cookie-parser` | `app.ts` |
| Body | `express.json({ limit: '2mb' })` | `app.ts` |
| Rate limit | global `/api` 120/min; `/api/auth` 20/min | `app.ts` |
| Static files | `/uploads` → `UPLOAD_DIR` | `app.ts` |
| Health | `GET /health` (no auth) | `app.ts` |
| Errors | `errorHandler` last | `app.ts`, `lib/errors.ts` |
| Background | attempt deadline sweeper every 15s | `lib/attempt-sweeper.ts` |
| Timeouts | `requestTimeout` / `headersTimeout` 10 min (+5s) for large exports | `index.ts` |
| Proxy trust | `trust proxy` = 1 | `app.ts` |

### Mounted routers (`app.ts`)

| Mount | Router module |
|-------|---------------|
| `/api/auth` | `modules/auth/routes.ts` (+ stricter rate limit) |
| `/api/students` | `modules/students/routes.ts` |
| `/api/questions` | `modules/questions/routes.ts` |
| `/api/assessments` | `modules/assessments/routes.ts` |
| `/api/settings` | `modules/settings/routes.ts` |
| `/api/notifications` | `modules/notifications/routes.ts` |
| `/api/attempts` | `modules/attempts/routes.ts` |
| `/api/reports` | `modules/reports/routes.ts` |
| `/api/users` | `modules/users/routes.ts` |

---

## 4. Web process internals

Entry: `web/src/main.tsx` → `App.tsx`.

| Concern | Implementation | Source |
|---------|----------------|--------|
| Routing | `react-router-dom` `BrowserRouter`, lazy routes | `App.tsx` |
| Server state | TanStack React Query | `App.tsx`, `lib/query-client.ts` |
| Auth session | `AuthProvider` + sessionStorage + refresh cookie | `lib/auth.tsx`, `lib/api.ts` |
| Theme | `ThemeProvider` | `lib/theme.tsx` |
| Toasts | `sonner` | `App.tsx` |
| UI kit | shadcn/Radix (new-york) | `components.json`, `components/ui/*` |
| API client | `fetch` wrapper with Bearer + cookie refresh | `lib/api.ts` |

Route map (authoritative): `web/src/App.tsx` — student login `/login`, student area `/student/*`, admin `/admin/*`.

---

## 5. Identity model (system-level)

| Actor | Persistence | JWT `role` / `typ` | Password |
|-------|-------------|-------------------|----------|
| Admin | `User` row, Prisma `Role` enum = `admin` only | `admin` | bcrypt hash on `User.passwordHash` |
| Student | `Student` row (not a `User`) | `student` (JWT only; not in Prisma `Role`) | None — login by `registrationId` |

See [../08-security/ROLES.md](../08-security/ROLES.md) and [../04-backend/AUTHENTICATION.md](../04-backend/AUTHENTICATION.md).

Auth tokens:

- **Access JWT** — `Authorization: Bearer`, signed with `JWT_SECRET`, TTL `JWT_EXPIRES_IN` (`lib/jwt.ts`).
- **Refresh** — opaque token in HttpOnly cookie `levelup_rt`, SHA-256 hashed in `AuthSession` (`lib/auth-sessions.ts`).
- **Trusted device** (admin MFA skip) — cookie `levelup_td`, hashed in `TrustedDevice`.

---

## 6. Multi-tenancy

Data is scoped by `schoolId` on most entities (`schema.prisma`). Runtime school resolution for admins without `schoolId` uses earliest school: `getDefaultSchoolId()` (`lib/default-school.ts`). School CRUD API: **Not implemented in current project** (schools created in `prisma/seed.ts`).

---

## 7. Core domain loops

### Assessment attempt

1. Student logs in → must have ≥1 published in-window assessment (`auth/routes.ts` + `assessment-access.ts`).
2. `POST /api/attempts/start` creates `SubjectAttempt` with wall-clock `deadlineAt`.
3. Answers via `POST .../answer`; forward-only `currentIndex`.
4. Leave early → `discard` deletes incomplete attempt; restart is fresh (`attempt-lifecycle.ts`).
5. Deadline → `finalizeAttempt(..., true)` via answer/current/submit handlers or sweeper (`attempt-sweeper.ts`).

### Subjective scoring

`lib/scoring/*` + answer path: local heuristic → optional OpenRouter → confidence gate → `needsReview` / admin review queue (`reports/routes.ts`).

### Notifications

In-app `Notification` rows created by `lib/notifications.ts` (no push/email provider in code).

### Audit

`AuditLog` model exists in Prisma; **no writers in `api/src/`**. See [../05-database/TABLE_DOCUMENTATION.md](../05-database/TABLE_DOCUMENTATION.md).

---

## 8. What is explicitly absent

| Capability | Status |
|------------|--------|
| npm workspaces / shared packages | Not implemented in current project |
| API/web Compose services | Not implemented in current project |
| S3 storage implementation | Stub throws (`lib/storage.ts`) |
| Email / SMS | Not implemented in current project |
| Analytics events | Not implemented in current project |
| Redis / queue / multi-instance sweeper | Not implemented in current project |
| Platform vs school admin roles | Collapsed to `admin` (migration `20260804020000_role_admin_avatar`) |
| Heartbeat / pause-resume / restart quota | Removed by migration `20260805020000_simplify_attempt_session`; residual enum values remain |

---

## 9. Single-process assumption

`deploy/levelup-api.service.example` and `README.md` state the in-process sweeper is **not multi-instance safe**. Horizontal scale without sticky routing: **Not implemented in current project**.
