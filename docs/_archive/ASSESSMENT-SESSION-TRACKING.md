# Assessment Session Tracking — Historical Reference

> **Status:** Removed from the live runtime (Aug 2026) via the *Simplify Assessment Session Management* change.  
> **Purpose:** Preserve architecture, APIs, schema, and intended behaviours so session liveness (heartbeat / beacons / pause / tab tracking / restart quotas) can be restored or redesigned later without rediscovering from scratch.  
> **Current live behaviour:** see root [`README.md`](../README.md) (*Assessment attempt behaviour*).

Related historical specs (superseded; kept for detail):

- [`Configurable Assessment Timer Behaviour.md`](./Configurable%20Assessment%20Timer%20Behaviour.md)
- [`Configurable Assessment Timer Strategy.md`](./Configurable%20Assessment%20Timer%20Strategy.md)

Implementation plans (Cursor):

- `.cursor/plans/configurable_timer_modes_857432b5.plan.md`
- `.cursor/plans/heartbeat_timer_strategy_5d3bcaaa.plan.md`
- `.cursor/plans/assessment_mfa_session_fix_6dd1750d.plan.md` (tab-switch UI + pause)
- `.cursor/plans/assessment_session_simplify_48db7c73.plan.md` (removal)

---

## 1. Why this existed

Goals of the pre-simplify system:

1. Know whether a student was **still actively taking** a subject attempt (liveness).
2. Decide what happens when they **disconnect** (tab/browser close, crash, offline) according to a server-wide policy.
3. Keep the **timer authoritative on the server** (client countdown was display-only).
4. Optionally **count tab switches** as a soft anti-cheat signal for admins.
5. Optionally **limit how many times** a student could interrupt and start over (`maxRestarts`).

Unload / `beforeunload` alone is unreliable in browsers. The design therefore used **heartbeat as primary disconnect detection**, with unload beacons as a best-effort supplement.

---

## 2. What we have now (post-simplify)

| Concern | Current behaviour |
|--------|-------------------|
| Liveness / heartbeat | **None** |
| Unload / offline beacon | **None** |
| Pause / resume | **None** |
| Tab-switch count | **None** |
| `TIMER_FUNCTION` modes | **Removed** (env vars gone) |
| Restart quotas (`maxRestarts`) | **Removed** |
| Leave before deadline, return later | Incomplete attempt + answers **deleted**; `POST /start` creates a **fresh** attempt |
| Browser reload of quiz page | Treated as exit → `POST /:id/discard` → back to student assessment list |
| Timer expiry | **Unchanged:** auto-submit via client → `GET /current`, answer/submit checks, and deadline sweeper (~15s) |
| Text selection on quiz | Disabled (`select-none`); inputs may use `select-text` |

Key live files:

- [`api/src/modules/attempts/routes.ts`](../api/src/modules/attempts/routes.ts) — `start`, `discard`, `current`, `answer`, `submit`
- [`api/src/lib/attempt-lifecycle.ts`](../api/src/lib/attempt-lifecycle.ts) — `discardIncompleteAttempt`, `finalizeAttempt`, `isTimeExpired`
- [`api/src/lib/attempt-sweeper.ts`](../api/src/lib/attempt-sweeper.ts) — **deadline expiry only**
- [`web/src/pages/assessment.tsx`](../web/src/pages/assessment.tsx)

Migration that dropped the old columns/tables:

- `api/prisma/migrations/20260805020000_simplify_attempt_session/`

---

## 3. What we had previously (architecture)

```text
Student on quiz page
  ├─ every ~20s → POST /api/attempts/:id/heartbeat  → lastHeartbeat = now
  ├─ pagehide / beforeunload / offline → POST /api/attempts/:id/disconnect (keepalive; best-effort)
  ├─ visibilitychange hidden → POST /api/attempts/:id/event { type: "tab_blur" } → tabSwitchCount++
  └─ local 1s countdown (display only); at 0 → GET /current (server decides auto-submit)

Background (API process)
  └─ sweeper every ~15s
       ├─ deadlineAt <= now (running) → finalizeAttempt(auto)
       └─ lastHeartbeat older than HEARTBEAT_TIMEOUT_MS (~45s) → applyDisconnectStrategy(TIMER_FUNCTION)
```

**Important design note:** browsers often fail to deliver unload beacons. Disconnect policy was driven primarily by **missed heartbeats**, not by close events.

---

## 4. Environment configuration (removed)

```env
# api/.env — no longer used
TIMER_FUNCTION=start-over          # pause-timer | start-over | none
HEARTBEAT_INTERVAL_MS=20000        # client guidance; exposed on /current + dashboard
HEARTBEAT_TIMEOUT_MS=45000         # sweeper: stale if lastHeartbeat older than this
```

Defaults when unset were: `start-over`, interval `20000`, timeout `45000`.

Server-wide only (not per school / per assessment). Changing required API restart.

Helper module (deleted): `api/src/lib/timer-mode.ts` — `getTimerFunction()`, `isRestartsExhausted()`.

---

## 5. TIMER_FUNCTION modes — expected product behaviour

These were the **intended** behaviours when a disconnect was detected (stale heartbeat or disconnect beacon).

### 5.1 `pause-timer`

| On disconnect | On return |
|---------------|-----------|
| Freeze timer: store `remainingMs`, set `pausedAt` / status `paused` | Resume with **same remaining time**; answered questions stay locked; unanswered may be **reshuffled** |

- Progress and answers **preserved**.
- Time offline does **not** count against the student.
- Example: 60 min exam, worked 18 min (42 left), offline 2 hours → returns with **42 minutes**.

### 5.2 `start-over` (historical default)

| On disconnect | On return |
|---------------|-----------|
| **Void** current attempt (delete row + answers); increment per-subject `restartCount` | Fresh attempt (full timer, new shuffle if enabled) **if** under `maxRestarts` quota |

- Behaves as if the student never started that subject attempt (except restart counter).
- Admin-configurable **Max restarts (per subject)** on the assessment:
  - `null` = unlimited
  - `0` = first start allowed; after one interrupt, blocked until admin reset
  - `N` = after N interrupts, further starts blocked (`RESTARTS_EXHAUSTED`)
- Counter key: `(studentId, assessmentId, subjectId)` in `SubjectAttemptRestart`.
- Admin could reset from Reports → student detail.

### 5.3 `none`

| On disconnect | On return |
|---------------|-----------|
| No pause/void; wall-clock `deadlineAt` keeps running | Continue same attempt, or find it already **auto_submitted** if deadline passed while away |

- Classic continuous exam clock.

### Grace period

Disconnects within ~**10 seconds** of `startedAt` (`DISCONNECT_GRACE_MS`) were ignored to avoid false voids from React Strict Mode remounts / flaky early unload.

---

## 6. Schema fields that were removed

### `SubjectAttempt` (dropped columns)

| Field | Role |
|-------|------|
| `lastHeartbeat` | Liveness timestamp updated by heartbeat |
| `pausedAt` | When pause began |
| `remainingMs` | Frozen remaining time while paused |
| `tabSwitchCount` | Incremented on `tab_blur` events |

### `Assessment`

| Field | Role |
|-------|------|
| `maxRestarts` | Quota for `start-over` voids |

### `SubjectAttemptRestart` (table dropped)

| Field | Role |
|-------|------|
| `restartCount` | Number of interrupted voids |
| `exhaustedAt` | When quota was exhausted |

### Enum `AttemptStatus`

Values `paused` and `voided` may still exist in Postgres (enum value removal is painful). The app **stopped writing** them after simplify. Prefer reusing them if restoring pause/void rather than inventing new names.

Historical migrations that **added** these (do not edit; use as archaeology):

- `20260804040000_attempt_pause_tab_switch`
- `20260804060000_timer_restarts`
- `20260804070000_attempt_heartbeat_status`
- `20260805020000_simplify_attempt_session` — **removal**

---

## 7. APIs that existed (and were removed)

| Method | Path | Role |
|--------|------|------|
| `POST` | `/api/attempts/:id/heartbeat` | Touch `lastHeartbeat`; sync deadline; may auto-submit if expired |
| `POST` | `/api/attempts/:id/disconnect` | Best-effort unload/offline → `applyDisconnectStrategy` |
| `POST` | `/api/attempts/:id/pause` | Alias of disconnect |
| `POST` | `/api/attempts/:id/resume` | Explicit resume when `TIMER_FUNCTION=pause-timer` (web often used `/start` instead) |
| `POST` | `/api/attempts/:id/event` | Generic events; `tab_blur` incremented `tabSwitchCount` + admin `anti_cheat` notification |

Still present (simplified): `GET /dashboard`, `GET /dashboard/:assessmentId`, `POST /start`, `GET /:id/current`, `POST /:id/answer`, `POST /:id/submit`, plus **`POST /:id/discard`** (reload / explicit discard without restart quota).

Lifecycle helpers that existed:

- `pauseAttemptRecord` / `resumeAttemptRecord` (reshuffle unanswered optional)
- `abandonAttemptRecord` (delete + bump restart count)
- `applyDisconnectStrategy` (branch on `TIMER_FUNCTION` + grace)
- Sweeper: stale heartbeat branch **and** deadline branch

---

## 8. Frontend behaviour (removed pieces)

File: `web/src/pages/assessment.tsx`

| Feature | Behaviour |
|---------|-----------|
| Heartbeat loop | While not paused, `POST .../heartbeat` immediately then every `heartbeatIntervalMs` (~20s) |
| Disconnect beacon | `fetch(..., { keepalive: true })` on `pagehide`, `beforeunload`, `offline` — **not** on React effect teardown |
| Online | Refetch `/current` |
| Tab switches | `visibilitychange` → hidden → `POST .../event` `{ type: 'tab_blur' }`; sticky badge with tone bands (≤5 amber, ≤10 orange, else red) |
| Paused UI | Timer showed “Paused”; banner; answer submit disabled |
| Copy/paste | Already blocked; kept after simplify |

Dashboard / subject detail used states: `locked` | `available` | `in_progress` | `paused` | `completed` | `exhausted`, with **Resume** vs **Start** and restart-count hints when `TIMER_FUNCTION=start-over`.

---

## 9. Tab-switch / anti-cheat tracking (removed)

End-to-end:

1. Quiz page fires on `document.visibilityState === 'hidden'`.
2. `POST /event` with `type: 'tab_blur'`.
3. If attempt `in_progress`, `tabSwitchCount += 1`.
4. `notifySchoolAdmins` with `type: 'anti_cheat'` (NotificationBell; title only — count mainly in payload).
5. Count also returned from `GET /current` for badge restore.

**Did not** pause or disconnect the attempt (comment in UI: “Tab switch: count only”).

Focus/blur on `window` was **not** used for counting (visibility only).

---

## 10. Auto-submit vs disconnect (do not conflate)

These were always separate concerns:

| Event | Expected outcome (historical) |
|-------|-------------------------------|
| Timer hits 0 while attempt still “open” | **Auto-submit** (`finalizeAttempt(..., true)`) — all modes |
| Disconnect / stale heartbeat | Apply **`TIMER_FUNCTION`** (pause / void / ignore) |
| Student still answering after disconnect in `pause-timer` | Reject or auto-resume depending on route |

After simplify: only **auto-submit on deadline** remains; early exit is **lazy discard on next start/reload**, not real-time disconnect detection.

---

## 11. Edge cases worth remembering when restoring

1. **Strict Mode / SPA remount** — do not void on React cleanup; use grace window and/or only beacon on real unload.
2. **Unload is unreliable** — prefer heartbeat + sweeper as primary.
3. **Unique `(studentId, assessmentId, subjectId)`** — void = delete attempt (and cascaded responses), then create new; do not leave duplicate live rows.
4. **Multi-instance API** — in-process sweeper needs a single API process or sticky routing / shared worker (same constraint as today’s deadline sweeper).
5. **Resume entrypoint** — product used `POST /start` for both start and resume; dedicated `/resume` existed but was little used by the web client.
6. **Expired while paused** — finalize as auto-submit when remaining ≤ 0 on resume.
7. **Auth “active sessions”** — separate from attempt heartbeat (`sessionVersion` / login devices). Do not mix when restoring.

---

## 12. Suggested restore checklist

If product requires heartbeat / modes again:

1. Re-add schema columns/tables via a **new** migration (never edit old migration SQL). Reintroduce `lastHeartbeat`, pause fields, `tabSwitchCount`, `maxRestarts`, `SubjectAttemptRestart` as needed.
2. Restore `TIMER_FUNCTION` + heartbeat env in `env.ts` / `.env.example`.
3. Restore `timer-mode.ts` and lifecycle helpers (`pause` / `resume` / `applyDisconnectStrategy` / restart-aware abandon).
4. Extend sweeper: deadline finalize **plus** stale-heartbeat disconnect.
5. Re-add routes: `heartbeat`, `disconnect` (+ optional `pause`/`resume`/`event`).
6. Wire `assessment.tsx`: heartbeat interval, optional beacon, optional tab badge; keep server-driven expiry.
7. Restore admin max-restarts UI and reports restart reset if using `start-over`.
8. Decide product conflict with current “always discard on early return” rule — modes `pause-timer` / `none` contradict that; document which policy wins.

Git archaeology: search history for `applyDisconnectStrategy`, `lastHeartbeat`, `beaconDisconnect`, `tab_blur`, `SubjectAttemptRestart` before commit(s) that applied `20260805020000_simplify_attempt_session`.

---

## 13. Quick comparison

| | Pre-simplify | Post-simplify (current) |
|--|--------------|-------------------------|
| Know student closed quiz | Heartbeat miss (~45s) + optional beacon | No; discard when they return / reload |
| Pause timer | `pause-timer` mode | No |
| Void + restart limit | `start-over` + `maxRestarts` | Unlimited fresh starts; no counter |
| Wall clock only | `none` mode | Always wall-clock deadline; early return = discard |
| Tab switches | Counted + badge + admin notify | None |
| Auto-submit on deadline | Yes | Yes (unchanged intent) |
