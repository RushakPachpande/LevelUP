# Feature Catalog — LevelUP

> Each feature maps to concrete source. Hooks column lists React Query / custom hooks actually used; many pages use `useQuery`/`useMutation` inline.  
> “Services” = API modules / lib modules (no separate Nest-style service layer except `reports/service.ts`).

---

## F01 — Student Registration ID login

| Field | Detail |
|-------|--------|
| **Purpose** | Authenticate students by registration ID |
| **Files** | `api/src/modules/auth/routes.ts`, `api/src/lib/auth-sessions.ts`, `api/src/lib/jwt.ts`, `api/src/lib/assessment-access.ts`, `api/src/lib/registration-id.ts` (CRUD only), `web/src/pages/student-login.tsx`, `web/src/lib/auth.tsx`, `web/src/lib/api.ts`, `web/src/lib/registration-id.ts` |
| **Routes** | Web: `/login`. API: `POST /api/auth/student/login` |
| **Components** | `StudentLoginPage`; confirm dialog for force |
| **Hooks** | `useAuth()` → `loginStudent` |
| **Services** | Auth router; `listActiveAssessmentsForStudent`; session helpers |
| **DB tables** | `students`, `auth_sessions`, `assessments` (gate) |
| **APIs** | `POST /api/auth/student/login` |
| **Permissions** | Public → JWT student |
| **Dependencies** | Active student; published in-window assessment |
| **States** | Idle / submitting / force-confirm / authenticated |
| **Validation** | Body `registrationId` min 1; no REG_ID_PATTERN on login |
| **Business rules** | Case-insensitive match; single session; force discard incomplete |
| **Edge cases** | `NO_ASSESSMENT`; `ACTIVE_ASSESSMENT` vs `ACTIVE_SESSION` |

---

## F02 — Admin login + TOTP + trusted devices

| Field | Detail |
|-------|--------|
| **Purpose** | Admin MFA-capable authentication |
| **Files** | `api/src/modules/auth/routes.ts`, `api/src/lib/auth-sessions.ts`, `web/src/pages/admin-login.tsx`, `web/src/pages/admin/settings.tsx` (TOTP/sessions UI), `web/src/lib/auth.tsx` |
| **Routes** | Web: `/admin/login`. API: `POST /api/auth/admin/login`, `/api/auth/admin/totp/*`, `/api/auth/trusted-devices*` |
| **Components** | `AdminLoginPage`; settings security cards |
| **Hooks** | `useAuth()` → `loginAdmin` |
| **Services** | Auth router; otplib; qrcode |
| **DB tables** | `users`, `auth_sessions`, `trusted_devices`, `notifications` |
| **APIs** | Login; totp setup/cancel/enable/disable; trusted-devices GET/DELETE |
| **Permissions** | Login public; TOTP/devices admin |
| **Dependencies** | Active `User`; optional prior TOTP setup |
| **States** | credentials \| totp; force-confirm |
| **Validation** | Email/password Zod; TOTP code checks |
| **Business rules** | TD 24h skips TOTP; rememberDevice only when totpVerified; logout keeps TD cookie |
| **Edge cases** | Replace TOTP requires password+code; disable revokes all devices |

---

## F03 — Session management / force-login / kick

| Field | Detail |
|-------|--------|
| **Purpose** | Single-session enforcement and admin session hygiene |
| **Files** | `api/src/lib/auth-sessions.ts`, `api/src/middleware/auth.ts`, `api/src/modules/auth/routes.ts`, `web/src/lib/auth.tsx`, `web/src/lib/api.ts`, login pages, `settings.tsx` |
| **Routes** | `POST /api/auth/refresh`, `/logout`, `GET /me`, `/sessions*`, trusted-devices |
| **Components** | Settings sessions list; force dialogs on login |
| **Hooks** | Auth provider bootstrap/refresh; API 401 retry |
| **Services** | `rotateRefreshSession`, revoke helpers |
| **DB tables** | `auth_sessions`, `users.sessionVersion`, `students.sessionVersion` |
| **APIs** | As routes |
| **Permissions** | Sessions/devices: admin; logout/me: any auth |
| **Dependencies** | F01/F02 |
| **States** | Active / revoked / replaced / kicked |
| **Validation** | Own session for delete |
| **Business rules** | Force bypasses 409 then always revoke+bump; refresh reuse → family revoke |
| **Edge cases** | `SESSION_KICKED`, `REFRESH_REUSE`; access JWT grace after rotation |

---

## F04 — Student dashboard & multi-assessment

| Field | Detail |
|-------|--------|
| **Purpose** | List and open grade-scoped published assessments |
| **Files** | `api/src/modules/attempts/routes.ts`, `api/src/lib/assessment-access.ts`, `web/src/pages/student-dashboard.tsx`, `web/src/pages/student-assessment-detail.tsx` |
| **Routes** | `/student`, `/student/assessments/:assessmentId`; `GET /api/attempts/dashboard`, `GET /api/attempts/dashboard/:assessmentId` |
| **Components** | Dashboard list cards; detail rounds list |
| **Hooks** | `useQuery` for dashboard endpoints; `useAuth` |
| **Services** | Access helpers; rollup status |
| **DB tables** | `assessments`, `assessment_subjects`, `subject_attempts`, `students`, `grades`, `subjects` |
| **APIs** | Dashboard GETs |
| **Permissions** | Student |
| **Dependencies** | Published assessments; student grade |
| **States** | Assessment rollup: available \| in_progress \| completed; subject: locked \| available \| in_progress \| completed |
| **Validation** | Window codes on detail |
| **Business rules** | Sequential subjects; scores if `showScoresToStudent` |
| **Edge cases** | Empty list; empty subjects → rollup completed |

---

## F05 — Subject attempt start / discard / live quiz / submit

| Field | Detail |
|-------|--------|
| **Purpose** | Timed forward-only subject attempt lifecycle |
| **Files** | `api/src/modules/attempts/routes.ts`, `api/src/lib/attempt-lifecycle.ts`, `web/src/pages/assessment.tsx`, `web/src/lib/quiz-session.ts`, `web/src/pages/complete.tsx` |
| **Routes** | `/student/assessment/:attemptId`, `/student/subject-complete`, `/student/complete`; API start/discard/current/answer/submit |
| **Components** | `AssessmentPage`, `SubjectCompletePage`, `AssessmentCompletePage` |
| **Hooks** | Query/mutation for current/answer/discard; quiz session helpers |
| **Services** | Lifecycle discard/finalize/shuffle |
| **DB tables** | `subject_attempts`, `attempt_responses`, `questions`, `students`, `notifications` |
| **APIs** | `POST /start`, `POST /:id/discard`, `GET /:id/current`, `POST /:id/answer`, `POST /:id/submit` |
| **Permissions** | Student; own attempt |
| **Dependencies** | F04, F06, F07, question bank |
| **States** | AttemptStatus in_progress → submitted \| auto_submitted; client quiz entering/active |
| **Validation** | Prior subject done; questions exist; not already completed |
| **Business rules** | Unique triple key; `resumed` always false; no restart quota; strip correctAnswer |
| **Edge cases** | Reload discard; empty answer allowed server-side; `/submit` unused by student UI |

---

## F06 — Timer & auto-submit sweeper

| Field | Detail |
|-------|--------|
| **Purpose** | Server deadline enforcement |
| **Files** | `api/src/lib/attempt-sweeper.ts`, `api/src/lib/attempt-lifecycle.ts` (`isTimeExpired`), `api/src/index.ts`, `web/src/pages/assessment.tsx` |
| **Routes** | N/A (background); enforced on attempt routes |
| **Components** | Countdown in `AssessmentPage` |
| **Hooks** | Interval tick in assessment page |
| **Services** | `startAttemptSweeper` |
| **DB tables** | `subject_attempts.deadlineAt`, status, scores |
| **APIs** | Indirect via current/answer/discard/start/submit |
| **Permissions** | Server process |
| **Dependencies** | F05 |
| **States** | Countdown display; expired finalize |
| **Validation** | Auto submit rejected if not expired |
| **Business rules** | Wall-clock; ~15s poll; take 100; display-only client |
| **Edge cases** | `paused` not swept; `warningMinutes` unused for tones |

---

## F07 — Subjective/objective scoring + review queue + manual score

| Field | Detail |
|-------|--------|
| **Purpose** | Auto + AI + human scoring |
| **Files** | `api/src/lib/scoring/**`, answer path in attempts routes, `api/src/modules/reports/routes.ts`, `web/src/pages/admin/reports.tsx` |
| **Routes** | Scoring on answer; `GET /api/reports/review-queue`, `POST /api/reports/responses/:id/score` |
| **Components** | Review section in Reports page |
| **Hooks** | Admin report queries/mutations |
| **Services** | objective, subjective-pipeline, openrouter-grader, heuristics |
| **DB tables** | `attempt_responses`, `subject_attempts` |
| **APIs** | Answer (implicit); review-queue; score |
| **Permissions** | Answer: student; review: admin |
| **Dependencies** | Optional `OPENROUTER_API_KEY` |
| **States** | needsReview true/false; scored fields |
| **Validation** | manualScore 0–1 |
| **Business rules** | Score priority manual→ai→isCorrect; thresholds in `scoring/types.ts` |
| **Edge cases** | No key → needsReview; low confidence keeps score |

---

## F08 — Admin students CRUD + import

| Field | Detail |
|-------|--------|
| **Purpose** | Roster management |
| **Files** | `api/src/modules/students/routes.ts`, `web/src/pages/admin/students.tsx`, registration-id libs, upload-limits |
| **Routes** | `/admin/students`; `/api/students*` |
| **Components** | `StudentsPage`; sheets/dialogs; import |
| **Hooks** | Debounced search (`use-debounce.ts`); React Query |
| **Services** | Students router (CSV/Excel parse) |
| **DB tables** | `students`, `grades` |
| **APIs** | GET/POST/PATCH/DELETE, import, school-names, samples |
| **Permissions** | Admin (samples public) |
| **Dependencies** | Grades |
| **States** | isActive; list filters |
| **Validation** | REG_ID_PATTERN; grade in school |
| **Business rules** | Upsert import by reg ID |
| **Edge cases** | DELETE API without UI; deactivate via PATCH |

---

## F09 — Assessments lifecycle

| Field | Detail |
|-------|--------|
| **Purpose** | Configure and open/close exams |
| **Files** | `api/src/modules/assessments/routes.ts`, `web/src/pages/admin/assessments.tsx`, `assessment-detail.tsx` |
| **Routes** | `/admin/assessments`, `/admin/assessments/:id`; publish/close APIs |
| **Components** | Assessments list/detail; create/edit sheet |
| **Hooks** | React Query mutations for publish/close |
| **Services** | Assessments router; `createNotification` |
| **DB tables** | `assessments`, `assessment_subjects`, `notifications` |
| **APIs** | List/get/create/patch; `POST /:id/publish`, `POST /:id/close` |
| **Permissions** | Admin |
| **Dependencies** | Grade, subjects |
| **States** | draft → published ↔ closed (republish allowed) |
| **Validation** | Zod config fields; subjectIds |
| **Business rules** | Default draft; student visibility published+window |
| **Edge cases** | No delete; notify acting admin only |

---

## F10 — Questions bank (nested) + import + images

| Field | Detail |
|-------|--------|
| **Purpose** | Grade/subject question bank in assessment-round UI |
| **Files** | `api/src/modules/questions/routes.ts`, `api/src/lib/storage.ts`, `web/src/pages/admin/questions.tsx`, `web/src/lib/question-types.ts`, `web/src/lib/media.ts` |
| **Routes** | `/admin/assessments/:assessmentId/rounds/:subjectId/questions`; `/api/questions*` |
| **Components** | `QuestionsPage`; type editors; import dialog |
| **Hooks** | React Query; file size assert |
| **Services** | Questions router; `storage` |
| **DB tables** | `questions` |
| **APIs** | CRUD, upload-image, import, samples |
| **Permissions** | Admin (samples public) |
| **Dependencies** | Local storage; assessment context for UI/import |
| **States** | QuestionStatus active/inactive |
| **Validation** | Types; import context match; image MIME/size |
| **Business rules** | assessmentId not stored; bank keyed by grade+subject |
| **Edge cases** | DELETE without UI; S3 throws; Drive URL resolve in UI |

---

## F11 — Grades & subjects settings

| Field | Detail |
|-------|--------|
| **Purpose** | School catalog configuration |
| **Files** | `api/src/modules/settings/routes.ts`, `web/src/pages/admin/settings.tsx`, `api/src/lib/default-school.ts` |
| **Routes** | `/admin/settings`; `/api/settings/grades*`, `/subjects*` |
| **Components** | Settings page sections |
| **Hooks** | React Query |
| **Services** | Settings router |
| **DB tables** | `grades`, `subjects` |
| **APIs** | GET/POST/PATCH grades & subjects |
| **Permissions** | Admin |
| **Dependencies** | School |
| **States** | isActive |
| **Validation** | Unique level/label/code/name; level/code immutable on patch |
| **Business rules** | sortOrder defaults |
| **Edge cases** | Deactivate vs delete (no delete) |

---

## F12 — Admin users + avatars + password flows

| Field | Detail |
|-------|--------|
| **Purpose** | Admin account lifecycle |
| **Files** | `api/src/modules/users/routes.ts`, `web/src/pages/admin/users.tsx`, `web/src/pages/admin/layout.tsx`, storage |
| **Routes** | `/admin/users`; `/api/users*` |
| **Components** | `UsersPage`; layout avatar/password menus |
| **Hooks** | React Query; auth user refresh |
| **Services** | Users router; bcrypt; storage |
| **DB tables** | `users` |
| **APIs** | List/create/patch; reset-password; me/change-password; me/avatar |
| **Permissions** | Admin |
| **Dependencies** | Local storage for avatars |
| **States** | isActive; avatarUrl |
| **Validation** | Password min 8; email unique; cannot deactivate self |
| **Business rules** | Reset bumps sessionVersion |
| **Edge cases** | Users list not school-filtered; no forgot-email |

---

## F13 — Reports dashboard / lists / student report / Excel / prune

| Field | Detail |
|-------|--------|
| **Purpose** | Operational reporting and data reset |
| **Files** | `api/src/modules/reports/routes.ts`, `api/src/modules/reports/service.ts`, `web/src/pages/admin/reports.tsx`, `web/src/pages/admin/dashboard.tsx`, `api/src/index.ts` (timeouts) |
| **Routes** | `/admin`, `/admin/reports`; `/api/reports/*` |
| **Components** | Dashboard tiles; Reports filters/tables/export/prune/review |
| **Hooks** | React Query |
| **Services** | `reports/service.ts` aggregates + ExcelJS writer |
| **DB tables** | students, questions, assessments, subject_attempts, attempt_responses |
| **APIs** | dashboard, filters, list, student/:id, export, prune, review-queue, responses/:id/score |
| **Permissions** | Admin |
| **Dependencies** | Attempt data; F07 for review |
| **States** | List types; pass/fail vs passingScore |
| **Validation** | prune password + confirm; export format xlsx |
| **Business rules** | Done = submitted/auto_submitted; prune temporary |
| **Edge cases** | averageTimeMinutes not tiled; long export timeout |

---

## F14 — In-app notifications

| Field | Detail |
|-------|--------|
| **Purpose** | In-app event inbox |
| **Files** | `api/src/lib/notifications.ts`, `api/src/modules/notifications/routes.ts`, creators in auth/attempts/assessments/lifecycle, `web/src/components/notification-bell.tsx` |
| **Routes** | Bell in admin layout; `/api/notifications` |
| **Components** | `NotificationBell` |
| **Hooks** | Poll query every 30s |
| **Services** | `createNotification`, `notifySchoolAdmins` |
| **DB tables** | `notifications` |
| **APIs** | GET /, POST /:id/read, POST /read-all |
| **Permissions** | Any authenticated |
| **Dependencies** | Event creators |
| **States** | readAt null/unread |
| **Validation** | Target-scoped |
| **Business rules** | Types: assessment_started/submitted/completed/published/closed; TOTP security notices |
| **Edge cases** | No student bell UI; no email/push |

---

## F15 — Theme toggle + admin shell chrome

| Field | Detail |
|-------|--------|
| **Purpose** | Admin chrome + theming |
| **Files** | `web/src/lib/theme.tsx`, `web/src/components/theme-toggle.tsx`, `web/src/pages/admin/layout.tsx`, `web/src/App.tsx`, `web/src/main.tsx` |
| **Routes** | `/admin/*` layout wrapper |
| **Components** | `AdminLayout`, `ThemeToggle`, `ThemeProvider`, nav, user menu |
| **Hooks** | `useTheme` (from theme.tsx); auth gate |
| **Services** | None (client-only theme) |
| **DB tables** | None (avatar via users) |
| **APIs** | Indirect me/logout/avatar/password/notifications |
| **Permissions** | Client redirects non-admin |
| **Dependencies** | F02, F12, F14 |
| **States** | light \| dark \| system |
| **Validation** | N/A |
| **Business rules** | localStorage `levelup.theme`; default light |
| **Edge cases** | Toggle sets explicit light/dark not system |

---

## Cross-cutting infrastructure (not separate PRD features)

| Name | Files | Notes |
|------|-------|-------|
| App bootstrap | `api/src/app.ts`, `index.ts`, `web/src/main.tsx` | Helmet, CORS, rate limits, sweeper |
| Errors | `api/src/lib/errors.ts` | AppError + handlers |
| Validate | `api/src/middleware/validate.ts` | Zod |
| Default school | `api/src/lib/default-school.ts` | First school by createdAt |
| Storage | `api/src/lib/storage.ts` | Local; S3 stub |
| OpenRouter | `api/src/lib/scoring/openrouter-grader.ts` | External AI |
| Seed | `api/prisma/seed.ts` | Demo data |
| AuditLog | `schema.prisma` | Model present; product analytics/email/payments: Not implemented |
