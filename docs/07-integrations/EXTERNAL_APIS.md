# External APIs — LevelUP

> HTTP calls from the LevelUP API process to systems outside the app.  
> Sources: `api/src/lib/scoring/openrouter-grader.ts`, `api/src/config/env.ts`, `api/src/lib/scoring/subjective-pipeline.ts`.

---

## Inventory

| API | Direction | Status |
|-----|-----------|--------|
| OpenRouter Chat Completions | API → OpenRouter | Implemented (optional key) |
| Email provider API | — | Not implemented in current project. |
| Payment API | — | Not implemented in current project. |
| Analytics ingest API | — | Not implemented in current project. |
| S3 API | — | Not implemented — storage stub throws before network |

Browser clients call only the LevelUP API (`web/src/lib/api.ts`); they do not call OpenRouter directly.

---

## OpenRouter — Chat Completions

### Endpoint

`POST https://openrouter.ai/api/v1/chat/completions`

Constant: `OPENROUTER_URL` in `openrouter-grader.ts`.

### Configuration

| Env | Default | Required |
|-----|---------|----------|
| `OPENROUTER_API_KEY` | `''` | Optional — empty disables AI path |
| `OPENROUTER_MODEL` | `openai/gpt-4o-mini` | Optional |

### Request shape

Headers:

- `Authorization: Bearer {apiKey}`
- `Content-Type: application/json`

Body:

- `model`: from env
- `temperature`: `0`
- `messages`:
  - `system`: examiner prompt (short vs long rules) from `buildSystemPrompt`
  - `user`: JSON string with `question`, `expected`, `student`, `type`, `normalizedExpected`, `normalizedStudent`

### Response handling

1. Non-OK HTTP → log `[openrouter-grader]`; return `null` (no HTTP retry).
2. Parse first JSON object in assistant content via regex + `JSON.parse`.
3. Require boolean `isCorrect`, numeric `score`/`confidence` (clamped 0–1).
4. Malformed → retry entire call once; then `null`.
5. Thrown errors → retry once; then `null`.

### Mapping to domain

`gradeWithOpenRouter` → `AiGradeResult` `{ isCorrect, score, confidence, feedback }`.

Pipeline (`subjective-pipeline.ts`):

- If confidence ≥ `AI_CONFIDENCE_THRESHOLD` (0.8) → trust; `needsReview` false (unless other rules).
- Else → `needsReview` true with score/feedback retained.

Deprecated alias: `scoreWithOpenRouter` in same file.

### When invoked

- Subjective path for `short_text` / `long_text` after heuristic does not short-circuit.
- Attempts answer route may also call OpenRouter for some non-text `needsReview` cases when API key present (see attempts scoring branch).

### Failure mode

Silent degradation to heuristic/fallback + `needsReview`; student answer still persisted.

---

## External APIs not present

| API class | Status |
|-----------|--------|
| SMTP / SendGrid / SES / Resend | Not implemented in current project. |
| Stripe / PayPal / Razorpay | Not implemented in current project. |
| GA4 / Segment / Mixpanel | Not implemented in current project. |
| AWS S3 / R2 SDK calls | Not implemented in current project. |
| SMS / WhatsApp OTP | Not implemented in current project. |

---

## Inbound webhooks

**Not implemented in current project.** No webhook routes under `api/src/app.ts` mounts.
