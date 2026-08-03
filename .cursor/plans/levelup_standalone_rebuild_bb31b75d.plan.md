---
name: LevelUp Standalone Rebuild
overview: Rebuild LevelUp as two standalone TypeScript apps (`api/` Express + Prisma, `web/` Vite React SPA) with no monorepo/shared packages, local-first Postgres via Docker, and a phased path from scaffold → full PRD MVP. Domain concepts from the existing Nest/Prisma schema are reused; Nest, workspaces, and `@levelup/shared` are replaced.
todos:
  - id: phase-0-scaffold
    content: Scaffold standalone api/ + web/, Docker Postgres, Prisma initial migration + seed, rewrite HOW-TO-RUN; remove Nest/workspaces/shared
    status: completed
  - id: phase-1-auth
    content: Student RegID + admin email/password/TOTP JWT auth, session kick, protected SPA shells, notification stub
    status: completed
  - id: phase-2-admin-data
    content: Students/questions/assessments CRUD, CSV+Excel import with samples, grades/subjects settings, local uploads
    status: completed
  - id: phase-3-engine
    content: "Assessment engine: shuffle persistence, server timer, autosave, resume, auto-submit, anti-cheat + rate limits"
    status: completed
  - id: phase-4-reports
    content: Scoring (auto + manual + optional OpenRouter), reports + CSV/Excel, admin dashboard metrics
    status: completed
  - id: phase-5-polish
    content: Responsive polish, storage provider stub for cloud, production/Docker notes; leave audit/multi-school post-MVP
    status: completed
isProject: false
---

# LevelUp Standalone Rebuild Plan

## Decisions locked from your answers

- **Topology:** 1 Express API + 1 Vite React SPA (student + admin, role-based routes).
- **Folders:** top-level [`api/`](api/) and [`web/`](web/) — *not* separate `student/` / `admin/` apps (that conflicted with the single-SPA choice).
- **No monorepo:** each app owns its `package.json`, lockfile, and install. Root scripts (if any) are thin docs/convenience only — no npm workspaces, no `packages/shared`.
- **Stack:** TypeScript, Express, Prisma + Postgres (append-only migrations), Vite, Tailwind, shadcn/ui, Zod, React Router + TanStack Query, JWT Bearer (`Authorization` header) for static-host ↔ VPS CORS.
- **Node:** 24 LTS. **DB local:** Docker Postgres preferred.
- **Keep:** [`docs/`](docs/), [`reference-apps/`](reference-apps/) (read-only; remove later). **Replace:** Nest [`apps/api`](apps/api), current [`apps/web`](apps/web), [`packages/shared`](packages/shared), root workspaces.
- **Reuse (not rewrite blindly):** existing Prisma domain shape in [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma) (students, questions, assessments, subject attempts with `questionOrder` / `optionOrders`, responses) — port into new `api/prisma` and extend.

## Target architecture

```mermaid
flowchart LR
  subgraph staticHost [Static Host]
    Web["web Vite SPA"]
  end
  subgraph vps [VPS later]
    API["api Express"]
    PG[(Postgres)]
    Uploads["local uploads"]
  end
  Web -->|"CORS + VITE_API_URL + JWT"| API
  API --> PG
  API --> Uploads
```

**Local-first today:** Docker runs only Postgres; `api` and `web` run on the host with hot reload. Docker for API/web and production hardening come after MVP (scaffolded carefully, not blocking Phase 1).

## App layout

```
LevelUP/
  api/                 # Express + Prisma (own package.json)
    prisma/
      schema.prisma
      migrations/      # never overwrite; new migration per change
      seed.ts
    src/
      index.ts
      app.ts
      config/
      middleware/      # auth, roles, rate-limit, error, cors
      modules/         # auth, students, questions, assessments, attempts, reports, uploads, notifications, settings
      lib/             # prisma, jwt, scoring, storage, openrouter
  web/                 # Vite + React + Tailwind + shadcn (own package.json)
    src/
      main.tsx
      App.tsx
      lib/             # api client, auth, query
      components/ui/   # shadcn
      features/        # student/*, admin/*
      pages/
  docs/                # existing PRD/BRD
  reference-apps/      # untouched reference
  docker-compose.yml   # db service for local; api/web later
```

## Data model (Prisma) — key extensions beyond current schema

Port current models, then add/adjust:

| Area | Change |
|------|--------|
| **Grades** | `Grade` table (label, sortOrder, isActive); seed 5–8. Students/assessments/questions reference `gradeId` (or keep `grade` int FK-backed by Grade for simplicity). |
| **Subjects** | `Subject` table (code, name, sortOrder, isActive); seed English, Mathematics, Science, Social Science. Assessment subject sequence admin-configurable via join table order. |
| **School** | Keep single default school in seed; schema retains `schoolId` for future multi-school (no multi-tenant UI in MVP). |
| **Admin 2FA** | `totpSecret`, `totpEnabled` on `User`. |
| **Sessions** | `sessionVersion` (or `tokenVersion`) on Student/User — increment on new login to invalidate prior JWTs (kick old session). |
| **Assessment settings** | `showScoresToStudent` boolean; per-subject timer overrides optional; visibility dates. |
| **Subjective scoring** | Response fields: `isCorrect`, `needsReview`, `aiScore`, `aiFeedback`, `manualScore`, `scoredBy`. |
| **In-app notifications** | `Notification` (user/student target, type, readAt, payload). |
| **Uploads** | Store paths/URLs on question content JSON; files under `api/uploads` via a `StorageProvider` interface (`LocalStorage` now, `S3Storage` stub later). |

**Migrations rule:** every schema edit → `prisma migrate dev` creating a new folder under `prisma/migrations/`. Never edit applied migration SQL in place.

## Auth and security

- **Student:** Registration ID → JWT (role `student`). Generic login error (no reason leak).
- **Admin:** email + password → optional TOTP step (authenticator apps via `otplib`). JWT role `admin` / `school_admin`.
- **Cross-origin:** CORS allowlist from env; JWT in memory/localStorage + `Authorization: Bearer` (cookies awkward across static host + VPS domains).
- **Session kick:** on login, bump `sessionVersion`; middleware rejects JWTs with stale version. Client shows “signed in elsewhere” and forces re-login. New login UI warns if an active session exists (confirm → proceed and kick).
- **Timer:** server stores `deadlineAt` at subject start; client displays remaining = `deadlineAt - serverNow`; auto-submit endpoint is authoritative.
- **Resume:** restore `questionOrder`, `optionOrders`, `currentIndex`, remaining time from `deadlineAt`.
- **Anti-cheat (MVP):** rate limits (express-rate-limit); block paste on assessment; tab-blur / visibility warnings logged client-side and optionally pinged to API; no full proctoring.
- **Audit logs:** schema stub OK; full UI **post-MVP**.

## Assessment engine rules (MVP)

- Fixed progression by admin-configured subject order (seeded default: Eng → Math → Sci → Social).
- One attempt per subject; completed locked; no skip / no go-back / no edit previous.
- Shuffle questions + options when enabled; order persisted on attempt create.
- Autosave every answer submit (answer, timestamps, timeSpent, browser/device/network/IP).
- Auto-submit on timeout; thank-you / subject-complete screens; scores shown only if `showScoresToStudent`.

## Scoring

- **Objective** (MCQ, T/F, numerical, image MCQ/selection): auto-grade on submit.
- **Short/long text:** mark `needsReview`; admin manual score; optional **OpenRouter** call when `OPENROUTER_API_KEY` set (simple compare/grade prompt) — feature-flagged, never required for local demo.

## Frontend (single SPA)

- Routes roughly: `/login` (student), `/student/*`, `/admin/login`, `/admin/*`.
- React Router + TanStack Query + thin typed fetch client (`VITE_API_URL`).
- Tailwind + shadcn; **basic palette** for prototype (CSS variables); richer brand later.
- Fully responsive; assessment UI optimized for tablet/desktop first, usable on mobile.
- Admin: dashboard cards, students (CSV/Excel import + sample downloads), question bank (all types + image upload), assessments config, reports + CSV/Excel export, settings (grades/subjects, score visibility), in-app notification bell.
- Student: login → dashboard → instructions → one-question flow → subject complete → next → assessment complete.

## Phase-wise delivery

### Phase 0 — Scaffold (local runnable skeleton)
- Create standalone `api/` and `web/`; remove workspace coupling from root (delete/replace `apps/*`, `packages/shared` usage).
- `docker-compose.yml` with Postgres only; `api/.env.example`, `web/.env.example`.
- Prisma schema v1 + initial migration + seed (school, grades 5–8, 4 subjects, demo admin, demo students, sample questions, one published assessment).
- Health check + CORS + Zod error handling.
- Rewrite [`HOW-TO-RUN.md`](HOW-TO-RUN.md) for the new layout (Node 24, Docker DB, separate installs).

### Phase 1 — Auth + shells (prototype)
- Student RegID login + admin email/password (+ TOTP enroll/verify).
- JWT + sessionVersion kick behavior.
- Empty student/admin layouts and protected routes.
- In-app notification model + unread badge (stub events).

### Phase 2 — Admin data
- Students CRUD + CSV/Excel import/export samples.
- Question bank CRUD + bulk import + local image upload.
- Grades/subjects settings (seeded, editable).
- Assessment create/configure/publish/close (`showScoresToStudent`, timers, shuffle, dates, subject order, questions per subject).

### Phase 3 — Assessment engine
- Start/resume subject attempt; server timer; autosave; no back/skip; shuffle persistence; auto-submit; subject/assessment completion screens.
- Anti-cheat basics + API rate limits.

### Phase 4 — Scoring + reports
- Objective auto-score; subjective review queue; optional OpenRouter.
- Reports (student / grade / assessment / question) + CSV/Excel export.
- Admin dashboard metrics (students, questions, assessments, active sessions, completion %, averages).

### Phase 5 — Polish MVP
- Responsive QA pass, empty/error states, sample seed completeness.
- Storage provider interface documented for future S3/R2.
- Notes for multi-school, Dockerizing api/web, production env (without blocking local).

### Post-MVP (explicitly later)
- Full audit log UI, multi-school tenancy, cloud buckets, Docker production compose, email/SMS, PDF exports, advanced proctoring.

## What we deliberately will not do
- Edit anything under [`reference-apps/`](reference-apps/).
- Keep NestJS or `@levelup/shared`.
- Overwrite Prisma migrations.
- Build separate student/admin frontends.
- Require OpenRouter for the app to run.

## Success criteria for “MVP done”
- Student can log in, complete all subjects with resume/autosave/timer, and see completion (and scores only when admin enables).
- Admin can manage students/questions/assessments and export CSV/Excel reports.
- `api` and `web` install/run independently; Postgres via Docker; schema changes only via new migrations.
- Frontends configured solely via `VITE_API_URL` for future static hosting against a VPS API.
