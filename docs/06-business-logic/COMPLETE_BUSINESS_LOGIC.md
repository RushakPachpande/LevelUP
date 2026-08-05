# Complete Business Logic — LevelUP

> Consolidated executable logic from `api/src/**`, `web/src/**`, `api/prisma/schema.prisma`, root `README.md`.  
> Companion: [BUSINESS_RULES.md](../01-product/BUSINESS_RULES.md), [ALL_WORKFLOWS.md](./ALL_WORKFLOWS.md), [STATE_TRANSITIONS.md](./STATE_TRANSITIONS.md).

---

## 1. Multi-tenancy & school scoping

1. Most student/admin data rows carry `schoolId`.
2. Admin JWT may have `schoolId`; login ensures a school via existing or `getDefaultSchoolId()` (first school by `createdAt`).
3. Student operations filter by the student’s `schoolId` and `gradeId`.
4. `notifySchoolAdmins` includes admins with matching `schoolId` **or** `schoolId: null`.
5. `GET /api/users` returns all users without school filter (implementation detail).

---

## 2. Authentication logic

### 2.1 Student login algorithm

```
input: registrationId, force=false
student = findFirst({ registrationId ci equals trim, isActive })
if !student → 401
if listActiveAssessmentsForStudent empty → 403 NO_ASSESSMENT
activeSession = hasActiveAuthSession(studentId)
incomplete = studentHasIncompleteAttempt(studentId)
if activeSession && !force:
  if incomplete → 409 ACTIVE_ASSESSMENT
  else → 409 ACTIVE_SESSION
revokeStudentSessions(studentId)
if force && incomplete → discardAllIncompleteAttemptsForStudent
sessionVersion++; lastLoginAt/lastActivityAt = now
createAuthSession(studentId)
sign JWT role=student; setRefreshCookie
return { token, user }
```

### 2.2 Admin login algorithm

```
user = find by email.toLowerCase(); must beActive
bcrypt.compare password
if totpEnabled:
  if valid levelup_td cookie → skip TOTP (update lastUsedAt)
  else if !totpCode → 401 TOTP_REQUIRED
  else if !authenticator.check → 401
  else totpVerified = true
if hasActiveAuthSession(userId) && !force → 409 ACTIVE_SESSION
revokeUserSessions; ensure schoolId; sessionVersion++; lastLoginAt
createAuthSession; JWT role=admin; setRefreshCookie
if rememberDevice && totpVerified → create TrustedDevice + cookie
return { token, user }
```

### 2.3 Request authentication

1. Bearer JWT required (except public routes).
2. Verify signature/expiry; require `sid`.
3. Load `AuthSession`; reject if missing, absolute expired, or revoked without `replacedById`.
4. Load User/Student; must be active; subject must match session.
5. If JWT `sessionVersion` ≠ DB → `SESSION_KICKED`.
6. `requireRoles` for admin/student gates.

### 2.4 Refresh rotation

1. Hash cookie token; find session.
2. If `replacedById` set → revoke family; throw REUSE.
3. If revoked/expired → null.
4. Else create next session same `familyId` / `absoluteExpiresAt`; mark old replaced+revoked; issue new JWT.

---

## 3. Assessment access logic

```
listActiveAssessmentsForStudent(studentId):
  where schoolId, gradeId, status=published,
        startsAt null|lte now, endsAt null|gte now
  sort: startsAt asc (nulls last), createdAt desc

getActiveAssessmentForStudent(studentId, assessmentId):
  find published school+grade match
  if missing → 404
  if !inWindow → 403 ASSESSMENT_NOT_STARTED | ASSESSMENT_ENDED
```

Subject UI states:

| Attempt | Simple state |
|---------|--------------|
| none | available |
| in_progress / paused | in_progress |
| submitted / auto_submitted | completed |

Detail locking: first subject available; later subjects locked until previous completed.

Rollup: all completed → completed; any in_progress/completed → in_progress; else available; empty subjects → completed.

---

## 4. Attempt start logic

```
assessment = getActiveAssessmentForStudent
subject must be on assessment
existing = find unique (student, assessment, subject)
if existing submitted|auto_submitted → 400
if existing in_progress|paused:
  if expired → finalize(auto); → 400 already completed
  else discardIncompleteAttempt
if sortOrder index > 0: previous subject must be submitted|auto_submitted
questions = active for school+grade+subject; if empty → 400
optionally shuffle; slice questionsPerSubject
optionOrders if options; shuffle if shuffleOptions
timer = subject.timerMinutes ?? assessment.timerMinutes
deadlineAt = now + timer
create SubjectAttempt in_progress currentIndex=0 maxScore=N
student.status = in_progress
notify student assessment_started
return { attemptId, resumed: false }
```

---

## 5. Live quiz logic

### GET current
- Own attempt; if expired in_progress/paused → finalize auto → expired payload.
- If not in_progress → completed payload (scores if showScoresToStudent).
- Else strip correctAnswer; apply optionOrders; return remainingMs, warningMinutes, progress.

### POST answer
- Must in_progress; else 400.
- If expired → finalize auto.
- Reject if response already exists for question.
- Score via objective or subjective pipeline (and optional OpenRouter for non-text needsReview).
- Create AttemptResponse + telemetry.
- currentIndex++; if past end → finalize(false) → subjectComplete; else nextIndex.

### POST discard
- Soft ok if missing.
- If completed → discarded false.
- If expired → finalize auto (not discard).
- Else delete attempt.

### POST submit
- Idempotent if already done.
- auto:true requires expired else `{ ok:false, remainingMs }`.
- Else finalize(auto).

### Client reload
- `markQuizEntering` on navigate; promote to `active` on mount.
- Reload with `active` outside Strict Mode grace → discard API.

---

## 6. Finalize logic

```
if status not in (in_progress, paused) → return
score = sum(manual ?? ai ?? isCorrect?1:0)
unanswered = questionOrder.length - responses.length
status = auto ? auto_submitted : submitted
update submittedAt, autoSubmitted, score, maxScore=questionOrder.length
notify student + notifySchoolAdmins (assessment_submitted)
if every AssessmentSubject has submitted|auto attempt for student:
  student.status = completed
  notify student + admins (assessment_completed)
```

---

## 7. Sweeper logic

```
every 15s:
  if already running → skip
  findMany status=in_progress, deadlineAt<=now, take 100
  for each: finalizeAttempt(id, true)
```

Started in `api/src/index.ts` via `startAttemptSweeper()`.

---

## 8. Scoring logic

### Objective (`objective.ts`)
- short/long text → needsReview (delegated to pipeline in routes).
- null correctAnswer → needsReview.
- multiple_mcq / image_selection → sorted normalized arrays equality.
- numerical → float compare epsilon 1e-9.
- else string trim/lower equality.

### Subjective pipeline
1. Heuristic high-confidence local matches.
2. If score ≥ 0.95 → accept; isCorrect = score ≥ 0.65; needsReview false.
3. Else if API key → OpenRouter JSON grade; trust if confidence ≥ 0.8.
4. Else fallback needsReview with optional heuristic score.

### OpenRouter
- `POST https://openrouter.ai/api/v1/chat/completions`
- Model from `OPENROUTER_MODEL` (default `openai/gpt-4o-mini`)
- temperature 0; retry once on malformed JSON; no HTTP retry.

### Manual
- Admin sets manualScore 0–1; clears needsReview; recomputes attempt score with same priority.

---

## 9. Admin domain logic (summary)

| Domain | Key logic |
|--------|-----------|
| Students | CRUD; import upsert; REG_ID validation on write |
| Assessments | draft default; publish/close; subject replace on patch |
| Questions | grade+subject bank; nested UI; import context gate; image keys |
| Settings | grades/subjects activate; immutable level/code |
| Users | bcrypt; reset kicks; avatar local files; no self-deactivate |
| Reports | aggregates; list types; XLSX stream; password prune |
| Notifications | persist + poll; types per creators |

---

## 10. What is explicitly not in logic

| Topic | Status |
|-------|--------|
| Resume after leave | Not implemented — discard + new attempt |
| Heartbeat | Not implemented in current project. |
| Email / payments / analytics SDKs | Not implemented in current project. |
| Working S3 provider | Not implemented — stub throws |
| Multi-instance sweeper coordination | Not implemented in current project. |
