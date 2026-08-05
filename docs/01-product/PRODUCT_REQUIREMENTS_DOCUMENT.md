# Product Requirements Document — LevelUP

> Reverse-engineered from `api/src/**`, `web/src/**`, `api/prisma/schema.prisma`, root `README.md`.  
> Do **not** use `docs/_archive/PRD.md` for resume/heartbeat behaviour — it is outdated.  
> Absent capabilities: **Not implemented in current project.**

---

## Document control

| Field | Value |
|-------|--------|
| Product | LevelUP (school assessment platform) |
| Audience | Rebuild / LevelUP-2 blueprint |
| Roles | Student (`Student` model), Admin (`User.role = admin`) |
| Analytics events | Not implemented in current project. |

---

# Feature 1 — Student Registration ID login

### Purpose
Allow a pre-provisioned student to sign in with only a registration ID and receive a JWT session when at least one assessment is available for their grade.

### Problem solved
Students need frictionless exam-day access without passwords.

### User story
As a student, I enter my registration ID so I can reach my assessment dashboard when my school has published assessments for my grade.

### Acceptance criteria
- [ ] Active student found by case-insensitive trimmed `registrationId` can obtain `{ token, user }`.
- [ ] Inactive/missing student → 401 Invalid credentials.
- [ ] No published in-window assessment for grade → 403 `NO_ASSESSMENT`.
- [ ] Active auth session without `force` → 409 with `requiresForce` (`ACTIVE_SESSION` or `ACTIVE_ASSESSMENT`).
- [ ] `force: true` revokes prior sessions; if incomplete attempt, discards them; mints new session.

### Functional requirements
1. `POST /api/auth/student/login` body `{ registrationId, force? }` (`api/src/modules/auth/routes.ts`).
2. Gate via `listActiveAssessmentsForStudent` (`api/src/lib/assessment-access.ts`).
3. Single-session: `hasActiveAuthSession` + optional force (`api/src/lib/auth-sessions.ts`).
4. Increment `Student.sessionVersion`, set `lastLoginAt` / `lastActivityAt`.
5. Issue access JWT + HttpOnly refresh cookie `levelup_rt`.
6. UI: `web/src/pages/student-login.tsx` + `web/src/lib/auth.tsx` `loginStudent`.

### Non-functional requirements
- Auth routes rate-limited: 20 req / 60s (`api/src/app.ts`).
- Access JWT TTL default `15m` (`JWT_EXPIRES_IN`); refresh absolute/idle 7 days.

### UX behavior
- Form: Registration ID only, required, trimmed.
- Force dialog distinguishes in-progress assessment vs plain active session.
- On success → `/student`. Auth ready redirect if already student.

### Permissions
Public endpoint. Resulting JWT `role`/`typ`: `student`.

### Validation
- Login schema: `registrationId` min 1; **no** `REG_ID_PATTERN` on login endpoint.
- Pattern `^[A-Za-z0-9_-]{1,25}$` used for admin student CRUD (`api/src/lib/registration-id.ts`), not login UI.

### Edge cases
- Case-insensitive match; force with incomplete attempts calls `discardAllIncompleteAttemptsForStudent`.
- Student has no password/TOTP.

### Error / Loading / Success / Empty states
| State | Behavior |
|-------|----------|
| Loading | Button busy during request |
| Error | Toast/message from `ApiError` or “Login failed” |
| Success | Session stored; navigate `/student` |
| Empty | N/A (single field form) |
| Force | Confirm dialog then retry with `force: true` |

### Business rules
See [BUSINESS_RULES.md](./BUSINESS_RULES.md) § Auth — Student.

### API interactions
`POST /api/auth/student/login` → `{ token, user: { id, name, registrationId, grade, school, role: 'student' } }`.

### Database impact
`students` (sessionVersion, lastLogin*), `auth_sessions` (create; prior revoked).

### Analytics events
Not implemented in current project.

### Security implications
Registration ID is the sole secret for students; protect against enumeration via generic 401. Session kick via `sessionVersion`. Refresh cookie HttpOnly, SameSite=Lax, Secure in production.

### Dependencies
Active `Student`, published in-window `Assessment` for grade, `AuthSession` infrastructure.

### Future considerations
Not specified in source. Pattern validation on login is unused today.

---

# Feature 2 — Admin login + TOTP + trusted devices

### Purpose
Authenticate school admins with email/password, optional TOTP MFA, and optional 24h trusted-device cookie to skip TOTP.

### Problem solved
Admins need stronger account security than students while remaining usable on trusted machines.

### User story
As an admin, I sign in with email and password; if MFA is enabled I enter a TOTP code (unless this browser is trusted for 24 hours).

### Acceptance criteria
- [ ] Valid email/password for active admin issues session (or advances to TOTP).
- [ ] `totpEnabled` without valid `levelup_td` and without code → 401 `TOTP_REQUIRED`.
- [ ] Invalid TOTP → 401 Invalid authenticator code.
- [ ] Valid trusted device skips TOTP and updates `lastUsedAt`.
- [ ] `rememberDevice && totpVerified` creates new trusted device cookie.
- [ ] TOTP setup/enable/disable/replace flows work for authenticated admin.

### Functional requirements
1. `POST /api/auth/admin/login` — credentials, optional `totpCode`, `rememberDevice`, `force`.
2. TOTP lifecycle: `POST /api/auth/admin/totp/setup|setup/cancel|enable|disable`.
3. Trusted devices: list/revoke via `/api/auth/trusted-devices`.
4. UI: `web/src/pages/admin-login.tsx` (steps `credentials` \| `totp`); settings security in `web/src/pages/admin/settings.tsx`.
5. Library: `otplib` authenticator + QR via `qrcode`; cookie `levelup_td` TTL 24h (`api/src/lib/auth-sessions.ts`).

### Non-functional requirements
Auth rate limit 20/min. Passwords hashed with bcrypt (compare on login; hash cost 10 on user create).

### UX behavior
- Credentials step → optional TOTP step with locked email/password.
- “Remember this device” checkbox only on TOTP step.
- Force-login dialog for `ACTIVE_SESSION`.
- Success → `/admin`.

### Permissions
Login public. TOTP/trusted-device management: `requireAuth` + `requireAdmin`.

### Validation
Zod: email, password min 1, optional totpCode, booleans. Enable requires pending secret + matching code. Disable/replace require password + current code.

### Edge cases
- Trusted-cookie login does not re-issue a device from that path.
- Logout keeps trusted-device cookie intentionally (comment in auth routes).
- Disabling TOTP revokes all trusted devices.

### Error / Loading / Success / Empty states
| State | Behavior |
|-------|----------|
| Loading | Submit busy |
| TOTP required | Advance to TOTP step |
| Invalid code | Error message |
| Force | Confirm dialog |
| Success | Navigate `/admin` |

### Business rules
TOTP issuer string `'LevelUp'` in otpauth URL. Trusted device label derived from User-Agent.

### API interactions
Login; TOTP setup returns `{ secret, otpauth, qr, replacing }`; enable/disable create security notifications.

### Database impact
`users` (totpSecret, totpPendingSecret, totpEnabled, sessionVersion, lastLoginAt, schoolId ensure), `auth_sessions`, `trusted_devices`, `notifications`.

### Analytics events
Not implemented in current project.

### Security implications
HttpOnly cookies for refresh and trusted device; TOTP secrets in DB; sessionVersion kick; refresh-token reuse detection revokes family (`REFRESH_REUSE`).

### Dependencies
`User` with `passwordHash`; optional Open-time clock for TOTP.

### Future considerations
Not specified in source.

---

# Feature 3 — Session management / force-login / kick

### Purpose
Enforce one active login per identity, allow takeover with confirmation, and let admins inspect/revoke their sessions and trusted devices.

### Problem solved
Prevent concurrent exam sessions and support “signed in elsewhere” recovery.

### User story
As a student or admin already signed in elsewhere, I can force login to kick the other session; as an admin I can revoke sessions from Settings.

### Acceptance criteria
- [ ] Concurrent login without force → 409 `requiresForce`.
- [ ] Proceeding login always revokes prior sessions and bumps `sessionVersion`.
- [ ] Subsequent API with old JWT → 401 `SESSION_KICKED` when versions differ.
- [ ] Refresh rotation; reuse of rotated refresh → revoke family + `REFRESH_REUSE`.
- [ ] Admin can list/revoke own sessions and trusted devices.

### Functional requirements
1. Force flags on student/admin login.
2. `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`.
3. Admin: `GET|DELETE /api/auth/sessions`, `DELETE /api/auth/sessions/:id`.
4. Middleware `requireAuth` validates Bearer + session row (`api/src/middleware/auth.ts`).
5. Client: sessionStorage `levelup.auth`; refresh via cookie; kick toast (`web/src/lib/auth.tsx`, `web/src/lib/api.ts`).

### Non-functional requirements
Refresh absolute & idle: 7 days. Access JWT short-lived. After rotation, old access JWT remains valid until its TTL if session row has `replacedById` (documented in middleware comments).

### UX behavior
Force confirm dialogs on login pages. Admin Settings lists sessions (marks current) and trusted devices. Logout clears local auth + refresh cookie (keeps TD cookie).

### Permissions
Session/device APIs: admin only. Logout/me: any authenticated role.

### Validation
Session delete must own the session; else 404.

### Edge cases
- Student force with assessment discards incomplete attempts.
- Admin force has no assessment-discard path.
- DELETE all sessions revokes others but does not bump `sessionVersion`.
- Logout sets `lastLoginAt: null` and increments `sessionVersion`.

### Error / Loading / Success / Empty states
| Code | Meaning |
|------|---------|
| `SESSION_KICKED` | Signed in elsewhere |
| `SESSION_REVOKED` | Session revoked/expired |
| `REFRESH_REUSE` | Compromised refresh family |
| `REFRESH_EXPIRED` / `REFRESH_MISSING` | Need re-login |

### Business rules
Single active session per student/admin identity for login gate; kick via version mismatch.

### API interactions
See Feature 1–2 plus refresh/logout/sessions/trusted-devices.

### Database impact
`auth_sessions` (familyId, refreshTokenHash, replacedById, revokedAt, expiresAt, absoluteExpiresAt), `sessionVersion` on user/student.

### Analytics events
Not implemented in current project.

### Security implications
Refresh reuse detection; HttpOnly cookies; Bearer not in localStorage (sessionStorage + memory).

### Dependencies
Features 1–2.

### Future considerations
Student session list UI: Not implemented in current project.

---

# Feature 4 — Student dashboard & multi-assessment

### Purpose
Show all published, in-window assessments for the student’s school and grade, with rollup status and navigation into subject rounds.

### Problem solved
Students may have more than one concurrent assessment; they need a clear list and per-assessment progress.

### User story
As a student, I see available assessments and open one to view ordered subject rounds.

### Acceptance criteria
- [ ] `GET /api/attempts/dashboard` returns summaries for published in-window assessments.
- [ ] Empty list shows empty UI.
- [ ] Detail `GET /api/attempts/dashboard/:assessmentId` returns ordered subjects with locked/available/in_progress/completed.
- [ ] Scores visible only if `showScoresToStudent`.

### Functional requirements
1. Access helpers `listActiveAssessmentsForStudent` / `getActiveAssessmentForStudent`.
2. Rollup: `rollupAssessmentStatus`, `attemptToSimpleState` (`assessment-access.ts`).
3. UI: `web/src/pages/student-dashboard.tsx`, `web/src/pages/student-assessment-detail.tsx`.

### Non-functional requirements
Student-only routes (`requireStudent`).

### UX behavior
List cards → detail with Start / restart copy for early leave. Locked subjects until previous completed. Logout available.

### Permissions
JWT student; school/grade scoped.

### Validation
Detail 404 if assessment not found/not matching; 403 `ASSESSMENT_NOT_STARTED` / `ASSESSMENT_ENDED` if outside window.

### Edge cases
List filters by window; detail re-checks. Empty subject list rollup = `completed`. Mid-attempt after `endsAt`: window not re-checked on `/current`/`/answer`.

### Error / Loading / Success / Empty states
Loading/error via page query states; empty: no assessments message.

### Business rules
Subjects sequential by `AssessmentSubject.sortOrder`. Status mapping from attempt status.

### API interactions
`GET /api/attempts/dashboard`, `GET /api/attempts/dashboard/:assessmentId`.

### Database impact
Read `assessments`, `assessment_subjects`, `subject_attempts`, `students`, `grades`, `subjects`.

### Analytics events
Not implemented in current project.

### Security implications
Must not leak other grades/schools’ assessments.

### Dependencies
Published assessments with subjects; student grade assignment.

### Future considerations
Not specified in source.

---

# Feature 5 — Subject attempt start / discard / live quiz / submit

### Purpose
Run a single-subject attempt: create shuffled question order, collect forward-only answers, finalize on last answer or explicit submit, discard on leave/reload.

### Problem solved
Deliver a controlled timed exam experience per subject round without resume-after-leave.

### User story
As a student, I start a subject, answer questions one-by-one without going back, and either finish or leave (discard) / expire (auto-submit).

### Acceptance criteria
- [ ] Start creates `SubjectAttempt` with `deadlineAt`, `questionOrder`, optional `optionOrders`; returns `{ attemptId, resumed: false }` (resume never true).
- [ ] Incomplete existing attempt on start → discarded (or finalized if expired) then new attempt.
- [ ] Previous subject must be completed before later subjects.
- [ ] Answer once per question; advances `currentIndex`; last answer finalizes.
- [ ] Reload while active discards (client `quiz-session.ts`) unless expired (auto-submit wins).
- [ ] No restart quota.

### Functional requirements
Endpoints under `/api/attempts` (`api/src/modules/attempts/routes.ts`):
- `POST /start`, `POST /:id/discard`, `GET /:id/current`, `POST /:id/answer`, `POST /:id/submit`.
Lifecycle: `attempt-lifecycle.ts`. UI: `assessment.tsx`, `quiz-session.ts`, `complete.tsx`.

### Non-functional requirements
Correct answers stripped from student `/current` payload. Telemetry fields stored on responses (browser, device, network, IP).

### UX behavior
Forward-only “Submit & next”; paste/copy blocked in UI; countdown display-only; on complete → `/student/subject-complete?assessmentId=…`.

### Permissions
`requireStudent`; attempt must belong to `auth.sub`.

### Validation
Zod UUIDs for start; subject on assessment; active questions exist; grade match; not already completed.

### Edge cases
See [EDGE_CASES.md](../06-business-logic/EDGE_CASES.md). `POST /submit` exists but listed student UI uses answer-finalize + `/current` expiry, not `/submit`.

### Error / Loading / Success / Empty states
Quiz loading via `/current`; errors toast; completed/expired redirect to subject-complete; no questions → 400 on start.

### Business rules
Unique `(studentId, assessmentId, subjectId)`. Shuffle flags from assessment. Timer = subject override ?? assessment minutes.

### API interactions
As above; notifications `assessment_started` on start; submit notifications on finalize.

### Database impact
`subject_attempts`, `attempt_responses`, `students.status`, `notifications`.

### Analytics events
Not implemented in current project.

### Security implications
No correctAnswer to client; school-scoped; session kick still applies.

### Dependencies
Feature 4, question bank, Feature 6–7.

### Future considerations
Pause endpoint / `paused` status actively set: Not implemented in current project (enum value exists; sweeper ignores `paused`).

---

# Feature 6 — Timer & auto-submit sweeper

### Purpose
Enforce wall-clock deadlines server-side and auto-submit expired in-progress attempts.

### Problem solved
Client timers are untrusted; exams must end when time is up even if the student is away.

### User story
As a school, when a student’s subject timer expires, their attempt is auto-submitted with answers so far without relying on the browser.

### Acceptance criteria
- [ ] `deadlineAt` set at start from timer minutes.
- [ ] Expired attempts finalized on `/current`, `/answer`, `/discard`, `/start` paths as applicable.
- [ ] Sweeper every ~15s finalizes up to 100 `in_progress` rows with `deadlineAt <= now`.
- [ ] Fake `POST /submit` with `auto: true` before expiry rejected.

### Functional requirements
`isTimeExpired`, `finalizeAttempt(..., true)` (`attempt-lifecycle.ts`); `startAttemptSweeper` (`attempt-sweeper.ts`) started from `api/src/index.ts`. Client display clock offset from `serverNow`/`deadlineAt` (`assessment.tsx`).

### Non-functional requirements
Single-process sweeper assumption (README). `timer.unref()` for tests. Export server timeouts unrelated (10 min) in `index.ts`.

### UX behavior
Countdown tones ≤5 min amber, ≤2 min red (hardcoded — not `warningMinutes`). At ≤0 refetch `/current`.

### Permissions
Server-side job; student APIs enforce expiry.

### Validation
`/submit` auto requires expired.

### Edge cases
Sweeper does not select `paused`. Lag up to ~15s (+ backlog). `warningMinutes` returned by API but unused for client tones.

### Error / Loading / Success / Empty states
Expiry → `{ expired, autoSubmitted, ... }` → navigate subject-complete.

### Business rules
Deadline wall-clock; display-only client; auto_submitted status.

### API interactions
Passive via attempt endpoints + sweeper.

### Database impact
Updates attempt status/score fields on finalize.

### Analytics events
Not implemented in current project.

### Security implications
Clients cannot extend deadline; cannot fake early auto-submit.

### Dependencies
Feature 5.

### Future considerations
Multi-instance sweeper: Not implemented in current project.

---

# Feature 7 — Subjective/objective scoring + review queue + manual score

### Purpose
Auto-score objective items; grade free-text via heuristic and optional OpenRouter; queue uncertain items for admin manual scoring.

### Problem solved
Mix of MCQ/numerical and short/long text needs automated grading with human oversight.

### User story
As the system, I score each answer on submit; as an admin, I clear the review queue by marking scores.

### Acceptance criteria
- [ ] Objective types graded in `scoring/objective.ts`.
- [ ] `short_text`/`long_text` use subjective pipeline (heuristic → OpenRouter → fallback needsReview).
- [ ] Finalize score: `manualScore` ?? `aiScore` ?? (`isCorrect` ? 1 : 0).
- [ ] Admin `GET /api/reports/review-queue`, `POST /api/reports/responses/:id/score`.

### Functional requirements
Scoring libs under `api/src/lib/scoring/**`; answer path in attempts routes; review UI in `web/src/pages/admin/reports.tsx`. Constants in `scoring/types.ts` (0.95 / 0.8 / 0.65 / 0.88).

### Non-functional requirements
OpenRouter: temperature 0; retry once on malformed JSON; no HTTP retry. Requires `OPENROUTER_API_KEY` (optional).

### UX behavior
Student does not see review queue. Admin marks correct/incorrect or 0–1 score; may see `aiFeedback`/`aiScore`.

### Permissions
Scoring on answer: student. Review/manual: admin.

### Validation
Manual `manualScore` 0–1; default `isCorrect = manualScore >= 0.7`.

### Edge cases
Missing API key → needsReview. Low confidence → needsReview with score retained. Empty expected/student heuristic → null.

### Error / Loading / Success / Empty states
Review queue empty: empty list UI. OpenRouter failures logged server-side; student still gets saved answer.

### Business rules
`maxScore` = question count. Partial AI scores allowed (0–1).

### API interactions
Answer creates `AttemptResponse`; review endpoints update and recompute attempt score.

### Database impact
`attempt_responses` (`isCorrect`, `needsReview`, `aiScore`, `aiFeedback`, `manualScore`, `scoredById`); `subject_attempts.score`.

### Analytics events
Not implemented in current project.

### Security implications
API key server-only (`env.ts`). Correct answers never sent to student clients.

### Dependencies
OpenRouter optional; Feature 13 Reports UI for queue.

### Future considerations
Not specified in source.

---

# Feature 8 — Admin students CRUD + import

### Purpose
Provision and maintain the student roster (registration IDs, grade, optional contact/school name) including bulk CSV/XLSX upsert.

### Problem solved
Schools need to enroll many students before exam day.

### User story
As an admin, I create/edit/activate students and import spreadsheets keyed by registration ID.

### Acceptance criteria
- [ ] List with search/filters/pagination.
- [ ] Create/PATCH with reg ID pattern and grade in school.
- [ ] Import upserts by `(schoolId, registrationId)`; returns created/updated/errors.
- [ ] Sample CSV/XLSX downloadable (public sample routes).
- [ ] UI deactivate/activate; hard DELETE API exists without UI.

### Functional requirements
`api/src/modules/students/routes.ts`; UI `web/src/pages/admin/students.tsx`; `REG_ID_*` helpers.

### Non-functional requirements
Import multipart limit 15MB (`upload-limits.ts`).

### UX behavior
Debounced search; grade + schoolName filters; import result summary; sample download confirm.

### Permissions
Admin (except public samples).

### Validation
Reg ID 1–25 matching pattern; gradeId UUID belonging to school; optional email/phone/schoolName max 200.

### Edge cases
Blank schoolName → null. Import gradeLevel maps to grade id.

### Error / Loading / Success / Empty states
QueryState loading/error; empty table; import errors array per row.

### Business rules
Unique `(schoolId, registrationId)`. Soft deactivate preferred in UI.

### API interactions
`GET/POST /api/students`, `PATCH/DELETE /:id`, `POST /import`, `GET /school-names`, samples.

### Database impact
`students` table.

### Analytics events
Not implemented in current project.

### Security implications
Admin-only mutations; samples are public demo files.

### Dependencies
Grades configured for school.

### Future considerations
Hard delete UI: Not implemented in current project.

---

# Feature 9 — Assessments lifecycle (draft → publish → close)

### Purpose
Configure assessments (timer, shuffle, subjects, window) and control availability via status.

### Problem solved
Admins prepare exams offline, then open/close the student window.

### User story
As an admin, I draft an assessment, publish it for students, and close it when finished; I may republish a closed assessment.

### Acceptance criteria
- [ ] Create defaults to `draft` (Prisma default).
- [ ] Publish sets `published` (idempotent if already); notifies acting admin.
- [ ] Close sets `closed`; notifies acting admin.
- [ ] Closed can be published again (UI “Republish”).
- [ ] Students only see `published` + in-window.

### Functional requirements
`api/src/modules/assessments/routes.ts`; UI `assessments.tsx`, `assessment-detail.tsx`.

### Non-functional requirements
None beyond general API limits.

### UX behavior
List filter client-side; create/edit sheet with subject reorder; confirm publish/close; detail rounds link to questions.

### Permissions
Admin.

### Validation
Zod for name, gradeId, numeric configs, subjectIds, optional ISO datetimes.

### Edge cases
No subjectIds on create → all active school subjects. No delete endpoint. Publish notifies acting admin only (not `notifySchoolAdmins`).

### Error / Loading / Success / Empty states
Standard admin query/mutation toasts.

### Business rules
Status enum `draft` \| `published` \| `closed`. Window fields optional null = open-ended.

### API interactions
CRUD-ish list/get/create/patch; `POST /:id/publish`, `POST /:id/close`.

### Database impact
`assessments`, `assessment_subjects`, `notifications`.

### Analytics events
Not implemented in current project.

### Security implications
Draft/closed not listed to students.

### Dependencies
Grade + subjects.

### Future considerations
Assessment delete: Not implemented in current project.

---

# Feature 10 — Questions bank (nested) + import + images

### Purpose
Maintain grade+subject question banks in the context of an assessment round, with typed content, image upload, and spreadsheet import.

### Problem solved
Large banks must be editable and importable per subject round without a separate global bank UI.

### User story
As an admin, from an assessment round I manage questions for that grade/subject, upload images, and import CSV/XLSX.

### Acceptance criteria
- [ ] UI requires `assessmentId` + `subjectId` route params.
- [ ] Questions stored with `gradeId`+`subjectId` (assessmentId not persisted).
- [ ] Eight question types supported.
- [ ] Image upload returns `{ key, url }` under structured subdir.
- [ ] Import validates context gradeLevel+subjectCode then creates rows.

### Functional requirements
`api/src/modules/questions/routes.ts`; UI `questions.tsx`; types `question-types.ts`; media `media.ts`; storage `storage.ts`.

### Non-functional requirements
Question image ≤10MB; import ≤15MB; image MIME filter.

### UX behavior
Nested under `/admin/assessments/:assessmentId/rounds/:subjectId/questions`. Stem/option image uploads. Import result dialog. Standalone `/admin/questions` redirects to assessments.

### Permissions
Admin; samples public.

### Validation
Active grade/subject; assessment match on write; type-specific correctAnswer rules in import.

### Edge cases
DELETE API without UI. Import context all-or-nothing check; per-row create errors don’t roll back prior creates. Google Drive share URLs resolved to thumbnails in UI.

### Error / Loading / Success / Empty states
Blocked-context import error; empty bank state.

### Business rules
`QuestionStatus` active/inactive; list filters by status/type/q.

### API interactions
CRUD, `/upload-image`, `/import`, samples.

### Database impact
`questions` JSON `content` / `correctAnswer`.

### Analytics events
Not implemented in current project.

### Security implications
Path traversal guarded in local storage; admin-only writes.

### Dependencies
Local storage provider; Feature 9 for navigation context.

### Future considerations
Global bank UI: Not implemented in current project.

---

# Feature 11 — Grades & subjects settings

### Purpose
Configure school grade levels and subject catalog used by students, questions, and assessments.

### Problem solved
Schools need configurable grade/subject lists (seeded 5–8 and four subjects).

### User story
As an admin, I add/edit/activate grades and subjects under Settings.

### Acceptance criteria
- [ ] List/create/patch grades and subjects for school.
- [ ] Grade `level` unique per school; not patchable after create.
- [ ] Subject `code` unique per school; lowercased; not patchable.
- [ ] Activate/deactivate with confirm in UI.

### Functional requirements
`api/src/modules/settings/routes.ts`; UI tab in `settings.tsx`.

### Non-functional requirements
None specific.

### UX behavior
Two sections on Settings; create dialogs; deactivate confirms.

### Permissions
Admin.

### Validation
Zod label/level/sortOrder/isActive; subject code/name/sortOrder.

### Edge cases
`sortOrder` on grade defaults to `level` if omitted.

### Error / Loading / Success / Empty states
Standard admin forms; unique constraint errors via Prisma handler.

### Business rules
Unique `[schoolId, level]`, `[schoolId, label]`, `[schoolId, code]`, `[schoolId, name]`.

### API interactions
`/api/settings/grades`, `/api/settings/subjects` (+ `/:id` patch).

### Database impact
`grades`, `subjects`.

### Analytics events
Not implemented in current project.

### Security implications
School-scoped via admin’s school / default school.

### Dependencies
`School` row (`getDefaultSchoolId`).

### Future considerations
Not specified in source.

---

# Feature 12 — Admin users + avatars + password flows

### Purpose
Manage admin accounts, avatars, self-service password change, and admin-initiated password reset (session kick).

### Problem solved
Multiple admins need accounts and credential hygiene without email reset.

### User story
As an admin, I invite colleagues, change my password, upload an avatar, and reset another admin’s password.

### Acceptance criteria
- [ ] List/create/patch users; cannot deactivate self.
- [ ] `POST /me/change-password` verifies current password.
- [ ] `POST /:id/reset-password` sets password and increments `sessionVersion`.
- [ ] Avatar upload/delete under `avatars/{userId}`, ≤5MB image.

### Functional requirements
`api/src/modules/users/routes.ts`; UI `users.tsx` + layout user menu (`layout.tsx`).

### Non-functional requirements
Bcrypt cost 10; avatar 5MB.

### UX behavior
Users page: add/edit/reset/deactivate. Avatar + change password in header menu.

### Permissions
Admin; list is **not** school-filtered (returns all users).

### Validation
Email unique; new password min 8 (reset/change; change also max 128 in route).

### Edge cases
Forgot-password email: Not implemented in current project. Create assigns `schoolId` from auth or default school.

### Error / Loading / Success / Empty states
401 on wrong current password; 409 email conflict.

### Business rules
`Role` enum only `admin`. Reset kicks sessions via `sessionVersion`.

### API interactions
`/api/users` CRUD-ish + password + avatar endpoints.

### Database impact
`users.passwordHash`, `avatarUrl`, `sessionVersion`, storage files.

### Analytics events
Not implemented in current project.

### Security implications
Password never returned; reset invalidates sessions.

### Dependencies
Storage provider local.

### Future considerations
Email invite: Not implemented in current project.

---

# Feature 13 — Reports dashboard / lists / student report / Excel export / prune

### Purpose
Operational reporting: KPI cards, filtered aggregates, per-student drill-down, Excel export, review queue, and temporary attempt prune.

### Problem solved
Admins need visibility into completion/scores and downloadable results.

### User story
As an admin, I view dashboards and lists, open a student report, export XLSX, score review items, and (dangerously) prune attempt data.

### Acceptance criteria
- [ ] `GET /dashboard` KPIs + recent attempts.
- [ ] `GET /list?type=` for students|grade|assessment|subject|question.
- [ ] `GET /student/:id` detail with attempts/responses.
- [ ] `GET /export` streams XLSX (ExcelJS writer); timeout allowance up to 10 min.
- [ ] `POST /prune` with password + `confirm: true` deletes school attempts/responses and resets student status.
- [ ] Review queue + manual score (Feature 7).

### Functional requirements
`api/src/modules/reports/routes.ts`, `service.ts`; UI `reports.tsx`, `dashboard.tsx`.

### Non-functional requirements
Export-oriented server `requestTimeout` 10 minutes (`api/src/index.ts`). Streaming workbook writer.

### UX behavior
Filter bar; type tabs/tables; student sheet; export download; prune confirm; review actions. Dashboard tiles link to sections; `averageTimeMinutes` returned by API but not shown as a tile.

### Permissions
Admin.

### Validation
List type enum; required filter ids per type; prune password check.

### Edge cases
Pass/fail vs `passingScore`. Done statuses: submitted/auto_submitted. Prune does not delete students/questions/assessments. Marked TEMPORARY in API comments.

### Error / Loading / Success / Empty states
Empty lists; export filename `{Assessment}_{Grade}_reports.xlsx`.

### Business rules
School-scoped aggregates. Completion % uses `Student.status === completed`.

### API interactions
`/api/reports/*` as above.

### Database impact
Heavy reads; prune deletes `attempt_responses` + `subject_attempts`, updates `students.status`.

### Analytics events
Not implemented in current project. (In-app report aggregates are not third-party analytics.)

### Security implications
Prune is destructive and password-gated. Export may contain PII (names, reg IDs, answers).

### Dependencies
Attempt/scoring data.

### Future considerations
Prune marked temporary — replacement not in source.

---

# Feature 14 — In-app notifications

### Purpose
Persist and display in-app notification records for users and students (bell UI for admins).

### Problem solved
Surface assessment lifecycle and security events without email.

### User story
As an admin, I see a bell with unread count, mark notifications read, and poll for new ones.

### Acceptance criteria
- [ ] `GET /api/notifications` returns last 50 + unread count for current target.
- [ ] Mark one / mark all read.
- [ ] Created on start/submit/complete/TOTP/publish/close (various code paths).

### Functional requirements
`api/src/modules/notifications/routes.ts`, `lib/notifications.ts`; UI `notification-bell.tsx` (admin layout). Poll every 30s.

### Non-functional requirements
No websocket/push.

### UX behavior
Bell dropdown; mark read; mark all.

### Permissions
`requireAuth` (student or admin). Bell mounted in admin shell; student bell UI: Not implemented in current project (API still available).

### Validation
Notification id ownership implied by target filter.

### Edge cases
Publish/close notify acting admin only; submit/complete use `notifySchoolAdmins`.

### Error / Loading / Success / Empty states
Empty inbox message; unread badge.

### Business rules
`NotificationTargetType` user|student; `readAt` null = unread.

### API interactions
`GET /`, `POST /:id/read`, `POST /read-all`.

### Database impact
`notifications` table.

### Analytics events
Not implemented in current project.

### Security implications
Target-scoped queries; no email exfiltration channel.

### Dependencies
Creators in auth/attempts/assessments/lifecycle.

### Future considerations
Email channel: Not implemented in current project.

---

# Feature 15 — Theme toggle + admin shell chrome

### Purpose
Provide light/dark/system theming and the admin application chrome (nav, header, user menu).

### Problem solved
Usable admin navigation and accessible theme preference persistence.

### User story
As an admin, I navigate modules via sidebar, toggle theme, and access avatar/password/logout from the header.

### Acceptance criteria
- [ ] Theme modes `light` \| `dark` \| `system` in `localStorage` key `levelup.theme`.
- [ ] Toggle flips resolved light↔dark.
- [ ] Admin layout gates non-admins to login; nav to Dashboard, Students, Assessments, Users, Reports, Settings.
- [ ] Header: section label, ThemeToggle, NotificationBell, user menu.

### Functional requirements
`web/src/lib/theme.tsx`, `theme-toggle.tsx`, `pages/admin/layout.tsx`; routes in `App.tsx`.

### Non-functional requirements
Framer Motion `layoutId="admin-nav-pill"` for active nav. Lazy-loaded admin pages.

### UX behavior
Desktop sidebar; mobile sheet nav; sticky header.

### Permissions
Client-side auth gate + API admin checks on data.

### Validation
N/A beyond auth ready.

### Edge cases
Default theme load `'light'`. Student hitting `/admin` redirected to login.

### Error / Loading / Success / Empty states
Route suspense “Loading…”. Auth loading gate in layout.

### Business rules
None beyond UX.

### API interactions
Indirect: `/me`, notifications, avatar, change-password, logout.

### Database impact
None for theme; avatar uses `users.avatarUrl`.

### Analytics events
Not implemented in current project.

### Security implications
Logout and session UX surface kick/expiry toasts.

### Dependencies
Features 2, 12, 14.

### Future considerations
Not specified in source.

---

## Cross-cutting requirements

| Area | Requirement | Source |
|------|-------------|--------|
| CORS | Credentials; origins from `CORS_ORIGIN` | `app.ts`, `env.ts` |
| Security headers | Helmet CORP cross-origin | `app.ts` |
| Rate limits | 120/min API; 20/min auth | `app.ts` |
| Health | `GET /health` | `app.ts` |
| AuditLog model | Schema exists | `schema.prisma` — write paths: not exhaustively used in documented modules; treat unused writers as Not implemented unless found in a specific route |

## Out of product scope

Email, payments, third-party analytics, S3 production storage, heartbeat/resume — **Not implemented in current project.**
