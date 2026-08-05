# Business Rules — LevelUP

> Exhaustive rules extracted from runtime source. Each rule cites primary paths.  
> Historical heartbeat/resume rules in `docs/_archive/**` are **not** current.

---

## BR-AUTH — Authentication & sessions

| ID | Rule | Source |
|----|------|--------|
| BR-AUTH-01 | Students authenticate with registration ID only (no password). | `auth/routes.ts` student login; `student-login.tsx` |
| BR-AUTH-02 | Student lookup is trimmed, case-insensitive, requires `isActive: true`. | `auth/routes.ts` |
| BR-AUTH-03 | Student login requires ≥1 published assessment for school+grade in time window; else 403 `NO_ASSESSMENT`. | `auth/routes.ts` + `assessment-access.ts` |
| BR-AUTH-04 | Login without `force` fails with 409 if an active auth session exists. | `auth/routes.ts`, `auth-sessions.ts` `hasActiveAuthSession` |
| BR-AUTH-05 | Student 409 distinguishes incomplete attempt (`ACTIVE_ASSESSMENT`) vs session only (`ACTIVE_SESSION`). | `auth/routes.ts` + `studentHasIncompleteAttempt` |
| BR-AUTH-06 | Successful login always revokes prior sessions for that identity and increments `sessionVersion`. | `auth/routes.ts` |
| BR-AUTH-07 | Student force-login with incomplete attempts discards all incomplete attempts. | `discardAllIncompleteAttemptsForStudent` |
| BR-AUTH-08 | Admin login uses email (lowercased) + bcrypt password; inactive → 401. | `auth/routes.ts` |
| BR-AUTH-09 | If `totpEnabled`, valid trusted-device cookie skips TOTP; else code required (`TOTP_REQUIRED`). | `auth/routes.ts`, `auth-sessions.ts` |
| BR-AUTH-10 | Trusted device TTL is 24 hours; cookie name `levelup_td`. | `auth-sessions.ts` |
| BR-AUTH-11 | New trusted device created only when `rememberDevice && totpVerified` on that login. | `auth/routes.ts` |
| BR-AUTH-12 | Access JWT default TTL 15m; claims include `sub`, `role`, `typ`, `schoolId`, `sid`, `sessionVersion`. | `jwt.ts`, `env.ts` |
| BR-AUTH-13 | Refresh cookie `levelup_rt` HttpOnly; absolute and idle expiry both 7 days; rotation with reuse detection. | `auth-sessions.ts` |
| BR-AUTH-14 | Mismatched `sessionVersion` → 401 `SESSION_KICKED`. | `middleware/auth.ts` |
| BR-AUTH-15 | Refresh token reuse (already `replacedById`) revokes entire family → `REFRESH_REUSE`. | `auth-sessions.ts`, refresh route |
| BR-AUTH-16 | Logout revokes session, bumps `sessionVersion`, clears refresh cookie, **keeps** trusted-device cookie. | `auth/routes.ts` |
| BR-AUTH-17 | Admin session/device list APIs are admin-only; students have no session list API. | `auth/routes.ts` |
| BR-AUTH-18 | Registration ID pattern `^[A-Za-z0-9_-]{1,25}$` applies to admin student write paths, **not** student login. | `registration-id.ts`, students routes vs auth login |
| BR-AUTH-19 | Auth endpoints rate-limited to 20/min; general `/api` 120/min. | `app.ts` |
| BR-AUTH-20 | Access token stored in `sessionStorage` key `levelup.auth` (not localStorage). | `web/src/lib/auth.tsx` |

---

## BR-ASSESS — Assessment availability & config

| ID | Rule | Source |
|----|------|--------|
| BR-ASSESS-01 | Status lifecycle: `draft` (default) → `published` ↔ `closed` (republish allowed). | `schema.prisma`, assessments routes |
| BR-ASSESS-02 | Students only list/get assessments with `status: published` matching school+grade. | `assessment-access.ts` |
| BR-ASSESS-03 | Time window: `startsAt` null or ≤ now; `endsAt` null or ≥ now. | `isAssessmentInWindow` |
| BR-ASSESS-04 | Outside window on detail/start → 403 `ASSESSMENT_NOT_STARTED` or `ASSESSMENT_ENDED`. | `getActiveAssessmentForStudent` |
| BR-ASSESS-05 | Subjects are ordered rounds via `AssessmentSubject.sortOrder`. | schema + attempts start |
| BR-ASSESS-06 | Per-subject timer override: `AssessmentSubject.timerMinutes ?? Assessment.timerMinutes`. | attempts start |
| BR-ASSESS-07 | Defaults on create (API): questionsPerSubject 10, timerMinutes 60, warningMinutes 5, shuffle Q/O true, passingScore 40, showScoresToStudent false. | assessments routes / schema |
| BR-ASSESS-08 | Create without `subjectIds` attaches all active school subjects by sortOrder. | assessments routes |
| BR-ASSESS-09 | Publish/close notify the **acting admin** only (`createNotification` to `req.auth.sub`). | assessments routes |
| BR-ASSESS-10 | Assessment delete: Not implemented in current project. | assessments routes |

---

## BR-ATTEMPT — Attempt lifecycle

| ID | Rule | Source |
|----|------|--------|
| BR-ATTEMPT-01 | Unique one `SubjectAttempt` per `(studentId, assessmentId, subjectId)`. | schema @@unique |
| BR-ATTEMPT-02 | Start with existing incomplete → discard (or finalize if expired) then create fresh; `resumed` always `false`. | attempts routes; README |
| BR-ATTEMPT-03 | Completed (`submitted`/`auto_submitted`) cannot restart → 400. | attempts routes |
| BR-ATTEMPT-04 | Subjects must be completed in sortOrder sequence. | attempts start |
| BR-ATTEMPT-05 | Questions drawn from active bank for school+grade+subject; shuffled if configured; sliced to `questionsPerSubject`. | attempts start |
| BR-ATTEMPT-06 | `deadlineAt = startedAt + timerMinutes`. Client countdown display-only. | attempts start; README; assessment.tsx |
| BR-ATTEMPT-07 | Leave/reload before deadline discards incomplete attempt (no heartbeat/resume/quota). | README; quiz-session.ts; discard |
| BR-ATTEMPT-08 | Expiry auto-submits answers so far (`auto_submitted`). | finalizeAttempt; sweeper; README |
| BR-ATTEMPT-09 | Sweeper every ~15s, up to 100 `in_progress` with `deadlineAt <= now`; single-process assumption. | attempt-sweeper.ts; README |
| BR-ATTEMPT-10 | Sweeper does not select `paused` status. | attempt-sweeper.ts |
| BR-ATTEMPT-11 | Questions are forward-only: one answer per question; `currentIndex` increments; no go-back. | answer route; assessment.tsx |
| BR-ATTEMPT-12 | Duplicate answer → 400 Already answered. | answer route |
| BR-ATTEMPT-13 | Fake auto-submit before deadline rejected on `POST /submit`. | submit route |
| BR-ATTEMPT-14 | On discard: if expired, finalize instead of discard. | discard route |
| BR-ATTEMPT-15 | Mid-attempt after assessment `endsAt`: window not revalidated on `/current`/`/answer` (only deadline/status). | assessment-access vs attempts routes |
| BR-ATTEMPT-16 | Student status set `in_progress` on start; `completed` when all subjects submitted/auto_submitted. | attempts start; finalizeAttempt |
| BR-ATTEMPT-17 | AttemptStatus values `not_started` / `voided` unused by attempt routes. | schema vs routes |
| BR-ATTEMPT-18 | Pause API: Not implemented in current project. | attempts routes |

---

## BR-SCORE — Scoring & review

| ID | Rule | Source |
|----|------|--------|
| BR-SCORE-01 | Objective grading for MCQ/TF/numerical/image types via normalized equality. | `scoring/objective.ts` |
| BR-SCORE-02 | `short_text`/`long_text` use subjective pipeline (heuristic → OpenRouter → fallback). | `subjective-pipeline.ts` |
| BR-SCORE-03 | Heuristic short-circuit if score ≥ 0.95; pass mark ≥ 0.65; typo similarity ≥ 0.88. | `scoring/types.ts` |
| BR-SCORE-04 | OpenRouter trusted if confidence ≥ 0.8; else `needsReview` with score retained. | pipeline + types |
| BR-SCORE-05 | Missing/failing OpenRouter → `needsReview` (unless heuristic short-circuit). | pipeline; openrouter-grader |
| BR-SCORE-06 | Finalize score per response: `manualScore` ?? `aiScore` ?? (`isCorrect` ? 1 : 0). | attempt-lifecycle; reports score |
| BR-SCORE-07 | `maxScore` = number of questions in `questionOrder` (not sum of custom weights). | finalizeAttempt |
| BR-SCORE-08 | Unanswered count = questionOrder.length − responses.length. | finalizeAttempt |
| BR-SCORE-09 | Manual score 0–1; default `isCorrect = manualScore >= 0.7`; clears `needsReview`. | reports routes |
| BR-SCORE-10 | Student score visibility gated by `showScoresToStudent`. | dashboard/current responses |
| BR-SCORE-11 | Pass/fail in reports uses assessment `passingScore`. | reports service |

---

## BR-ROSTER — Students, grades, subjects

| ID | Rule | Source |
|----|------|--------|
| BR-ROSTER-01 | Student unique on `(schoolId, registrationId)`. | schema |
| BR-ROSTER-02 | Import upserts by that unique key; maps `gradeLevel` → grade. | students import |
| BR-ROSTER-03 | Grade unique `(schoolId, level)` and `(schoolId, label)`; level not patchable. | schema; settings |
| BR-ROSTER-04 | Subject unique `(schoolId, code)` and `(schoolId, name)`; code lowercased; code not patchable. | settings |
| BR-ROSTER-05 | Soft deactivate via `isActive` in UI; hard student delete API exists without UI. | students UI/API |
| BR-ROSTER-06 | Default school = first school by `createdAt` if needed. | `default-school.ts` |

---

## BR-Q — Questions

| ID | Rule | Source |
|----|------|--------|
| BR-Q-01 | Eight types: single_mcq, multiple_mcq, true_false, numerical, short_text, long_text, image_mcq, image_selection. | schema; question-types.ts |
| BR-Q-02 | Stored per school+grade+subject; assessmentId is UI/import context only. | questions routes |
| BR-Q-03 | Import requires every row’s gradeLevel+subjectCode to match context (all-or-nothing gate). | questions import |
| BR-Q-04 | Image uploads ≤10MB; structured subdir `questions/grade-{level}/{assessmentSlug}/{subjectCode}/`. | questions upload; storage |
| BR-Q-05 | Only `status: active` questions enter attempts. | attempts start |
| BR-Q-06 | Question hard delete API without UI. | questions routes vs UI |

---

## BR-REP — Reports & prune

| ID | Rule | Source |
|----|------|--------|
| BR-REP-01 | Dashboard KPIs: students, questions, assessments, activeSessions (in_progress), completionPct, averageScore, averageTimeMinutes, recent 10 attempts. | reports routes |
| BR-REP-02 | List types: students, grade, assessment, subject, question — each with required filters. | reports routes |
| BR-REP-03 | Export only XLSX; one sheet per subject; streaming writer. | reports service |
| BR-REP-04 | Prune requires admin password + `confirm: true`; deletes attempts/responses for school; resets student status to `not_started` if needed; does not delete roster/banks/assessments. Marked temporary. | reports routes |
| BR-REP-05 | Review queue: `needsReview: true`, take 100. | reports routes |

---

## BR-NOTIF — Notifications

| ID | Rule | Source |
|----|------|--------|
| BR-NOTIF-01 | In-app only; no email/push. | notifications module; no mailer in api/src |
| BR-NOTIF-02 | `notifySchoolAdmins` targets active admins with matching or null `schoolId`. | notifications.ts |
| BR-NOTIF-03 | Attempt start → student `assessment_started`; finalize → student + admins `assessment_submitted`; all subjects done → `assessment_completed`. | attempt routes; lifecycle |
| BR-NOTIF-04 | TOTP enable/replace creates security notification for that user. | auth routes |
| BR-NOTIF-05 | Admin bell polls every 30s; last 50 notifications. | notification-bell; notifications routes |

---

## BR-STORE — Storage

| ID | Rule | Source |
|----|------|--------|
| BR-STORE-01 | Default `STORAGE_PROVIDER=local` writes under `UPLOAD_DIR`; public URL `/uploads/{key}`. | storage.ts; env.ts; app.ts static |
| BR-STORE-02 | `STORAGE_PROVIDER=s3` uses stub that **throws** on save/delete. | storage.ts |
| BR-STORE-03 | Avatar ≤5MB; question image ≤10MB; import ≤15MB. | upload-limits.ts (api + web) |
| BR-STORE-04 | Path traversal guarded; filenames UUID+ext; subdir sanitized. | storage.ts |

---

## BR-UX — Client UX rules

| ID | Rule | Source |
|----|------|--------|
| BR-UX-01 | Quiz reload detection via sessionStorage `levelup-quiz:*` + navigation type reload; 500ms Strict Mode grace. | quiz-session.ts |
| BR-UX-02 | Theme key `levelup.theme`; modes light/dark/system; default load light. | theme.tsx |
| BR-UX-03 | Client countdown warning tones hardcoded at 5 and 2 minutes (not `warningMinutes`). | assessment.tsx |
| BR-UX-04 | Copy/paste blocked on quiz page. | assessment.tsx |
| BR-UX-05 | Standalone `/admin/questions` redirects to assessments. | App.tsx |

---

## Explicit non-rules (not implemented)

| Topic | Status |
|-------|--------|
| Heartbeat / beacon / tab-switch counting | Not implemented in current project. |
| Pause/resume mid-attempt | Not implemented in current project. |
| Restart quota | Not implemented in current project. |
| Email notifications | Not implemented in current project. |
| Payments | Not implemented in current project. |
| Third-party analytics events | Not implemented in current project. |
