# LevelUp

Intelligent assessment platform for school students (Grades configurable; seeded 5–8).

## Apps

- [`api/`](api/) — Express + Prisma + PostgreSQL (standalone)
- [`web/`](web/) — Vite + React SPA (student + admin)

See [HOW-TO-RUN.md](HOW-TO-RUN.md) for local setup.

## Docs

- [docs/PRD.md](docs/PRD.md)
- [docs/BRD (RAW IDEA).md](docs/BRD%20(RAW%20IDEA).md)
- [docs/Configurable Assessment Timer Behaviour.md](docs/Configurable%20Assessment%20Timer%20Behaviour.md)
- [docs/PRODUCTION-HOSTING.md](docs/PRODUCTION-HOSTING.md) — production VPS + nginx

`reference-apps/` is legacy reference only and is not part of the runtime.

---

## Assessment timer behaviour (`TIMER_FUNCTION`)

Disconnect handling is **heartbeat-first**. The assessment page posts `POST /api/attempts/:id/heartbeat` about every **20s**. An in-API sweeper (every **15s**) treats a subject attempt as disconnected when `lastHeartbeat` is older than **`HEARTBEAT_TIMEOUT_MS`** (default **45s**), then applies `TIMER_FUNCTION`. Unload / `POST .../disconnect` beacons remain a best-effort supplement only — browsers often fail to deliver them, so they are not the primary signal.

```env
# api/.env
TIMER_FUNCTION=start-over
HEARTBEAT_INTERVAL_MS=20000
HEARTBEAT_TIMEOUT_MS=45000
```

If `TIMER_FUNCTION` is omitted, the default is **`start-over`**.

Set these in [`api/.env`](api/.env) (see [`api/.env.example`](api/.env.example)). Restart the API after changing them. Behaviour is read at process startup — it is not configured per school in the database.

The client countdown is display-only; expiry and auto-submit are confirmed by the API (`/current`, heartbeat, or answer/submit). MVP assumes a **single API process** (or sticky routing) for the in-process sweeper.

See also [docs/Configurable Assessment Timer Strategy.md](docs/Configurable%20Assessment%20Timer%20Strategy.md).

### Supported values

| Value | What happens on unexpected exit | When the student returns |
|-------|----------------------------------|---------------------------|
| **`pause-timer`** | Timer pauses; remaining time is stored. Progress and answers are kept. | Resume with the same remaining time; answered questions stay locked; unanswered questions may be reshuffled. |
| **`start-over`** (default) | Current subject attempt is **voided** (answers discarded). A per-subject restart counter increments. | Fresh attempt with full timer and new shuffle (if enabled), **unless** the admin restart limit is exhausted. |
| **`none`** | Timer keeps running on the server (wall clock). Exit does not pause or void. | Continue the same attempt, or find it already **auto-submitted** if time ran out while offline. |

### Mode details

#### `pause-timer`

Use when you want fairness after accidental disconnects without wiping progress.

**Example:** 60-minute subject; student works 18 minutes then loses connectivity (42 minutes left). They return two hours later and still have **42 minutes**.

#### `start-over` (default)

Use when any incomplete exit should cancel that attempt, like a strict exam centre policy with limited retries.

Admins configure **Max restarts (per subject)** on each assessment:

- **Unlimited** — interruptions do not block starting again.
- **Disabled (0)** — first start is allowed; after one interrupted exit, that subject cannot be started again until an admin resets the counter.
- **Limited (N)** — after **N** interrupted exits for that subject, further starts are blocked (`RESTARTS_EXHAUSTED`).

Restart counters are per `(student, assessment, subject)`. Admins can **reset** a student’s counter from **Reports → student detail**.

**Example:** Max restarts = 5. Student interrupts five times → restart count = 5 → sixth start is blocked until an admin resets the counter.

#### `none`

Use for traditional timed exams where the clock never stops.

**Example:** 60-minute subject; student disconnects after 20 minutes and returns 50 minutes later → attempt is already auto-submitted with only the questions they answered graded.

### Choosing a mode

- Prefer **`pause-timer`** for homework-style or low-stakes assessments where connectivity is unreliable.
- Prefer **`start-over`** when incomplete exits should burn an attempt (with an admin-configured retry budget).
- Prefer **`none`** when the institution requires a continuous wall-clock timer regardless of client connectivity.

### Related settings

| Setting | Where |
|---------|--------|
| `TIMER_FUNCTION` | `api/.env` (server-wide) |
| `HEARTBEAT_INTERVAL_MS` | `api/.env` (client guidance; exposed on dashboard/`/current`) |
| `HEARTBEAT_TIMEOUT_MS` | `api/.env` (sweeper stale threshold) |
| Max restarts per subject | Admin → Assessments → create/edit assessment |
| Reset a student’s restart counter | Admin → Reports → open student → Restart counters / Reset restarts |
