# LevelUp

Intelligent assessment platform for school students (Grades configurable; seeded 5–8).

## Apps

- [`api/`](api/) — Express + Prisma + PostgreSQL (standalone)
- [`web/`](web/) — Vite + React SPA (student + admin)

See [HOW-TO-RUN.md](HOW-TO-RUN.md) for local setup.

## Docs

- [docs/PRD.md](docs/PRD.md)
- [docs/BRD (RAW IDEA).md](docs/BRD%20(RAW%20IDEA).md)
- [docs/ASSESSMENT-SESSION-TRACKING.md](docs/ASSESSMENT-SESSION-TRACKING.md) — historical heartbeat / beacon / timer modes / tab tracking (for future restore)
- [docs/Configurable Assessment Timer Behaviour.md](docs/Configurable%20Assessment%20Timer%20Behaviour.md) — historical; superseded by behaviour below
- [docs/PRODUCTION-HOSTING.md](docs/PRODUCTION-HOSTING.md) — production VPS + nginx

`reference-apps/` is legacy reference only and is not part of the runtime.

---

## Assessment attempt behaviour

- Each subject attempt has a wall-clock **deadline**. The client countdown is display-only; expiry and **auto-submit** are confirmed by the API (`GET /current`, answer/submit, or the in-API deadline sweeper every ~15s).
- If a student **leaves before the deadline** and later starts that subject again (or reloads the quiz page), the incomplete attempt and its answers are **discarded** and a fresh attempt is created. There is no heartbeat, pause/resume, tab-switch counting, or restart quota.
- If the **timer expires** while the attempt is still open (student on the page or away), the attempt is **auto-submitted** with answers so far — same as before.
- MVP assumes a **single API process** (or sticky routing) for the in-process sweeper.
