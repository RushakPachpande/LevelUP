# Failure Scenarios — LevelUP

> How failures surface (HTTP codes, client handling, logs). Sources: `api/src/lib/errors.ts`, module routes, `web/src/lib/api.ts`, `web/src/lib/auth.tsx`.

---

## Error plumbing

| Layer | Behavior |
|-------|----------|
| `AppError(status, message, code?)` | JSON `{ error, code? }` |
| Zod validation | Handled in global error handler |
| Multer size / image filter | Mapped in `errors.ts` |
| Prisma known errors | Mapped (e.g. unique conflict) |
| Client `ApiError` | status, message, code, body |
| 401 + refresh | One refresh retry then clear session |

---

## Auth failures

| Scenario | Status / code | Client effect |
|----------|---------------|---------------|
| Bad student/admin credentials | 401 | Message on form |
| No assessment for student | 403 `NO_ASSESSMENT` | Shown to user |
| Active session | 409 `ACTIVE_SESSION` / `ACTIVE_ASSESSMENT` | Force dialog |
| TOTP required | 401 `TOTP_REQUIRED` | Advance to TOTP step |
| Bad TOTP | 401 | Error message |
| Refresh missing/expired | 401 `REFRESH_MISSING` / `REFRESH_EXPIRED` | Re-login |
| Refresh reuse | 401 `REFRESH_REUSE` | Cookie cleared; toast compromised |
| Session kicked | 401 `SESSION_KICKED` | Toast signed in elsewhere |
| Session revoked | 401 `SESSION_REVOKED` | Re-login |
| Forbidden role | 403 | API error |
| Auth rate limit | 429 (express-rate-limit) | Request blocked |

---

## Attempt failures

| Scenario | Response | Notes |
|----------|----------|-------|
| Assessment not found / not published for student | 404 | start/detail |
| Not started / ended window | 403 codes | getActive |
| Invalid subject | 400 | start |
| Previous subject incomplete | 400 | start |
| No questions | 400 | start |
| Already completed | 400 | start |
| Attempt not active on answer | 400 | |
| Already answered | 400 | |
| Question row missing | 500 | answer path |
| Expired during op | 200-style payload with expired flags | finalize auto |
| Discard missing | `{ ok, discarded: false }` | soft |
| Unauthorized other student’s attempt | 404/empty via ownership filter | routes use studentId auth.sub |

---

## Scoring / OpenRouter failures

| Scenario | Behavior |
|----------|----------|
| Missing API key | Skip AI; needsReview / heuristic only |
| HTTP non-OK from OpenRouter | Log `[openrouter-grader]`; return null |
| Malformed JSON | Retry once; then null |
| Thrown fetch error | Log; retry once; null |
| Low confidence | Persist score; needsReview true |

Student answer still saved; grading degradation does not roll back the response create (pipeline runs before/within answer handler — failure yields needsReview path).

---

## Admin CRUD / import failures

| Scenario | Behavior |
|----------|----------|
| Grade not in school (student create) | AppError |
| Reg ID / email unique conflict | Prisma → error handler |
| Import row invalid | Collected in `errors[]` (students) |
| Question import context fail | Blocked response; no creates |
| Question import row fail | Partial creates possible |
| Upload oversize | Multer error → handler |
| Non-image upload where image required | Filter error |
| S3 provider selected | throw “S3 storage is not configured yet…” |
| Cannot deactivate self | AppError on users PATCH |
| Wrong current password | 401 on change-password |
| Wrong prune password | Reject prune |

---

## Reports / export failures

| Scenario | Behavior |
|----------|----------|
| Missing required filters for list type | Validation / AppError |
| Export unsupported format | Only xlsx accepted |
| Very large export | May hit timeout despite 10m allowance; client download abort |
| Review item other school | School-scoped query → not found / empty |

---

## Infrastructure failures

| Scenario | Behavior |
|----------|----------|
| DB down | Prisma errors → 500 |
| No school in DB | `getDefaultSchoolId` → 500 |
| JWT_SECRET invalid/missing | Process fail at env parse |
| CORS origin mismatch | Browser blocks credentialed calls |
| General API rate limit | 429 |

---

## Client UX failure patterns

| Scenario | Behavior |
|----------|----------|
| Network error | ApiError / toast |
| Lazy route load fail | Suspense/error depends on bundler — no custom boundary beyond Suspense fallback “Loading…” |
| Kick during quiz | Next API call clears auth; student loses page session |
| Discard after reload fails | User may see error; attempt may remain until sweeper/start |

---

## Security failure modes

| Scenario | Outcome |
|----------|---------|
| Stolen refresh replay | Family revoke (`REFRESH_REUSE`) |
| Stolen access JWT after force login | `SESSION_KICKED` when version bumps |
| Student enumerates reg IDs | Generic 401 (still timing/oracle risk inherent to ID login) |
| Admin without TOTP | Password-only if totpEnabled false |

---

## Explicitly absent failure domains

| Domain | Status |
|--------|--------|
| Email delivery failures | Not implemented in current project. |
| Payment webhook failures | Not implemented in current project. |
| Analytics collector downtime | Not implemented in current project. |
| S3 IAM/network errors | Not implemented — stub throws before network |
| Multi-instance sweeper double-finalize races | Not implemented coordination; finalize guards status |

---

## Recovery cheatsheet

| Failure | Recovery |
|---------|----------|
| SESSION_KICKED | Login again (force if needed) |
| NO_ASSESSMENT | Admin must publish in-window assessment for grade |
| Stuck incomplete attempt | Start again (discard) or wait for expiry auto-submit |
| needsReview backlog | Admin Reports → score |
| Broken uploads with s3 | Set `STORAGE_PROVIDER=local` |
| Need clean attempt data | Prune (password) — temporary tool |
