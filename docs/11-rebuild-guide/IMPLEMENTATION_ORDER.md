# Implementation Order

Build LevelUP-2 in this sequence so each layer has its dependencies. Derived from runtime module graph (`api/src/modules/*`, `web/src/pages/*`) and [../01-product/FEATURE_CATALOG.md](../01-product/FEATURE_CATALOG.md).

Related: [DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md) · [MILESTONES.md](./MILESTONES.md) · [REBUILD_CHECKLIST.md](./REBUILD_CHECKLIST.md)

---

## Order (mandatory)

```text
1.  DB
2.  Auth
3.  Settings
4.  Students
5.  Questions
6.  Assessments
7.  Attempts
8.  Scoring
9.  Reports
10. Users
11. Notifications
12. Frontend shell
13. Student UI
14. Admin UI
15. Deploy
```

Do not invert: e.g. attempts before assessments/questions will block; student UI before auth/attempts will be empty shells.

---

## Phase detail

### 1. DB

| Deliverable | Source of truth |
|-------------|-----------------|
| Prisma schema + migrations | `api/prisma/schema.prisma`, `api/prisma/migrations/**` |
| Seed for local demos | `api/prisma/seed.ts` |
| Compose Postgres | `docker-compose.yml` |

**Exit:** migrate apply + seed; tables for school, users, students, grades, subjects, assessments, questions, attempts, sessions, notifications.

**Docs:** [../05-database/DATABASE_SCHEMA.md](../05-database/DATABASE_SCHEMA.md)

---

### 2. Auth

| Deliverable | Source |
|-------------|--------|
| Student REG login, admin password + TOTP + TD | `api/src/modules/auth/routes.ts` |
| JWT + refresh cookie + sessionVersion kick | `jwt.ts`, `auth-sessions.ts`, middleware |
| Rate limits on `/api/auth` | `app.ts` |

**Depends on:** DB (users, students, auth_sessions, trusted_devices).  
**Exit:** login/refresh/logout/me work; force-login; TOTP optional path.

---

### 3. Settings

| Deliverable | Source |
|-------------|--------|
| Grades + subjects CRUD (no delete) | `api/src/modules/settings/routes.ts` |
| Default school helper | `default-school.ts` |

**Depends on:** Auth (admin).  
**Exit:** admin can configure catalog.

---

### 4. Students

| Deliverable | Source |
|-------------|--------|
| CRUD, import CSV/XLSX, samples | `api/src/modules/students/routes.ts` |

**Depends on:** Settings (grades).  
**Exit:** roster + import upsert by registration ID.

---

### 5. Questions

| Deliverable | Source |
|-------------|--------|
| CRUD, import, image upload, samples | `api/src/modules/questions/routes.ts` |
| Local storage | `storage.ts` |

**Depends on:** Settings (grade/subject); Auth.  
**Exit:** bank populated for attempt draw.

---

### 6. Assessments

| Deliverable | Source |
|-------------|--------|
| CRUD, publish, close, subjects rounds | `api/src/modules/assessments/routes.ts` |
| Access helpers | `assessment-access.ts` |

**Depends on:** Settings, Questions (for meaningful publish).  
**Exit:** published in-window assessment for a grade.

---

### 7. Attempts

| Deliverable | Source |
|-------------|--------|
| Dashboard, start, discard, current, answer, submit | `api/src/modules/attempts/routes.ts` |
| Lifecycle finalize/discard | `attempt-lifecycle.ts` |
| Sweeper ~15s | `attempt-sweeper.ts`, `index.ts` |

**Depends on:** Auth (student), Assessments, Questions, Students.  
**Exit:** CP-3 / CP-4 / CP-5 behaviours (see critical paths).

---

### 8. Scoring

| Deliverable | Source |
|-------------|--------|
| Objective + subjective pipeline + OpenRouter | `api/src/lib/scoring/**` |
| Wired on answer path | attempts routes |

**Depends on:** Attempts (responses). Can stub AI early; keep heuristic first.  
**Exit:** `npm test` scoring suite green; review flags correct.

---

### 9. Reports

| Deliverable | Source |
|-------------|--------|
| Dashboard, list, student, export, prune, review score | `reports/routes.ts`, `service.ts` |

**Depends on:** Attempts + Scoring data.  
**Exit:** Excel export + review queue + prune guarded.

---

### 10. Users

| Deliverable | Source |
|-------------|--------|
| Admin users, password, avatar | `api/src/modules/users/routes.ts` |

**Depends on:** Auth, Storage. Can parallelize after Auth once school exists; place after reports only to match this blueprint order.  
**Exit:** multi-admin + session bump on reset.

---

### 11. Notifications

| Deliverable | Source |
|-------------|--------|
| createNotification hooks + API | `notifications.ts`, `modules/notifications/routes.ts` |

**Depends on:** Auth identities; events from assessments/attempts/auth.  
**Exit:** GET + read/read-all; creators on publish/submit/TOTP.

---

### 12. Frontend shell

| Deliverable | Source |
|-------------|--------|
| Vite app, router, auth provider, theme, API client | `web/src/App.tsx`, `auth.tsx`, `api.ts`, `theme.tsx` |
| Lazy routes + Suspense | `App.tsx` |

**Depends on:** Auth API (refresh/me).  
**Exit:** login pages route; guarded shells redirect correctly.

---

### 13. Student UI

| Deliverable | Pages |
|-------------|-------|
| Login, dashboard, assessment detail, quiz, complete | `student-login`, `student-dashboard`, `student-assessment-detail`, `assessment`, `complete` |
| Quiz session discard helpers | `quiz-session.ts` |

**Depends on:** Frontend shell + Attempts API.  
**Exit:** CP-2–CP-5 via UI.

---

### 14. Admin UI

| Deliverable | Pages |
|-------------|-------|
| Layout, dashboard, students, assessments, questions nested, users, reports, settings | `web/src/pages/admin/**` |
| Notification bell | `notification-bell.tsx` |

**Depends on:** Frontend shell + all admin APIs.  
**Exit:** Full admin journeys without raw API.

---

### 15. Deploy

| Deliverable | Source |
|-------------|--------|
| nginx + systemd examples | `deploy/**` |
| Production env + migrate deploy | [../10-devops/DEPLOYMENT.md](../10-devops/DEPLOYMENT.md) |

**Depends on:** Built `api/dist` + `web/dist`.  
**Exit:** CP-9 production smoke.

---

## Parallelization (safe)

| Parallel track | With |
|----------------|------|
| Users API | After Auth; before/after Reports OK |
| Notifications creators | Incrementally as events land |
| Frontend shell | Once Auth `me`/`refresh` exist |
| Scoring unit tests | Anytime after scoring modules exist |
| CI (net-new) | After `npm test` + builds exist |

**Unsafe parallel:** Student quiz UI before attempt discard/deadline rules; publish before question bank.

---

## Non-negotiable behaviours (enforce from Attempts onward)

Documented in root `README.md` and [../README.md](../README.md):

- Wall-clock `deadlineAt`; client countdown display-only  
- Leave/reload before deadline **discards** incomplete attempt  
- Deadline expiry **auto-submits**  
- No heartbeat / pause / tab-count / restart quota  
- Single API process (or sticky) for sweeper  
- Forward-only questions  
- One `SubjectAttempt` per `(studentId, assessmentId, subjectId)`
