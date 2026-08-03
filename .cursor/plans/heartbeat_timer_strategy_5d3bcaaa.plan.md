---
name: Heartbeat Timer Strategy
overview: "Upgrade the existing TIMER_FUNCTION modes to a heartbeat-first architecture: evolve SubjectAttempt with lastHeartbeat and richer status, run an in-API stale-session sweeper (~45s), keep disconnect beacons as a best-effort supplement, and harden client sync so the backend alone decides expiry."
todos:
  - id: hb-schema
    content: "Migration: lastHeartbeat + AttemptStatus paused/voided"
    status: completed
  - id: hb-api
    content: Heartbeat route + applyDisconnectStrategy shared helper
    status: completed
  - id: hb-sweeper
    content: In-API 15s sweeper for stale heartbeats and deadline expiry
    status: completed
  - id: hb-client
    content: Assessment page 20s heartbeat; server-driven expiry/sync
    status: completed
  - id: hb-readme
    content: "README: heartbeat architecture and TIMER_FUNCTION notes"
    status: completed
isProject: false
---

# Heartbeat-Based Configurable Timer Strategy

## Locked decisions

- **1A:** Heartbeat every **20s** is primary disconnect detection; miss ~**45s** → apply `TIMER_FUNCTION`. Unload/`POST .../disconnect` remains best-effort only.
- **2A:** Evolve existing [`SubjectAttempt`](api/prisma/schema.prisma) (no new `AssessmentSession` table).
- **3A:** In-process sweeper inside the Express API (interval ~15s).

Builds on current work: `TIMER_FUNCTION`, pause/void/none branching, `maxRestarts`, `SubjectAttemptRestart`, reports reset, README section.

```mermaid
flowchart TD
  Client[Assessment page] -->|heartbeat 20s| HB[POST attempts id heartbeat]
  HB --> Touch[Update lastHeartbeat only]
  Sweep[In-API sweeper every 15s] --> Stale["in_progress and lastHeartbeat older than 45s"]
  Stale --> Mode{TIMER_FUNCTION}
  Mode -->|pause-timer| Pause[Set paused remainingMs]
  Mode -->|start-over| Void[Abandon increment restartCount]
  Mode -->|none| Ignore[No state change wall clock]
  Beacon[disconnect beacon] -->|optional early| Mode
  ClientTick[UI countdown] -->|display only| ServerCheck[Every answer submit current validated server-side]
```

---

## 1. Schema / status

[`api/prisma/schema.prisma`](api/prisma/schema.prisma) `SubjectAttempt`:

- Add `lastHeartbeat DateTime?` (`last_heartbeat`)
- Extend `AttemptStatus` with `paused` and `voided` (keep `in_progress`, `submitted`, `auto_submitted`; map today: paused uses `pausedAt`+`remainingMs` while status stays `in_progress` → migrate to status `paused` for clarity)
- On start: set `lastHeartbeat = now`, status `in_progress`
- Void path: prefer delete (current unique constraint) **or** mark `voided` then delete; keep restart counter table as today
- Migration + regenerate

Env (optional knobs, defaults locked):

```ts
HEARTBEAT_INTERVAL_MS default 20000  // client guidance / docs
HEARTBEAT_TIMEOUT_MS default 45000   // sweeper threshold
```

Expose timeout/interval on dashboard or `GET /api/attempts/:id/current` so the client does not hardcode.

---

## 2. Heartbeat API

[`api/src/modules/attempts/routes.ts`](api/src/modules/attempts/routes.ts):

- `POST /:attemptId/heartbeat` (student, attempt `in_progress` or `paused` only if policy allows — **only touch when `in_progress` running**)
  - Auth + ownership check
  - `update { lastHeartbeat: now }` only
  - Return `{ ok, serverNow, deadlineAt?, remainingMs?, status }` for display sync
  - If attempt already paused/voided/submitted: return current status (no error storm)

- Keep `POST /:attemptId/disconnect` as supplement: same strategy handler as sweeper (idempotent)

Centralize strategy execution in one helper, e.g. `applyDisconnectStrategy(attemptId)` used by sweeper + disconnect.

---

## 3. In-API sweeper

New [`api/src/lib/attempt-sweeper.ts`](api/src/lib/attempt-sweeper.ts), started from [`api/src/index.ts`](api/src/index.ts):

- `setInterval` every **15s**
- Find `SubjectAttempt` where `status === in_progress`, not paused (`pausedAt` null / status not paused), `lastHeartbeat < now - HEARTBEAT_TIMEOUT_MS` (null heartbeat treated as stale if `startedAt` also older than timeout)
- For each: `applyDisconnectStrategy`
  - `pause-timer` → pause + remainingMs (existing logic)
  - `start-over` → abandon/void + restart count (existing)
  - `none` → no-op (deadline continues; separate expiry finalize on access or sweeper pass for `deadlineAt <= now` → auto-submit)
- Also sweep expired running attempts (`deadlineAt <= now` and not paused) → `finalizeAttempt(..., true)` for all modes
- Guard against overlapping ticks (mutex flag)
- Log counts at debug level

---

## 4. Backend authority (harden)

- Client must not auto-submit solely from local `remainingMs <= 0`; call `POST .../submit { auto: true }` only after server confirms expiry via `/current` or submit response `expired`
- Prefer: timer tick calls lightweight sync (heartbeat response or periodic `/current`) and navigates away only when API says `expired` / `autoSubmitted`
- Answer/submit/current already validate deadline — keep; reject answers on paused/voided

`pause-timer` resume: on `/start` or `/current`, resume + reshuffle unanswered (existing). Heartbeat resumes only after unpause (student re-enter).

---

## 5. Frontend

[`web/src/pages/assessment.tsx`](web/src/pages/assessment.tsx):

- While attempt active and not paused: `setInterval` heartbeat every 20s → `POST /api/attempts/:id/heartbeat`
- On heartbeat response, refresh displayed deadline/`remainingMs` from server
- Keep `disconnect` beacon on unmount/pagehide/offline as supplement
- Local countdown display-only; expiry navigation driven by server flags

[`web/src/pages/student-dashboard.tsx`](web/src/pages/student-dashboard.tsx): show paused vs in_progress if status exposed; resume via `/start` as today.

---

## 6. Reports / README

- Reports: surface `paused` if status used; restart fields already present; optional `lastHeartbeat` not required in UI
- Update [`README.md`](README.md) timer section: heartbeat architecture, why not unload-primary, sweeper timeout defaults, point to strategy doc

---

## Implementation order

1. Migration: `lastHeartbeat` + status enum `paused`/`voided`  
2. `applyDisconnectStrategy` refactor + heartbeat route  
3. Attempt sweeper + env timeouts  
4. Assessment page heartbeat + server-driven expiry  
5. Align pause status with dashboard/reports  
6. README heartbeat notes  

## Out of scope

- Separate AssessmentSession table / Redis  
- Multi-instance distributed lock (single API process assumed for MVP; document sticky/single-replica sweeper caveat)  
- Full heartbeat history table (optional later)
