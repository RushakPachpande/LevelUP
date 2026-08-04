---
name: Assessment session simplify
overview: "Simplify assessment session management: disable text selection on the quiz UI, remove heartbeat/disconnect/tab-switch/timer-mode/restart-limit infrastructure, keep deadline auto-submit unchanged, and discard incomplete attempts whenever a student re-enters before the timer expires."
todos:
  - id: text-select
    content: Add select-none on assessment UI; select-text on editable inputs only
    status: completed
  - id: fe-strip-tracking
    content: Remove heartbeat, disconnect beacons, tab-switch UI; add reload-as-exit; simplify dashboard Start states
    status: completed
  - id: be-start-discard
    content: Rewrite POST /start to discard non-expired incomplete attempts; keep expiry finalize; delete heartbeat/disconnect/pause/resume/event routes
    status: completed
  - id: lifecycle-sweeper
    content: Simplify attempt-lifecycle; sweeper deadline-only; delete timer-mode + HEARTBEAT/TIMER_FUNCTION env
    status: completed
  - id: schema-migration
    content: "New migration: drop maxRestarts, SubjectAttemptRestart, pause/heartbeat/tabSwitch columns"
    status: completed
  - id: admin-reports-docs
    content: Remove maxRestarts/restart UI and APIs; update README/env docs
    status: completed
isProject: false
---

# Simplify Assessment Session Management

## Decisions (locked)

- **No** `TIMER_FUNCTION` modes; **no** `maxRestarts` / restart quotas — incomplete exits never block a later start.
- **Keep** deadline auto-submit exactly as today (client timer → `/current`, plus deadline branch of the sweeper).
- **Only new exit rule:** if the student leaves and returns **before** `deadlineAt`, delete the incomplete attempt + answers and create a fresh one.

```mermaid
flowchart TD
  Start[POST /start] --> HasIncomplete{Incomplete in_progress?}
  HasIncomplete -->|No| Create[Create fresh attempt]
  HasIncomplete -->|Yes expired| AutoSub[finalizeAttempt auto]
  HasIncomplete -->|Yes not expired| Discard[Delete attempt + responses]
  Discard --> Create
  Taking[Student on quiz page] -->|timer hits 0| AutoSub
  Sweeper[Deadline sweeper] -->|deadlineAt lte now| AutoSub
```

## 1. Disable text selection (quiz page only)

In [`web/src/pages/assessment.tsx`](web/src/pages/assessment.tsx):

- Add `select-none` (Tailwind → `user-select: none`) on the root assessment container.
- Keep existing `onCopy` / document `paste` blockers.
- For subjective textareas/inputs: keep them focusable and editable; add `select-text` on those controls only so caret/edit still work while question stem/options stay unselectable.
- Do **not** disable pointer events on options/radios/checkboxes/buttons; selection CSS does not block clicks or scrolling.
- Touch long-press: `user-select: none` + `-webkit-user-select: none` (via Tailwind) is sufficient; avoid `touch-action` changes that would break scrolling.

## 2. Frontend: strip session / tab tracking

[`web/src/pages/assessment.tsx`](web/src/pages/assessment.tsx):

- Remove heartbeat `useEffect`, `beaconDisconnect`, `pagehide` / `beforeunload` / `offline` listeners, tab-switch `visibilitychange` + badge / `tabSwitchTone` / `tabSwitchCount` state.
- Keep: display countdown, timer tone/bounce (`timerTone` + framer-motion), expiry → `GET /current` → subject-complete, answer mutation, copy/paste block.
- **Refresh = exit:** on mount, if `performance.getEntriesByType('navigation')[0]` reports `type === 'reload'`, call a small abandon endpoint (or reuse simplified discard) then navigate to `/student` so F5 does not resume progress. Do **not** abandon on React effect teardown (Strict Mode safe).

[`web/src/pages/student-dashboard.tsx`](web/src/pages/student-dashboard.tsx):

- Drop `paused` / `exhausted` / restart-count UI and “Resume” labeling.
- Incomplete leftover rows are treated as **Start** (server discards on `/start`). States: `locked` | `available` | `in_progress` (optional warn chip) | `completed` only.
- `startOrResume` stays as `POST /start` then navigate to assessment.

Admin UI cleanup:

- [`web/src/pages/admin/assessments.tsx`](web/src/pages/admin/assessments.tsx): remove maxRestarts form fields and `timerFunction` badges/hints.
- [`web/src/pages/admin/reports.tsx`](web/src/pages/admin/reports.tsx): remove restart counters / reset-restarts UI.
- [`web/src/lib/labels.ts`](web/src/lib/labels.ts): remove `timerFunctionLabel`; simplify `progressStatusTone` (drop `paused` / `exhausted` special cases if unused).

## 3. Backend: new incomplete-exit behavior

[`api/src/modules/attempts/routes.ts`](api/src/modules/attempts/routes.ts) — **`POST /start`**:

```text
if existing attempt for (student, assessment, subject):
  if status in submitted | auto_submitted → reject / return completed (unchanged sequential rules)
  if in_progress and deadline expired → finalizeAttempt(id, true) → subject complete
  if in_progress and not expired → delete attempt (cascades AttemptResponse) → create new attempt
else → create new attempt
```

No heartbeat freshness checks, no pause resume, no restart quota.

**`GET /:id/current` / `POST /:id/answer` / `POST /:id/submit`:** keep expiry → `finalizeAttempt(..., true)`; remove pause auto-resume branches and heartbeat fields from responses.

**Delete endpoints:** `POST /:id/heartbeat`, `/disconnect`, `/pause`, `/resume`, `/event`.

**Keep** `finalizeAttempt` in [`api/src/lib/attempt-lifecycle.ts`](api/src/lib/attempt-lifecycle.ts); remove `pauseAttemptRecord`, `resumeAttemptRecord`, `applyDisconnectStrategy`, and restart-counting from `abandonAttemptRecord` (replace with a plain `discardIncompleteAttempt` delete helper used by `/start` and reload discard).

[`api/src/lib/attempt-sweeper.ts`](api/src/lib/attempt-sweeper.ts):

- **Keep** deadline expiry → `finalizeAttempt(..., true)`.
- **Remove** stale-heartbeat / `applyDisconnectStrategy` branch entirely.
- Sweeper still started from [`api/src/index.ts`](api/src/index.ts).

Delete [`api/src/lib/timer-mode.ts`](api/src/lib/timer-mode.ts). Remove `TIMER_FUNCTION`, `HEARTBEAT_INTERVAL_MS`, `HEARTBEAT_TIMEOUT_MS` from [`api/src/config/env.ts`](api/src/config/env.ts), [`api/.env.example`](api/.env.example), and local [`api/.env`](api/.env).

## 4. Schema migration (append-only)

Update [`api/prisma/schema.prisma`](api/prisma/schema.prisma), then **new** migration (do not edit old ones):

- Drop `Assessment.maxRestarts`.
- Drop model/table `SubjectAttemptRestart`.
- Drop from `SubjectAttempt`: `pausedAt`, `remainingMs`, `lastHeartbeat`, `tabSwitchCount`.
- Data cleanup in migration SQL before drops: delete any `paused` / orphan incomplete rows that relied on pause fields, or set `paused` → treat as `in_progress` then let app logic handle; prefer deleting non-terminal incomplete `paused` attempts so no stuck pause state remains.
- Leave `AttemptStatus` enum values `paused` / `voided` in place for now (Postgres enum value removal is painful); stop writing them. Optionally document as legacy.

Reports ([`api/src/modules/reports/routes.ts`](api/src/modules/reports/routes.ts), [`service.ts`](api/src/modules/reports/service.ts)):

- Remove restart list/enrichment, `resetStudentSubjectRestarts`, and `/reset-restarts` route.
- School wipe: drop `subjectAttemptRestart.deleteMany`.
- `activeSessions` can remain as count of `in_progress` only (drop `paused`).

Assessments API: remove `maxRestarts` from create/update zod + persistence; stop returning `timerFunction`.

## 5. Docs

Trim timer/heartbeat sections in [`README.md`](README.md) and note in [`docs/PRODUCTION-HOSTING.md`](docs/PRODUCTION-HOSTING.md) that heartbeat/`TIMER_FUNCTION` env vars are gone. Do not rewrite the long historical timer strategy docs unless you want them archived later — a one-line “superseded” note is enough if touched.

## 6. What must keep working

- Per-subject timer + warning bounce colors/animation
- Auto-submit on deadline (client + sweeper)
- Answer save on “Submit & next”, scoring, finalize, subject-complete flow
- Sequential subject locking, window `startsAt`/`endsAt`, shuffle
- Completed `submitted` / `auto_submitted` attempts unchanged (no retake)

## Key files

| Area | Files |
|------|--------|
| Quiz UI | [`web/src/pages/assessment.tsx`](web/src/pages/assessment.tsx) |
| Dashboard | [`web/src/pages/student-dashboard.tsx`](web/src/pages/student-dashboard.tsx) |
| Attempts API | [`api/src/modules/attempts/routes.ts`](api/src/modules/attempts/routes.ts) |
| Lifecycle / sweeper | [`api/src/lib/attempt-lifecycle.ts`](api/src/lib/attempt-lifecycle.ts), [`attempt-sweeper.ts`](api/src/lib/attempt-sweeper.ts) |
| Schema | [`api/prisma/schema.prisma`](api/prisma/schema.prisma) + new migration |
| Admin / reports | assessments + reports pages/routes/service |
| Config | `env.ts`, `.env.example`, `.env` |
