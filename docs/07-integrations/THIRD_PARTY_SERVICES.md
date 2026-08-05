# Third-Party Services — LevelUP

> Inventory of external services referenced from **runtime** `api/` and `web/` (not `reference-apps/`).

---

## Summary

| Service | Purpose | Status |
|---------|---------|--------|
| **PostgreSQL** | Primary datastore via Prisma | Implemented (infra; typically Docker locally) |
| **OpenRouter** | Subjective answer grading LLM API | Implemented when `OPENROUTER_API_KEY` set |
| **S3-compatible object storage** | File storage provider | **Stub only** — throws (`STORAGE_PROVIDER=s3`) |
| Email (SMTP/SendGrid/etc.) | Transactional mail | Not implemented in current project. |
| Payments (Stripe/etc.) | Billing | Not implemented in current project. |
| Product analytics (GA/Mixpanel/etc.) | Telemetry | Not implemented in current project. |
| Push (FCM/APNs) | Mobile/web push | Not implemented in current project. |

---

## PostgreSQL + Prisma

- **Config:** `DATABASE_URL` (`api/src/config/env.ts`)
- **Client:** `api/src/lib/prisma.ts`
- **Schema:** `api/prisma/schema.prisma`
- Not a SaaS integration beyond the database server itself.

---

## OpenRouter

| Item | Detail |
|------|--------|
| URL | `https://openrouter.ai/api/v1/chat/completions` |
| Code | `api/src/lib/scoring/openrouter-grader.ts` |
| Env | `OPENROUTER_API_KEY` (optional, default `''`), `OPENROUTER_MODEL` (default `openai/gpt-4o-mini`) |
| Used by | Subjective grading pipeline (`subjective-pipeline.ts`); optional path for some needsReview non-text in attempts routes |
| Auth | `Authorization: Bearer {apiKey}` |
| Behavior | temperature 0; JSON grade; retry once on malformed JSON; no HTTP retry |
| If unset/fail | Grading falls back to heuristic / `needsReview` |

See also [EXTERNAL_APIS.md](./EXTERNAL_APIS.md).

---

## Object storage (S3)

| Item | Detail |
|------|--------|
| Env | `STORAGE_PROVIDER=local\|s3` |
| Code | `api/src/lib/storage.ts` — `S3StorageProviderStub` |
| Behavior | `save` / `delete` throw: “S3 storage is not configured yet…” |
| Credentials | Not implemented in current project. |

Local disk is the working provider (`LocalStorageProvider`). See [STORAGE.md](./STORAGE.md).

---

## npm libraries that call out (not SaaS product integrations)

These are libraries, not separate product integrations to configure beyond env:

- `otplib` / `qrcode` — local TOTP/QR generation
- `exceljs`, `csv-parse`, `csv-stringify` — file formats
- `bcryptjs`, `jsonwebtoken` — crypto
- Browser `fetch` to OpenRouter from API process

---

## Explicitly not integrated

Documented separately:

- [EMAILS.md](./EMAILS.md) — Not implemented in current project.
- [PAYMENTS.md](./PAYMENTS.md) — Not implemented in current project.
- [ANALYTICS.md](./ANALYTICS.md) — Not implemented in current project.

`reference-apps/**` contains nodemailer and other legacy integrations; **not runtime**.
