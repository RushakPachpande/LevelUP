# Services / Library Modules

Domain helpers under `api/src/lib/` and `api/src/modules/reports/service.ts`. There is no formal DI container; modules import these directly.

---

## Prisma ([`api/src/lib/prisma.ts`](../../api/src/lib/prisma.ts))

`export const prisma = new PrismaClient()`

---

## JWT ([`api/src/lib/jwt.ts`](../../api/src/lib/jwt.ts))

See [AUTHENTICATION.md](./AUTHENTICATION.md). Exports: `signToken`, `verifyToken`, types `JwtPayload`, `JwtRole`.

---

## Auth sessions ([`api/src/lib/auth-sessions.ts`](../../api/src/lib/auth-sessions.ts))

Exports used by auth routes:

| Export | Purpose |
|--------|---------|
| `createAuthSession` | Persist session + opaque refresh |
| `rotateRefreshToken` | Rotate / detect reuse |
| `revokeStudentSessions` / `revokeUserSessions` / `revokeSessionById` / `revokeFamily` | Revocation |
| `hasActiveAuthSession` | Login conflict detection |
| `createTrustedDevice` / `findValidTrustedDevice` | MFA remember-device |
| Cookie helpers | `set/clearRefreshCookie`, `set/clearTrustedDeviceCookie` |
| `hashToken`, `createOpaqueToken`, `deviceLabel` | Utilities |

---

## Assessment access ([`api/src/lib/assessment-access.ts`](../../api/src/lib/assessment-access.ts))

| Function | Behavior |
|----------|----------|
| `isAssessmentInWindow` | Optional `startsAt`/`endsAt` vs now |
| `listActiveAssessmentsForStudent` | Published + in-window for student’s school/grade; sort startsAt asc (nulls last), then createdAt desc |
| `getActiveAssessmentForStudent` | Single assessment; 404 / window 403 codes |
| `rollupAssessmentStatus` | `available` \| `in_progress` \| `completed` from subject states |
| `attemptToSimpleState` | Maps attempt status to simple state |

---

## Attempt lifecycle ([`api/src/lib/attempt-lifecycle.ts`](../../api/src/lib/attempt-lifecycle.ts))

| Function | Behavior |
|----------|----------|
| `isTimeExpired(attempt)` | `deadlineAt <= now` |
| `discardIncompleteAttempt(id, studentId?)` | Deletes attempt if `in_progress` or `paused` (cascade answers via Prisma relation). Returns `{ discarded }` |
| `discardAllIncompleteAttemptsForStudent` | Loop discard |
| `studentHasIncompleteAttempt` | Count in_progress/paused |
| `finalizeAttempt(id, autoSubmitted)` | Score, status transition, notifications, optional student completed |
| `shuffle` | Fisher–Yates |

### Finalize score rule

Per response, add in order: `manualScore` if set, else `aiScore` if set, else `1` if `isCorrect`, else `0`.

`maxScore` = `questionOrder.length`.  
`unansweredCount` = `questionOrder.length - responses.length` (floored at 0).

Status: `auto_submitted` vs `submitted`.

---

## Attempt sweeper ([`api/src/lib/attempt-sweeper.ts`](../../api/src/lib/attempt-sweeper.ts))

See [BACKGROUND_JOBS.md](./BACKGROUND_JOBS.md).

---

## Notifications ([`api/src/lib/notifications.ts`](../../api/src/lib/notifications.ts))

| Function | Behavior |
|----------|----------|
| `createNotification` | Inserts `Notification` row |
| `notifySchoolAdmins` | Active users with `role: admin` and `schoolId` match or null |

Types used in product flows include strings: `assessment_started`, `assessment_submitted`, `assessment_completed`, `assessment_published`, `assessment_closed`, `security` (not a closed TypeScript enum in this file — `type: string`).

**Not implemented in current project:** push/email/websocket fan-out; notifications are DB rows only.

---

## Default school ([`api/src/lib/default-school.ts`](../../api/src/lib/default-school.ts))

`getDefaultSchoolId()` — first school by `createdAt` asc; else 500 “No school configured”.

---

## Registration ID ([`api/src/lib/registration-id.ts`](../../api/src/lib/registration-id.ts))

- Pattern: `/^[A-Za-z0-9_-]{1,25}$/`
- `normalizeRegistrationId` = trim
- Hint string exported for validation messages

---

## Storage ([`api/src/lib/storage.ts`](../../api/src/lib/storage.ts))

| Provider | Behavior |
|----------|----------|
| `local` | Write under `UPLOAD_DIR`; UUID filename; path traversal guarded |
| `s3` stub | Throws on save/delete |

Helpers: `assessmentSlug`, `subjectCodeSegment`, `keyFromUploadUrl`.

Public URL form: `/uploads/{key}`.

---

## Upload limits ([`api/src/lib/upload-limits.ts`](../../api/src/lib/upload-limits.ts))

See [BACKEND_ARCHITECTURE.md](./BACKEND_ARCHITECTURE.md).

---

## Prisma errors ([`api/src/lib/prisma-errors.ts`](../../api/src/lib/prisma-errors.ts))

See [ERROR_HANDLING.md](./ERROR_HANDLING.md).

---

## Scoring pipeline

Barrel: [`api/src/lib/scoring.ts`](../../api/src/lib/scoring.ts) → [`api/src/lib/scoring/index.ts`](../../api/src/lib/scoring/index.ts).

### Constants ([`types.ts`](../../api/src/lib/scoring/types.ts))

| Name | Value |
|------|-------|
| `HEURISTIC_SHORT_CIRCUIT_SCORE` | `0.95` |
| `AI_CONFIDENCE_THRESHOLD` | `0.8` |
| `HEURISTIC_PASS_SCORE` | `0.65` |
| `TYPO_SIMILARITY_THRESHOLD` | `0.88` |

### Objective scoring ([`objective.ts`](../../api/src/lib/scoring/objective.ts))

`scoreObjective(type, correctAnswer, answer)` → `{ isCorrect, needsReview }`

| Type | Behavior |
|------|----------|
| `short_text`, `long_text` | `{ isCorrect: null, needsReview: true }` |
| `correctAnswer == null` | needsReview true |
| `multiple_mcq`, `image_selection` | Normalize arrays (trim/lower/sort); JSON stringify equality |
| `numerical` | `Number` compare with abs diff `< 1e-9` |
| Other (e.g. `single_mcq`, `true_false`, `image_mcq`) | String equality of normalized values |

Normalize: strings trim+lower; arrays of strings sorted; numbers unchanged.

### Text normalize ([`text-normalize.ts`](../../api/src/lib/scoring/text-normalize.ts))

- `normalizeText`: NFC, lower, strip non-letter/number to spaces, collapse whitespace
- `normalizeTextCompact`: remove all spaces after normalize

### Similarity ([`text-similarity.ts`](../../api/src/lib/scoring/text-similarity.ts))

Levenshtein distance; `similarity = 1 - dist / maxLen`.

### Text heuristic ([`text-heuristic.ts`](../../api/src/lib/scoring/text-heuristic.ts))

`scoreTextHeuristic(expected, student)` → `HeuristicResult | null`

Returns a high-confidence match only for:

1. Exact normalized or compact match → score 1
2. Whole-answer compact similarity ≥ 0.88 → score `max(0.95, wholeSim)`
3. Expected compact (≥4 chars) substring of student compact → 0.95
4. Fuzzy token / sliding window similarity ≥ 0.88 → 0.93

Otherwise `null` (does not approve paraphrases that omit the keyword — comment in source).

### OpenRouter grader ([`openrouter-grader.ts`](../../api/src/lib/scoring/openrouter-grader.ts))

- URL: `https://openrouter.ai/api/v1/chat/completions`
- `temperature: 0`
- System prompts differ for short vs long text
- User payload JSON includes question, expected, student, type, normalizedExpected/Student
- Parses first JSON object in assistant content: `{ isCorrect, score, confidence, feedback }`
- Retries **once** on malformed JSON; does **not** retry HTTP failures
- Missing API key → `null`
- Deprecated alias: `scoreWithOpenRouter`

### Subjective pipeline ([`subjective-pipeline.ts`](../../api/src/lib/scoring/subjective-pipeline.ts))

`gradeSubjectiveAnswer(params)`:

1. Run heuristic; if score ≥ **0.95** → accept (`isCorrect` if score ≥ **0.65**), no review, source `heuristic`
2. Else if `apiKey` → OpenRouter:
   - confidence ≥ **0.8** → trust `isCorrect` / score / feedback
   - else → `needsReview: true`, keep aiScore/feedback
3. Else fallback → `needsReview: true`, optional heuristic score/feedback

Logs JSON line `[subjective-grading] …`.

`applyAiGradingResult(ai)`:

- confidence ≥ 0.8 + boolean isCorrect → accept
- legacy without confidence: score ≥ 0.65 correct; ≤ 0.35 incorrect; else review

### How attempts route uses scoring ([`attempts/routes.ts`](../../api/src/modules/attempts/routes.ts))

On answer:

1. Always `scoreObjective`
2. If needsReview and type short/long → `gradeSubjectiveAnswer` with env OpenRouter key/model
3. Else if needsReview and API key → `scoreWithOpenRouter` + `applyAiGradingResult`
4. Persist `isCorrect`, `needsReview`, `aiScore`, `aiFeedback` on `AttemptResponse`

---

## Reports service ([`api/src/modules/reports/service.ts`](../../api/src/modules/reports/service.ts))

| Export | Purpose |
|--------|---------|
| `scorePct` / `passFail` | Percentage (1 decimal) vs `passingScore` |
| `getFilters` | Grades, assessments, subjects (subjects filtered by assessment if id given) |
| `listReports` | Paginated lists by type `students\|grade\|assessment\|subject\|question` |
| `getStudentReport` | Full student attempts + responses |
| `streamExportWorkbook` | Streaming XLSX to Express `res` |
| `roundScore` / `exportScorePct` | Export formatting (integer %) |

### Export streaming behavior

1. Resolve filename parts from filters (assessment/grade names or `All`)
2. Load submitted/auto_submitted attempts (slim select) with optional filters
3. Refine names if single distinct assessment/grade in data
4. Set `Content-Type` spreadsheetml + `Content-Disposition` attachment
5. `WorkbookWriter` streaming to `res`
6. One sheet per subject (sanitized unique names ≤31 chars); frozen header; fixed columns + per-question Correct/Incorrect + time seconds
7. Empty data → one empty sheet with fixed columns only

### Prune

Implemented in **routes** not service: transactional delete of school attempt responses + attempts; reset non-`not_started` students to `not_started`. Marked temporary/testing in source comments.

---

## Related

- [BACKGROUND_JOBS.md](./BACKGROUND_JOBS.md)
- [ENDPOINT_DOCUMENTATION.md](./ENDPOINT_DOCUMENTATION.md)
