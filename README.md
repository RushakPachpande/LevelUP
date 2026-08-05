# LevelUp

Intelligent assessment platform for school students (Grades configurable; seeded 5–8).

## Apps

- [`api/`](api/) — Express + Prisma + PostgreSQL (the only place with business logic, scoring, permissions and data access)
- [`levelup-client/`](levelup-client/) — Vite + React SPA for students (dev port 5173)
- [`levelup-admin/`](levelup-admin/) — Vite + React SPA for administrators (dev port 5174)

Both frontends are presentation layers talking to the same API. The API's `CORS_ORIGIN` must list both origins.

See [HOW-TO-RUN.md](HOW-TO-RUN.md) for local setup, or the rebuild suite at [docs/10-devops/LOCAL_SETUP.md](docs/10-devops/LOCAL_SETUP.md).

## Docs

**Canonical rebuild blueprint:** [docs/README.md](docs/README.md)

Historical / superseded notes (not authoritative for current behavior): [docs/_archive/](docs/_archive/)

`reference-apps/` is legacy reference only and is not part of the runtime.

---

## Assessment attempt behaviour

- Each subject attempt has a wall-clock **deadline**. The client countdown is display-only; expiry and **auto-submit** are confirmed by the API (`GET /current`, answer/submit, or the in-API deadline sweeper every ~15s).
- If a student **leaves before the deadline** and later starts that subject again (or reloads the quiz page), the incomplete attempt and its answers are **discarded** and a fresh attempt is created. There is no heartbeat, pause/resume, tab-switch counting, or restart quota.
- If the **timer expires** while the attempt is still open (student on the page or away), the attempt is **auto-submitted** with answers so far — same as before.
- MVP assumes a **single API process** (or sticky routing) for the in-process sweeper.

---

## Sessions

- Every login creates a persistent `AuthSession` row carrying browser, OS, IP, login time and last activity, plus a derived status of `ACTIVE`, `REVOKED` or `EXPIRED`.
- Only one session per account may be `ACTIVE`. Logging in elsewhere returns `409 ACTIVE_SESSION` (or `ACTIVE_ASSESSMENT` for a student mid-attempt); the frontend confirms, then retries with `force` to revoke the old session.
- Protected requests validate the JWT and the session together. Revoked sessions get `401 SESSION_REVOKED`, expired ones `401 SESSION_EXPIRED`, and a takeover elsewhere `401 SESSION_KICKED` — all force a client logout.
