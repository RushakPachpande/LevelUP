# High-Level Architecture

Logical view of LevelUP for rebuild planning. Sources: `api/src/app.ts`, `api/src/index.ts`, `web/src/App.tsx`, `api/prisma/schema.prisma`, `HOW-TO-RUN.md`.

Related: [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) · [LOW_LEVEL_ARCHITECTURE.md](./LOW_LEVEL_ARCHITECTURE.md) · [DEPENDENCY_GRAPH.md](./DEPENDENCY_GRAPH.md)

---

## 1. Architectural style

| Attribute | Current project |
|-----------|-----------------|
| Topology | Two deployable apps + one database |
| API style | REST JSON over Express routers |
| Persistence | PostgreSQL via Prisma Client |
| Frontend | SPA (React 19 + Vite), client-side routing |
| Auth | JWT access + rotating refresh sessions + optional admin TOTP |
| Jobs | In-process timer (attempt sweeper), not a job queue |
| File storage | Local filesystem (`STORAGE_PROVIDER=local`); S3 stub only |

---

## 2. Context diagram

```mermaid
C4Context
  title LevelUP context (logical)

  Person(student, "Student", "Logs in with registration ID")
  Person(admin, "Admin", "Email/password + optional TOTP")

  System_Boundary(levelup, "LevelUP") {
    System(web, "Web SPA", "Vite + React")
    System(api, "API", "Express + Prisma")
    SystemDb(db, "PostgreSQL", "Prisma migrations")
  }

  System_Ext(openrouter, "OpenRouter", "Optional subjective grading")

  Rel(student, web, "HTTPS / browser")
  Rel(admin, web, "HTTPS / browser")
  Rel(web, api, "JSON + cookies + Bearer")
  Rel(api, db, "SQL via Prisma")
  Rel(api, openrouter, "HTTPS when key set")
```

---

## 3. Bounded capabilities (modules)

API modules under `api/src/modules/*/routes.ts`:

| Module | Audience | Responsibility |
|--------|----------|----------------|
| `auth` | Public + authed | Login, refresh, logout, me, sessions, trusted devices, TOTP |
| `students` | Admin (+ public sample downloads) | CRUD, import, school-name facets |
| `questions` | Admin (+ public sample downloads) | CRUD, image upload, import |
| `assessments` | Admin | CRUD, publish, close, subject links |
| `settings` | Admin | Grades and subjects CRUD |
| `notifications` | Authed (admin or student) | List / mark read |
| `attempts` | Student | Dashboard, start, current Q, answer, submit, discard |
| `reports` | Admin | Dashboard stats, lists, export, review queue, prune |
| `users` | Admin | Admin user CRUD, password, avatar |

Web page groups (`web/src/pages/`):

| Area | Routes (`App.tsx`) |
|------|--------------------|
| Student auth | `/login` |
| Student app | `/student`, `/student/assessments/:assessmentId`, `/student/assessment/:attemptId`, complete pages |
| Admin auth | `/admin/login` |
| Admin app | `/admin` layout: dashboard, students, assessments (+ nested questions), users, reports, settings |

---

## 4. Request path (happy path)

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Vite/SPA
  participant A as Express
  participant P as Prisma/PG

  B->>W: Navigate / student or admin UI
  W->>A: POST /api/auth/*/login (credentials include)
  A->>P: Validate actor + create AuthSession
  A-->>W: access JWT + Set-Cookie refresh
  W->>A: API calls Authorization Bearer
  A->>A: requireAuth verifies JWT + session + sessionVersion
  A->>P: Domain queries/mutations
  A-->>W: JSON
```

Refresh: SPA calls `POST /api/auth/refresh` with cookie (`web/src/lib/api.ts`); API rotates refresh family (`lib/auth-sessions.ts`).

---

## 5. Data domains (high level)

```mermaid
erDiagram
  School ||--o{ User : has
  School ||--o{ Student : has
  School ||--o{ Grade : has
  School ||--o{ Subject : has
  School ||--o{ Assessment : has
  School ||--o{ Question : has
  Assessment ||--o{ AssessmentSubject : includes
  Assessment ||--o{ SubjectAttempt : attempted_as
  Student ||--o{ SubjectAttempt : takes
  SubjectAttempt ||--o{ AttemptResponse : answers
  Question ||--o{ AttemptResponse : answered_by
  User ||--o{ AuthSession : sessions
  Student ||--o{ AuthSession : sessions
  User ||--o{ TrustedDevice : devices
```

Full schema: [../05-database/DATABASE_SCHEMA.md](../05-database/DATABASE_SCHEMA.md).

---

## 6. Cross-cutting concerns

| Concern | Where handled |
|---------|----------------|
| AuthZ | `requireAuth` / `requireAdmin` / `requireStudent` (`middleware/auth.ts`) |
| Validation | Zod via `validateBody` / `validateQuery` (`middleware/validate.ts`) |
| Errors | `AppError` + Prisma/Zod/multer mapping (`lib/errors.ts`) |
| School scoping | `req.auth.schoolId` on admin routes; student scoped by own id |
| Rate limiting | `express-rate-limit` on `/api` and `/api/auth` (`app.ts`) |
| Uploads | Multer + `lib/storage.ts` + `lib/upload-limits.ts` |
| Scoring | `lib/scoring/*` invoked from attempts answer path |
| Notifications | `lib/notifications.ts` |
| Config | Zod-parsed env (`config/env.ts`) |

---

## 7. Deployment modes documented in repo

| Mode | Description | Source |
|------|-------------|--------|
| Local | Docker Postgres + host Node for api/web | `HOW-TO-RUN.md`, `docker-compose.yml` |
| Production VPS | nginx static web + systemd Node API + DB | `docs/PRODUCTION-HOSTING.md`, `deploy/*` |
| Serverless / k8s / managed PaaS | Not implemented in current project | — |

---

## 8. Non-goals of current architecture

- Shared UI/API monorepo packages
- Real-time websockets
- Out-of-process workers
- Multi-school admin console with school provisioning APIs
- Student password accounts

These are **Not implemented in current project.**
