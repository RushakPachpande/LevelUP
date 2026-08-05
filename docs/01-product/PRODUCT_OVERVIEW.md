# Product Overview — LevelUP

> Source of truth: `README.md`, `api/src/**`, `web/src/**`, `api/prisma/schema.prisma`, `api/prisma/seed.ts`.  
> Claims not present in those sources are marked **Not implemented in current project.**

---

## What LevelUP is

LevelUP is an intelligent school assessment platform. Students authenticate with a registration ID and take timed, multi-subject assessments. School admins manage students, question banks, assessments, scoring review, and Excel reports.

Runtime apps (from root `README.md`):

| App | Path | Role |
|-----|------|------|
| API | `api/` | Express + Prisma + PostgreSQL |
| Web | `web/` | Vite + React SPA (student + admin) |

`reference-apps/` is legacy reference only and is **not** part of the runtime.

---

## Product scope (implemented)

1. **Student access** — Registration-ID login; multi-assessment dashboard; sequential subject attempts; forward-only live quiz; wall-clock deadline with server auto-submit.
2. **Admin access** — Email/password login; optional TOTP MFA; trusted devices (24h); session list/revoke; force-login kick.
3. **Catalog & config** — Grades, subjects, nested question bank (8 question types), image upload (local storage), CSV/XLSX import for students and questions.
4. **Assessments** — Draft → publish → close; configurable timer, shuffle, passing score, window (`startsAt`/`endsAt`), subjects as ordered rounds.
5. **Scoring** — Objective auto-grade; subjective heuristic + OpenRouter AI; admin review queue + manual score.
6. **Reports** — Dashboard aggregates, filtered lists, student detail, streaming Excel export, temporary prune of attempt data.
7. **UX chrome** — In-app notifications, light/dark/system theme, admin shell navigation.

---

## Explicit non-scope (current project)

| Capability | Status |
|------------|--------|
| Email / SMTP / transactional mail | Not implemented in current project. |
| Payments / billing | Not implemented in current project. |
| Third-party product analytics (GA, Mixpanel, etc.) | Not implemented in current project. |
| Heartbeat / pause-resume / tab-switch tracking / restart quota | Not implemented (superseded; see attempt behaviour below). |
| S3 object storage | Stub only — throws if `STORAGE_PROVIDER=s3` (`api/src/lib/storage.ts`). |
| Student passwords / student MFA | Not implemented in current project. |
| Roles beyond `admin` / JWT `student` | Prisma `Role` enum is `admin` only; students are a separate `Student` model. |
| Forgot-password email | Not implemented in current project. |

---

## Core attempt behaviour (authoritative)

From root `README.md` and `api/src/lib/attempt-lifecycle.ts`, `api/src/lib/attempt-sweeper.ts`, `web/src/lib/quiz-session.ts`:

- Each subject attempt has a wall-clock **`deadlineAt`**. Client countdown is display-only.
- Expiry and **auto-submit** are confirmed by the API (`GET /current`, answer/submit, or in-API sweeper every ~15s).
- If a student **leaves or reloads** before the deadline, the incomplete attempt and answers are **discarded**; a new start is fresh. No heartbeat, pause/resume, tab-switch counting, or restart quota.
- If the **timer expires**, the attempt is **auto-submitted** with answers so far.
- MVP assumes a **single API process** (or sticky routing) for the in-process sweeper.
- Questions are **forward-only** (no return to previous questions).
- One `SubjectAttempt` per `(studentId, assessmentId, subjectId)`; discard clears and recreates.

---

## Users

| Persona | Identity | Auth |
|---------|----------|------|
| Student | `Student` row (`registrationId`) | Registration ID only → JWT `role: student` |
| Admin | `User` row (`email`, `role: admin`) | Email + password (+ optional TOTP / trusted device) → JWT `role: admin` |

Seeded demo (`api/prisma/seed.ts`): school `DEMO`, grades 5–8, subjects English / Mathematics / Science / Social Science, admin `admin@levelup.local` / `Admin@123`, students `REG{grade}00{n}`.

---

## High-level architecture

```
Browser (web/:5173)
  ├── Student routes (/login, /student/**)
  └── Admin routes (/admin/**)
        │
        ▼ credentials + Bearer JWT (sessionStorage)
        + HttpOnly refresh cookie (levelup_rt)
Express API (api/:3000) ── Prisma ── PostgreSQL
        │
        ├── Local disk uploads (/uploads)
        ├── OpenRouter (subjective grading, optional key)
        └── In-process attempt deadline sweeper (~15s)
```

---

## Primary routes (web)

| Path | Page |
|------|------|
| `/login` | Student login |
| `/student` | Multi-assessment dashboard |
| `/student/assessments/:assessmentId` | Subject rounds |
| `/student/assessment/:attemptId` | Live quiz |
| `/student/subject-complete` | After subject submit |
| `/student/complete` | Assessment complete thank-you |
| `/admin/login` | Admin login |
| `/admin` … `/admin/settings` | Admin shell (dashboard, students, assessments, questions nested, users, reports, settings) |

Source: `web/src/App.tsx`.

---

## API surface (mounts)

From `api/src/app.ts`:

| Mount | Module |
|-------|--------|
| `GET /health` | Health |
| `/api/auth` | Auth (+ rate limit 20/min) |
| `/api/students` | Students CRUD/import |
| `/api/questions` | Question bank/import/images |
| `/api/assessments` | Assessments lifecycle |
| `/api/settings` | Grades & subjects |
| `/api/notifications` | In-app notifications |
| `/api/attempts` | Student attempts & dashboard |
| `/api/reports` | Reports, export, review, prune |
| `/api/users` | Admin users, avatar, passwords |
| `/uploads` | Static local files |

Global `/api` rate limit: 120 req/min. JSON body limit 2mb.

---

## Data model snapshot

Key models in `api/prisma/schema.prisma`: `School`, `Grade`, `Subject`, `User`, `AuthSession`, `TrustedDevice`, `Student`, `Question`, `Assessment`, `AssessmentSubject`, `SubjectAttempt`, `AttemptResponse`, `Notification`, `AuditLog`.

Enums of note: `AssessmentStatus` (`draft` \| `published` \| `closed`), `AttemptStatus` (includes `paused`, `voided`, `not_started` — see business-logic docs for which values are actively used), `QuestionType` (8 types), `StudentAssessmentStatus`.

---

## Related docs

- [PRODUCT_REQUIREMENTS_DOCUMENT.md](./PRODUCT_REQUIREMENTS_DOCUMENT.md) — feature PRDs
- [FEATURE_CATALOG.md](./FEATURE_CATALOG.md) — feature ↔ code map
- [BUSINESS_RULES.md](./BUSINESS_RULES.md) — rules inventory
- [../06-business-logic/COMPLETE_BUSINESS_LOGIC.md](../06-business-logic/COMPLETE_BUSINESS_LOGIC.md)
- [../07-integrations/THIRD_PARTY_SERVICES.md](../07-integrations/THIRD_PARTY_SERVICES.md)
