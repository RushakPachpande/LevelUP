# Endpoint Documentation

Exhaustive per-endpoint reference from route sources. Every `/api` route also inherits **rate limit 120/min**. Auth routes additionally **20/min**.

Legend: **Auth** = authentication requirement; **Authz** = role/guard.

---

# Infrastructure

## GET `/health`

| Field | Value |
|-------|--------|
| Source | [`api/src/app.ts`](../../api/src/app.ts) |
| Auth | none |
| Authz | — |
| Headers | none required |
| Query | none |
| Body | none |
| Validation | none |
| Rate limit | none (not under `/api`) |
| DB | none |
| Side effects | none |

**Response 200:** `{ ok: true, service: "levelup-api", time: "<ISO>" }`

---

## GET `/uploads/*`

| Field | Value |
|-------|--------|
| Source | `express.static(path.resolve(env.UPLOAD_DIR))` |
| Auth | none |
| Authz | — |
| Rate limit | none |
| Behavior | Serves files written by local storage provider |

---

# Auth (`modules/auth/routes.ts`)

Shared: mounted at `/api/auth` with authLimiter (20/min) + `/api` limiter (120/min).

---

## POST `/api/auth/student/login`

| | |
|--|--|
| Auth | none |
| Authz | — |
| Headers | `Content-Type: application/json` |
| Cookies set | `levelup_rt` |
| Validation | `registrationId: string.min(1)`; `force: boolean` optional default `false` |
| DB | read student/assessments/sessions; revoke sessions; maybe delete incomplete attempts; update student; create AuthSession |
| Side effects | Refresh cookie |

**Errors:** 401 Invalid credentials; 403 `NO_ASSESSMENT`; 409 `ACTIVE_SESSION` / `ACTIVE_ASSESSMENT` with `requiresForce`.

**Business logic:** Case-insensitive registration match; must have ≥1 published in-window assessment; single-session force flow; JWT typ student.

**Example request/response:** see [REQUEST_RESPONSE_EXAMPLES.md](./REQUEST_RESPONSE_EXAMPLES.md).

---

## POST `/api/auth/admin/login`

| | |
|--|--|
| Auth | none |
| Authz | — |
| Body | `email` email; `password` min 1; `totpCode?`; `rememberDevice?` default false; `force?` default false |
| Cookies read | `levelup_td` (trusted device) |
| Cookies set | `levelup_rt`; maybe `levelup_td` |
| DB | user, trustedDevice, sessions, user update |
| Side effects | cookies; session revoke |

**Errors:** 401 Invalid credentials / Invalid authenticator code / `{ code: TOTP_REQUIRED }`; 409 `ACTIVE_SESSION`.

---

## POST `/api/auth/refresh`

| | |
|--|--|
| Auth | refresh cookie |
| Body | none |
| Cookies | requires `levelup_rt`; sets new `levelup_rt` |
| DB | rotate AuthSession; load user/student |

**Errors:** `REFRESH_MISSING`, `REFRESH_REUSE`, `REFRESH_EXPIRED`, 401 Unauthorized.

---

## POST `/api/auth/logout`

| | |
|--|--|
| Auth | Bearer |
| Authz | any authenticated |
| DB | revoke session; bump sessionVersion; clear lastLoginAt |
| Side effects | clear refresh cookie; keep trusted device |

**Response:** `{ ok: true }`

---

## GET `/api/auth/me`

| | |
|--|--|
| Auth | Bearer |
| Authz | any |
| Response | `{ user: … }` student or admin shape |

---

## GET `/api/auth/sessions`

| | |
|--|--|
| Authz | admin |
| Response | `{ sessions: [{ id, label, ipAddress, userAgent, lastUsedAt, createdAt, absoluteExpiresAt, current }] }` |

---

## DELETE `/api/auth/sessions/:id`

| | |
|--|--|
| Authz | admin |
| DB | revoke if owned |
| Errors | 404 Session not found |
| Side effects | clear refresh if deleting current |

---

## DELETE `/api/auth/sessions`

| | |
|--|--|
| Authz | admin |
| DB | revoke all other non-revoked sessions for user |

---

## GET `/api/auth/trusted-devices`

| | |
|--|--|
| Authz | admin |
| Response | `{ devices: […, current] }` |

---

## DELETE `/api/auth/trusted-devices/:id`

| | |
|--|--|
| Authz | admin |
| Errors | 404 Trusted device not found |

---

## DELETE `/api/auth/trusted-devices`

| | |
|--|--|
| Authz | admin |
| Side effects | clear `levelup_td` |

---

## POST `/api/auth/admin/totp/setup`

| | |
|--|--|
| Authz | admin |
| Body | optional `password`, `code` (required together when replacing) |
| DB | set `totpPendingSecret` |
| Response | `{ secret, otpauth, qr, replacing }` |
| Errors | `TOTP_REPLACE_REQUIRED`, 401 Invalid credentials, 400 Invalid authenticator code |

---

## POST `/api/auth/admin/totp/setup/cancel`

Clears `totpPendingSecret` → `{ ok: true }`

---

## POST `/api/auth/admin/totp/enable`

Body: `{ code: string min 6 max 8 }`  
Requires pending secret; enables TOTP; creates security notification.

---

## POST `/api/auth/admin/totp/disable`

Body: `{ code, password }`  
Disables TOTP; revokes trusted devices; clears cookie.

---

# Students (`modules/students/routes.ts`)

Sample routes are **before** `studentsRouter.use(requireAuth, requireAdmin)`.

---

## GET `/api/students/samples/csv`

Public. Returns CSV attachment `students-sample.csv`. Columns: registrationId, name, email, phone, schoolName, gradeLevel.

---

## GET `/api/students/samples/xlsx`

Public. Excel attachment `students-sample.xlsx`.

---

## GET `/api/students/school-names`

Authz admin. Response `{ schoolNames: string[] }` distinct non-null schoolName for school.

---

## GET `/api/students`

| Query | Parsing |
|-------|---------|
| `q` | name / registrationId / email contains (insensitive) |
| `gradeId` | optional |
| `schoolName` | optional exact trim |
| `page` | default 1, min 1 |
| `limit` | default 20, max 100 |

Response: `{ students, total, page, limit }` with `grade` included.

---

## POST `/api/students`

Zod `studentSchema`:

- `registrationId` — trim, 1–25, `/^[A-Za-z0-9_-]{1,25}$/`
- `name` min 1
- `email` email optional nullable
- `phone` optional nullable
- `schoolName` trim max 200 optional nullable
- `gradeId` uuid
- `isActive` boolean default true

201 `{ student }` with grade. Errors: 400 Invalid grade; 409 duplicate registration.

---

## PATCH `/api/students/:id`

Partial studentSchema. 404 if not in school.

---

## DELETE `/api/students/:id`

Hard delete. `{ ok: true }`. 404 if missing.

---

## POST `/api/students/import`

Multipart field `file` (15MB). CSV or xlsx/xls. Upsert by registrationId within school. Response `{ created, updated, errors[] }`.

Row fields: registrationId, name, email?, phone?, schoolName?, gradeLevel (maps to grade.level).

---

# Questions (`modules/questions/routes.ts`)

---

## GET `/api/questions/samples/csv` / `xlsx`

Public sample downloads. XLSX includes Instructions, Questions, hidden Types sheet + data validation.

---

## GET `/api/questions`

Admin. Query: `page`, `limit`, `q` (JSON content.text contains), `gradeId`, `subjectId`, `type`, `status`.

Response `{ questions, total, page, limit }` with grade+subject.

---

## POST `/api/questions`

Zod:

- `gradeId`, `subjectId` uuid
- `assessmentId` uuid optional (context check only; not stored on Question)
- `type` QuestionType enum
- `content` record
- `correctAnswer` optional nullable
- `explanation` optional nullable
- `tags` string[] default []
- `status` QuestionStatus default `active`

Requires non-empty `content.text`. `assertGradeSubjectContext`. Sets `createdById`. 201 `{ question }`.

---

## PATCH `/api/questions/:id`

Partial schema; re-validates grade/subject/assessment context.

---

## DELETE `/api/questions/:id`

`{ ok: true }`

---

## POST `/api/questions/upload-image`

Multipart `file` (10MB) + body fields `gradeId`, `assessmentId`, `subjectId` required. Saves under `questions/grade-{level}/{assessmentSlug}/{subjectCode}/`. Response `{ key, url }`.

---

## POST `/api/questions/import`

Multipart `file` + `gradeId`, `subjectId`, `assessmentId`. All-or-nothing context check on gradeLevel/subjectCode; then per-row create. Response `{ created, errors }` or 400 blocked with `errors` and `created: 0`.

---

# Assessments (`modules/assessments/routes.ts`)

Router: `requireAuth, requireAdmin` on all.

### Zod `assessmentSchema`

- `name` min 1
- `gradeId` uuid
- `questionsPerSubject` int positive default 10
- `timerMinutes` int positive default 60
- `warningMinutes` int positive default 5
- `shuffleQuestions` bool default true
- `shuffleOptions` bool default true
- `passingScore` number default 40
- `showScoresToStudent` bool default false
- `instructions` string optional nullable
- `startsAt` / `endsAt` ISO datetime optional nullable
- `subjectIds` uuid[] optional (default all active subjects)

| Method | Path | Notes |
|--------|------|-------|
| GET | `/` | `{ assessments }` with grade + subjects |
| GET | `/:id` | 404 if missing |
| POST | `/` | 201; creates AssessmentSubject rows |
| PATCH | `/:id` | If `subjectIds`, deleteMany + createMany links |
| POST | `/:id/publish` | status published; notify self `assessment_published`; idempotent if already published |
| POST | `/:id/close` | status closed; notify `assessment_closed` |

---

# Settings (`modules/settings/routes.ts`)

| Method | Path | Body validation |
|--------|------|-----------------|
| GET | `/grades` | — |
| POST | `/grades` | `label` min1, `level` int, `sortOrder?`, `isActive` default true |
| PATCH | `/grades/:id` | `label?`, `sortOrder?`, `isActive?` (no level) |
| GET | `/subjects` | — |
| POST | `/subjects` | `code` min1 (stored lowercased), `name` min1, `sortOrder` int, `isActive` default true |
| PATCH | `/subjects/:id` | `name?`, `sortOrder?`, `isActive?` (no code) |

Duplicates → 409 via Prisma mapper.

---

# Attempts (`modules/attempts/routes.ts`)

All: `requireAuth` + `requireStudent`. Rate 120/min.

---

## GET `/api/attempts/dashboard`

Lists active assessments for student with rollup status, subject counts, `serverNow`.

**DB:** list assessments; load attempts for those ids.

---

## GET `/api/attempts/dashboard/:assessmentId`

Full subject states: `locked` | `available` | `in_progress` | `completed` (sequential unlock). Scores only if `showScoresToStudent`.

Errors from `getActiveAssessmentForStudent`: 404, 403 window codes.

---

## POST `/api/attempts/start`

Body: `{ assessmentId: uuid, subjectId: uuid }`

**Business logic:**

1. Resolve active assessment
2. Subject must be on assessment
3. If existing submitted/auto_submitted → 400 Subject already completed
4. If existing in_progress/paused:
   - expired → finalize auto + 400 Subject already completed
   - else discard and continue (fresh start)
5. Previous subject in sort order must be completed
6. Grade mismatch → 403
7. Load active questions for school/grade/subject; shuffle if configured; slice to `questionsPerSubject`
8. Option orders shuffled if configured
9. Timer: `subjectLink.timerMinutes ?? assessment.timerMinutes`
10. Create attempt; student status `in_progress`; notification `assessment_started`

**Response 201:** `{ attemptId, resumed: false }`  
(`resumed` is always `false` in current source after discard-or-create path.)

**DB:** create SubjectAttempt; update Student; create Notification.

---

## POST `/api/attempts/:attemptId/discard`

No body. Own attempt only.

| Case | Response |
|------|----------|
| Not found | `{ ok: true, discarded: false }` |
| Already completed | `{ ok: true, discarded: false, completed: true }` |
| Expired in_progress/paused | finalize auto → `{ ok, discarded: false, expired: true, autoSubmitted: true, assessmentId }` |
| Else | discard delete → `{ ok, discarded: true/false, assessmentId }` |

Side effects: delete attempt (+ responses) or auto-submit finalize (notifications).

---

## GET `/api/attempts/:attemptId/current`

Returns current question with correct answers stripped (`stripCorrect`), option order applied, `remainingMs`, or completed/expired payloads.

404 Attempt not found; 500 Question missing.

---

## POST `/api/attempts/:attemptId/answer`

Body Zod:

- `answer: unknown`
- `timeSpentMs` int nonnegative optional default 0
- `browser?`, `device?`, `networkState?` strings

**Logic:**

1. Must be in_progress; else 400 Attempt not active
2. If expired → finalize auto; `{ expired, submitted, autoSubmitted }`
3. Current question; reject if already answered
4. Score objective → subjective pipeline / OpenRouter as documented in SERVICES
5. Create AttemptResponse (stores ipAddress from `req.ip`)
6. If last question → finalizeAttempt(false); `{ saved: true, subjectComplete: true }`
7. Else bump currentIndex; `{ saved: true, subjectComplete: false, nextIndex }`

**DB:** AttemptResponse create; SubjectAttempt update or finalize; Student lastActivityAt.

**Side effects:** scoring (possibly external OpenRouter HTTP); notifications on finalize.

---

## POST `/api/attempts/:attemptId/submit`

Body: `{ auto?: boolean }` default `{}`

- Missing attempt → 404
- Already done → `{ ok: true, status }`
- `auto: true` but not expired → `{ ok: false, expired: false, status, remainingMs, deadlineAt, serverNow }`
- Else finalize → `{ ok: true, autoSubmitted, expired: auto }`

---

# Reports (`modules/reports/routes.ts` + `service.ts`)

Router middleware: `requireAuth, requireAdmin` on all.

---

## POST `/api/reports/prune`

Body: `{ password: string.min(1), confirm: literal true }`

Verifies admin password for school; transaction deletes AttemptResponses for school attempts, SubjectAttempts, resets student statuses to `not_started`.

Response: `{ ok: true, temporary: true, deleted: { responses, attempts, studentsReset } }`

Errors: 401 Unauthorized; 403 Invalid password.

Comment in source: temporary testing endpoint.

---

## GET `/api/reports/dashboard`

Cards: students, questions, assessments, activeSessions (in_progress attempts), completionPct, averageScore, averageTimeMinutes; recentActivity (10).

---

## GET `/api/reports/filters`

Query optional `assessmentId`. Response `{ grades, assessments, subjects }`.

---

## GET `/api/reports/list`

Query:

- `type` required: `students|grade|assessment|subject|question`
- `gradeId`, `assessmentId`, `subjectId`, `q`, `page`, `limit` (service clamps page≥1, limit 1–100 default 20)

Type-specific required filters enforced in service (400 messages).

---

## GET `/api/reports/student/:studentId`

Full report or 404.

---

## GET `/api/reports/export`

Query: `format` optional must be `xlsx` if present; `assessmentId`, `gradeId`, `subjectId` optional filters.

Streams binary XLSX. Headers: Content-Type spreadsheetml; Content-Disposition attachment filename `{Assessment}_{Grade}_reports.xlsx`.

Server request timeout 10 minutes ([`index.ts`](../../api/src/index.ts)).

---

## GET `/api/reports/review-queue`

Up to 100 `needsReview: true` responses for school, newest first. `{ responses }`.

---

## POST `/api/reports/responses/:id/score`

Body: `{ manualScore: number 0–1, isCorrect?: boolean }`  
Default isCorrect = `manualScore >= 0.7`. Clears needsReview; sets scoredById; recomputes attempt score.

404 Response not found.

---

# Users (`modules/users/routes.ts`)

All admin.

| Method | Path | Validation / notes |
|--------|------|--------------------|
| GET | `/` | `{ users }` select without password |
| POST | `/` | email, name 1–120, password 8–128; hash bcrypt 10; role admin; 409 email exists |
| POST | `/me/change-password` | currentPassword, newPassword 8–128 |
| POST | `/me/avatar` | multipart image max 5MB; deletes previous key |
| DELETE | `/me/avatar` | clears url + storage |
| PATCH | `/:id` | name?, email?, isActive?; cannot deactivate self |
| POST | `/:id/reset-password` | newPassword; increments sessionVersion |

---

# Notifications (`modules/notifications/routes.ts`)

`requireAuth` only.

| Method | Path | Behavior |
|--------|------|----------|
| GET | `/` | last 50 for target; `{ notifications, unread }` |
| POST | `/:id/read` | set readAt; 404 Not found |
| POST | `/read-all` | updateMany unread |

---

# Cross-cutting rate limits reminder

| Path prefix | Limit |
|-------------|-------|
| `/api` | 120 / min |
| `/api/auth` | 20 / min (+ 120) |
| `/health`, `/uploads` | none in app |

---

# Absent capabilities

**Not implemented in current project:** GraphQL, WebSocket endpoints, public API versioning (`/v1`), OpenAPI-generated routes, DELETE for assessments/grades/subjects, student password auth, pause-attempt HTTP endpoint (status `paused` exists in schema/lifecycle but no route sets pause in the files read).
