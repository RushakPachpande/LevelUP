---
name: LevelUp Platform Architecture
overview: Greenfield multi-tenant assessment SaaS with a React client and a dedicated NestJS API over PostgreSQL. Students authenticate with Registration ID; admins with email/password. MVP covers the full assessment engine, admin tooling, and CSV/Excel reporting.
todos:
  - id: scaffold
    content: "Scaffold monorepo: NestJS API, React/Vite web, shared package, Prisma, Docker Compose"
    status: completed
  - id: tenancy-auth
    content: Implement schools, admin email/password auth, student Registration ID auth, JWT + TenantGuard
    status: completed
  - id: students-questions
    content: Student management + question bank (all MVP types, images, CSV/Excel import)
    status: completed
  - id: assessment-engine
    content: Assessment config + server-authoritative attempt engine (timer, shuffle, autosave, resume)
    status: completed
  - id: admin-reports
    content: Admin dashboard, reports, CSV/Excel export, active session monitoring
    status: completed
  - id: hardening
    content: Audit logs, rate limiting, seeds, E2E happy path, deploy compose on VPS shape
    status: completed
isProject: false
---

# LevelUp – Client/Server Architecture Plan

## Decisions locked

| Decision | Choice |
|---|---|
| Architecture | Dedicated API + PostgreSQL; frontend talks only to API |
| Tenancy | Multi-tenant SaaS (school-isolated data) |
| Admin auth | Email + password |
| Subjective answers | Store only in MVP (no auto-score); manual review later |
| MVP question types | All PRD-supported types (not future-ready ones) |
| API framework | **NestJS** (modular modules, guards, DI fit multi-tenant SaaS) |
| Frontend | React + Vite + TypeScript + Tailwind + shadcn/ui (per PRD) |
| ORM | Prisma |
| Deploy | Docker Compose on Hostinger VPS |

## High-level architecture

```mermaid
flowchart LR
  subgraph clients [Clients]
    StudentUI[Student Web]
    AdminUI[Admin Web]
  end
  subgraph api [NestJS API]
    Auth[Auth Module]
    Assess[Assessment Engine]
    Admin[Admin Modules]
    Reports[Reports]
  end
  DB[(PostgreSQL)]
  Storage[Object Storage]
  StudentUI --> Auth
  AdminUI --> Auth
  Auth --> DB
  Assess --> DB
  Admin --> DB
  Admin --> Storage
  Reports --> DB
```

- One SPA serves both student and admin routes (`/login`, `/assess/*`, `/admin/*`).
- API is the only data plane: REST (JSON), JWT bearer tokens, rate limiting.
- No direct client→DB access.

## Monorepo layout

```
LevelUP/
  apps/
    web/          # React + Vite
    api/          # NestJS
  packages/
    shared/       # Zod schemas, enums, DTOs shared by web + api
  docs/           # existing PRD/BRD
  docker-compose.yml
```

## Multi-tenancy model

Every business row is scoped by `school_id`. Isolation is enforced in the API (NestJS guards + Prisma middleware), not by separate DBs per school.

**Roles**

- `platform_admin` — create/manage schools, cross-tenant ops
- `school_admin` — students, questions, assessments, reports for one school
- `student` — Registration ID login within one school

**Uniqueness**

- Registration ID unique **per school** `(school_id, registration_id)`
- Admin email unique globally (or per school if preferred at implementation — default global)

```mermaid
erDiagram
  schools ||--o{ users : has
  schools ||--o{ students : has
  schools ||--o{ questions : has
  schools ||--o{ assessments : has
  assessments ||--o{ assessment_subjects : has
  students ||--o{ attempts : has
  attempts ||--o{ responses : has
  questions ||--o{ responses : answered_by
```

## Auth

**Students**

- POST `/auth/student/login` `{ schoolSlug | schoolCode, registrationId }`
- Validate: student exists, active, assessment available for their grade
- Issue short-lived JWT (`role=student`, `schoolId`, `studentId`)
- Failure: generic error (no reason disclosure, per PRD)

**Admins**

- POST `/auth/admin/login` `{ email, password }`
- bcrypt hashed passwords, JWT (`role=platform_admin|school_admin`, `schoolId?`)
- Refresh optional for MVP; access token + httpOnly cookie or Bearer — **Bearer in memory + refresh cookie** default

**Guards**

- `JwtAuthGuard`, `RolesGuard`, `TenantGuard` (inject `schoolId` from token; reject cross-tenant IDs)

## Core domain modules (API)

| Module | Responsibility |
|---|---|
| `auth` | Student + admin login, JWT |
| `schools` | Tenant CRUD (platform admin) |
| `students` | CRUD, CSV/Excel import, activate/deactivate |
| `questions` | Question bank + image upload + bulk import |
| `assessments` | Config: subjects, timers, shuffle, dates, visibility, passing score |
| `attempts` | Start/resume/submit subject, timer, autosave |
| `responses` | Per-question save (answer, timestamps, device meta) |
| `reports` | Student/grade/school/assessment/question reports + CSV/Excel export |
| `audit` | Admin/action audit logs |
| `storage` | Question images (local S3-compatible or disk for VPS MVP) |

## Assessment engine (critical path)

Per PRD rules, server-authoritative:

1. Fixed subject order: English → Math → Science → Social Science  
2. One attempt per subject; completed subjects locked  
3. One question at a time; no skip / back / edit  
4. Shuffle question order + options at attempt start; persist shuffle seed/order on attempt so resume is stable  
5. Autosave on each submit: answer, timestamp, question time, session/browser/device/network meta  
6. Per-subject countdown; warning at configurable threshold; **server-side deadline** (`started_at + duration`); client timer is UX only; auto-submit when deadline passed  
7. Resume: restore subject, next unanswered question index, remaining time from server deadline, prior responses  

Endpoints (illustrative):

- `GET /student/dashboard`
- `POST /attempts/subjects/:subjectId/start`
- `GET /attempts/current` (resume payload)
- `POST /attempts/current/answers` (autosave + advance)
- `POST /attempts/current/submit`

Correct answers **never** sent to the student client during an attempt. Scoring for objective types runs on submit; short/long text stored as `pending_review`.

## MVP question types (all PRD-supported)

Single MCQ, Multiple MCQ, True/False, Numerical, Short Text, Long Text, Image MCQ, Image Selection.

Stored as typed JSON payload (`type` + `content` + `options` + `correctAnswer` where applicable). Subjective correct answers optional/null; scoring skipped until later manual review.

## Frontend structure

```
apps/web/src/
  routes/
    student/   # login, dashboard, instructions, assessment, completion
    admin/     # dashboard, students, questions, assessments, reports, settings, audit
  features/    # feature folders aligned to API modules
  components/ui/  # shadcn
```

- Student UX: large timer, one question, clear progress, mobile-first  
- Admin UX: tables, import wizards, config forms, report exports  
- Visual direction: follow existing product branding when assets exist; until then keep a clean educational look without purple-gradient / cream-serif AI defaults

## Non-functional (MVP targets toward PRD NFRs)

- Stateless API → horizontal scale behind reverse proxy  
- Indexes on `(school_id, …)`, attempt/response hot paths  
- Rate limit login + answer endpoints  
- HTTPS via reverse proxy (Caddy/Nginx)  
- Audit logs for admin mutations  
- Soft target: API p95 &lt; 500ms on VPS; load-test path documented for 10k concurrent (connection pooling, read replicas later)

## Delivery phases

**Phase 0 – Scaffold**  
Monorepo, NestJS + Prisma + Postgres, React app, Docker Compose, shared package, CI-ready scripts.

**Phase 1 – Tenancy + Auth**  
Schools, admin email/password, student Registration ID login, tenant guards.

**Phase 2 – Question bank + Students**  
CRUD, image upload, CSV/Excel import, filters.

**Phase 3 – Assessment config + Engine**  
Publish assessment, start/resume/autosave/timer/auto-submit, all question renderers.

**Phase 4 – Admin dashboards + Reports**  
Metrics cards, exports CSV/Excel, active session monitoring (polling).

**Phase 5 – Hardening**  
Audit logs, rate limits, backup story, seed data, basic E2E for login→complete subject.

## Explicitly out of MVP (per PRD)

AI question generator, teacher/parent portals, certificates, leaderboard, offline mode, native mobile apps, PDF export, audio/video/drag-drop/match/ordering/fill-blank/coding question types, adaptive assessments, AI proctoring.

## Key files to create first

- [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma) — tenancy + assessment schema  
- [`apps/api/src/modules/attempts/`](apps/api/src/modules/attempts/) — engine  
- [`apps/web/src/routes/student/assessment.tsx`](apps/web/src/routes/student/assessment.tsx) — attempt UI  
- [`docker-compose.yml`](docker-compose.yml) — `api`, `web`, `db`
