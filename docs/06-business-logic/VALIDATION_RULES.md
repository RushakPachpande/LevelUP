# Validation Rules — LevelUP

> Zod schemas, pattern helpers, upload limits, and domain checks from source.  
> Primary files: module `routes.ts`, `middleware/validate.ts`, `lib/registration-id.ts`, `lib/upload-limits.ts`, `config/env.ts`.

---

## Global

| Rule | Detail | Source |
|------|--------|--------|
| JSON body size | 2mb | `app.ts` |
| Rate limit `/api` | 120 / 60s | `app.ts` |
| Rate limit `/api/auth` | 20 / 60s | `app.ts` |
| Env | `DATABASE_URL`, `JWT_SECRET` min 16, optional OpenRouter, `STORAGE_PROVIDER` local\|s3 | `env.ts` |
| validateBody / validateQuery | Zod parse → AppError/Zod handler | `validate.ts`, `errors.ts` |

---

## Registration ID

| Context | Rule |
|---------|------|
| Helper | Max 25; `^[A-Za-z0-9_-]{1,25}$`; normalize = trim |
| Student CRUD / import | Enforced |
| Student login API | Only `min(1)` string — pattern **not** applied |
| Student login UI | `required` + trim; pattern helper unused |

Sources: `api/src/lib/registration-id.ts`, `web/src/lib/registration-id.ts`, students routes, auth student login, `student-login.tsx`.

---

## Auth

### Student login body
- `registrationId`: string min 1  
- `force`: boolean optional default false  

### Admin login body
- `email`: email  
- `password`: min 1  
- `totpCode`: optional string  
- `rememberDevice`: boolean default false  
- `force`: boolean default false  

### Passwords (users module)
- Change: current + new; new length 8–128 (route schema)  
- Reset: newPassword min 8  
- Create user: password hashed; email unique → 409  

### TOTP
- Enable: pending secret required; code must match pending  
- Disable/replace: password + current authenticator code  

---

## Students

| Field | Rule |
|-------|------|
| registrationId | trim, 1–25, REG_ID_PATTERN |
| name | required (schema in routes) |
| email/phone/schoolName | optional; schoolName max 200; blank schoolName → null |
| gradeId | uuid; must belong to school |
| isActive | boolean default true |
| List query | page, limit≤100, q, gradeId, schoolName |
| Import file | multipart; ≤15MB; CSV/XLSX |

---

## Assessments

| Field | Typical validation (Zod in routes) |
|-------|-------------------------------------|
| name | string |
| gradeId | uuid |
| questionsPerSubject | int (defaults apply) |
| timerMinutes / warningMinutes | int |
| shuffleQuestions / shuffleOptions | boolean |
| passingScore | number |
| showScoresToStudent | boolean |
| instructions | optional string |
| startsAt / endsAt | optional ISO datetime |
| subjectIds | uuid array optional |

Domain: grade/subjects in school; publish/close by id school-scoped.

---

## Questions

| Rule | Detail |
|------|--------|
| Types | Enum of 8 QuestionTypes |
| gradeId / subjectId | Must exist and be active (assert on write) |
| assessmentId | Context check; stripped before Prisma create |
| content / correctAnswer | JSON; type-specific import rules |
| status | active \| inactive |
| Upload image | image MIME; ≤10MB; requires gradeId, assessmentId, subjectId |
| Import | ≤15MB; context gradeLevel+subjectCode must match for **all** rows before creates |

---

## Settings

### Grades
- Create: label, level, sortOrder?, isActive? (`sortOrder` defaults to level)  
- Patch: label?, sortOrder?, isActive? — **not level**  
- Uniques: school+level, school+label  

### Subjects
- Create: code (lowercased), name, sortOrder, isActive?  
- Patch: name?, sortOrder?, isActive? — **not code**  
- Uniques: school+code, school+name  

---

## Attempts

| Endpoint | Validation |
|----------|------------|
| start | body `{ assessmentId: uuid, subjectId: uuid }` |
| Domain | assessment access; subject on assessment; prior subject completed; questions non-empty; not already completed |
| answer | attempt owned; in_progress; question current; not already answered; answer: unknown (no emptiness check) |
| submit | `{ auto?: boolean }` |
| discard | attemptId param; ownership |

---

## Reports

| Endpoint | Validation |
|----------|------------|
| list | `type` in students\|grade\|assessment\|subject\|question; required filter ids per type |
| export | format xlsx (or omit); filters assessmentId/gradeId/subjectId |
| prune | `{ password, confirm: true }`; password must match admin |
| manual score | `manualScore` 0–1; optional `isCorrect` (default ≥0.7) |
| review-queue | take 100 server-side |

---

## Users / avatars

| Rule | Detail |
|------|--------|
| Avatar | image only; ≤5MB |
| Cannot deactivate self | PATCH isActive false blocked for self |
| Email unique | 409 on conflict |

---

## Uploads (shared limits)

| Kind | Max | Source |
|------|-----|--------|
| Avatar | 5 MB | `api/src/lib/upload-limits.ts`, `web/src/lib/upload-limits.ts` |
| Question image | 10 MB | same |
| Import file | 15 MB | same |

Client: `assertFileSize` before upload where used.

---

## Scoring thresholds (constants, not Zod)

| Constant | Value | File |
|----------|-------|------|
| HEURISTIC_SHORT_CIRCUIT_SCORE | 0.95 | `scoring/types.ts` |
| AI_CONFIDENCE_THRESHOLD | 0.8 | same |
| HEURISTIC_PASS_SCORE | 0.65 | same |
| TYPO_SIMILARITY_THRESHOLD | 0.88 | same |
| Numerical epsilon | 1e-9 | `objective.ts` |

---

## Frontend-only validation

| UI | Rule |
|----|------|
| Student login | HTML required registration ID |
| Admin login | email/password required; TOTP when step=totp |
| Quiz | Does not block empty answer before submit |
| Theme | enum light/dark/system in localStorage |

---

## Not validated / not implemented

| Item | Status |
|------|--------|
| Email deliverability | Not implemented in current project. |
| Payment fields | Not implemented in current project. |
| Analytics consent | Not implemented in current project. |
| S3 credential validation | Not implemented — stub throws |
