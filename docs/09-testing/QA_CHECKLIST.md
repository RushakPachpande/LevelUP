# QA Checklist

Use before release, after major merges, or when verifying a LevelUP-2 clone. Check items against **running** apps (API :3000, Web :5173 or production URLs). Mark N/A only when feature absent by design.

Related: [CRITICAL_PATHS.md](./CRITICAL_PATHS.md) · [TEST_CASES.md](./TEST_CASES.md) · [../11-rebuild-guide/CLONE_VERIFICATION.md](../11-rebuild-guide/CLONE_VERIFICATION.md)

---

## A. Environment readiness

- [ ] Node.js ≥ 24 (`node -v`)
- [ ] Postgres up (`docker compose up -d db` or production DB)
- [ ] API `.env` has `DATABASE_URL`, `JWT_SECRET` (≥16 chars)
- [ ] Migrations applied (`npx prisma migrate deploy` or `migrate dev`)
- [ ] Seed applied if using demo accounts
- [ ] Web `VITE_API_URL` correct for environment (empty + Vite proxy locally)
- [ ] `GET /health` returns OK
- [ ] Optional: `OPENROUTER_API_KEY` set when testing AI grading

---

## B. Automated tests

- [ ] `cd api && npm test` passes (scoring suite)
- [ ] Web automated tests: **Not implemented in current project.** (skip)
- [ ] CI green: **Not implemented in current project.** (skip)

---

## C. Auth & sessions

- [ ] Student login with valid REG
- [ ] Student login rejected when no published in-window assessment
- [ ] Force-login flow shows confirm and kicks prior session
- [ ] Force-login discards incomplete attempts
- [ ] Admin login with password
- [ ] TOTP setup / enable / login with code
- [ ] Trusted device skips TOTP within 24h
- [ ] Disable TOTP revokes trusted devices
- [ ] Refresh keeps session across reload (admin)
- [ ] Logout clears access; refresh cookie gone; TD cookie kept
- [ ] Revoke session from settings kicks other client
- [ ] Student cannot access `/admin` shell
- [ ] Admin cannot use student quiz routes as student role

---

## D. Settings / roster / questions

- [ ] Create/edit grade (level immutable on patch)
- [ ] Create/edit subject (code immutable on patch)
- [ ] Deactivate grade/subject (no delete API)
- [ ] Create/update student; REG pattern enforced on write
- [ ] Import students CSV and XLSX (upsert)
- [ ] Download student sample files
- [ ] Nested questions UI under assessment round
- [ ] Create each question type used in product
- [ ] Upload question image; visible after API restart
- [ ] Import questions; context grade/subject match
- [ ] Inactive question not selected in new attempt

---

## E. Assessments

- [ ] Create draft with defaults
- [ ] Attach/reorder subjects (rounds)
- [ ] Per-subject timer override
- [ ] Publish / close / republish
- [ ] Student visibility only when published + window + grade
- [ ] Assessment delete unavailable (expected)

---

## F. Student attempt behaviour (critical)

- [ ] Dashboard multi-assessment list
- [ ] Sequential subject locking
- [ ] Start creates wall-clock `deadlineAt`
- [ ] Client countdown display-only (server enforces)
- [ ] Forward-only questions (no go back)
- [ ] Leave/reload before deadline **discards** incomplete attempt
- [ ] Restart after discard is fresh (no resume)
- [ ] No heartbeat / pause / tab-count / restart quota UI
- [ ] Deadline expiry **auto-submits** (on-page and via sweeper when away)
- [ ] Completed subject cannot restart
- [ ] `showScoresToStudent` true/false respected
- [ ] Subject-complete and assessment-complete pages

---

## G. Scoring & review

- [ ] Objective items grade on answer
- [ ] Obvious short_text auto-pass without OpenRouter
- [ ] Paraphrase without key → review queue
- [ ] With OpenRouter: high confidence auto; low → review
- [ ] Admin manual score clears `needsReview`
- [ ] Finalize uses manual → AI → isCorrect priority

---

## H. Reports & notifications

- [ ] Admin dashboard tiles load
- [ ] Reports list + filters + student detail
- [ ] Excel export downloads
- [ ] Review queue visible on reports
- [ ] Prune requires password + confirm
- [ ] Notification bell (admin): publish/submit events
- [ ] Mark one / mark all read
- [ ] Student bell: **Not implemented in current project.** (expected absent)

---

## I. Users & chrome

- [ ] Create admin user
- [ ] Change own password
- [ ] Reset other admin password (session kick)
- [ ] Cannot deactivate self
- [ ] Avatar upload / remove
- [ ] Theme light/dark toggle persists
- [ ] Lazy routes show Loading fallback briefly
- [ ] Unknown URL → `/login`

---

## J. Security & limits

- [ ] Unauthenticated API returns 401 where required
- [ ] Student JWT cannot call admin routes
- [ ] Auth rate limit (20/min) observable under burst
- [ ] General API rate limit (120/min) present
- [ ] CORS rejects unexpected origin in production config
- [ ] Uploads not world-writable unexpectedly; prod ownership OK
- [ ] Secrets not committed (`.env` local only)

---

## K. Production / deploy (when applicable)

- [ ] nginx SPA `try_files` deep links work
- [ ] API proxied; `X-Forwarded-Proto` set
- [ ] Export location `proxy_read_timeout` / `send` 600s
- [ ] systemd API restarts on failure
- [ ] Postgres not exposed publicly
- [ ] API binds `127.0.0.1` in production
- [ ] Backup path known (DB + `UPLOAD_DIR`)
- [ ] Other VPS sites unaffected after nginx change

---

## L. Explicit absences (do not fail QA for missing)

- [ ] Product analytics SDK — absent (expected)
- [ ] Email/SMS/push — absent (expected)
- [ ] Payments — absent (expected)
- [ ] S3 storage — stub only; local storage used
- [ ] Multi-school admin tenancy UI — single-school MVP
- [ ] CI workflows — absent (expected)
- [ ] Web unit/E2E suite — absent (expected)

---

## Sign-off

| Field | Value |
|-------|-------|
| Build / commit | |
| Environment | local / staging / production |
| Tester | |
| Date | |
| CP-4 / CP-5 verified | yes / no |
| `npm test` (api) | pass / fail / skipped |
| Open issues | |
