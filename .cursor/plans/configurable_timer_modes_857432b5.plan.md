---
name: Configurable Timer Modes
overview: Make assessment disconnect behaviour driven by TIMER_FUNCTION (pause-timer / start-over default / none), add per-subject restart limits with admin reset, and document the modes in README.
todos:
  - id: timer-env
    content: Add TIMER_FUNCTION to env + timer-mode helper (default start-over)
    status: completed
  - id: timer-schema
    content: "Migration: Assessment.maxRestarts + SubjectAttemptRestart"
    status: completed
  - id: timer-attempts-api
    content: Branch pause/start/current by mode; abandon + quota + admin reset
    status: completed
  - id: timer-admin-ui
    content: Assessment form maxRestarts; reports restart columns + reset action
    status: completed
  - id: timer-student-ui
    content: Dashboard exhausted state; disconnect beacon stays server-driven
    status: completed
  - id: timer-readme
    content: README section for TIMER_FUNCTION modes and examples
    status: completed
isProject: false
---

# Configurable Assessment Timer Behaviour

## Locked decisions

- **Env modes:** `TIMER_FUNCTION` = `pause-timer` | `start-over` | `none`; default **`start-over`** when unset.
- **Restart scope:** Per subject (1A). Counter is per `(student, assessment, subject)`.
- **Void timing:** Hybrid — **immediate void on exit** via keepalive `POST` when possible; **idempotent fallback on `/start`** if the beacon never landed (crash/offline). Never double-count: only increment when transitioning an `in_progress` attempt to voided/deleted.
- **Admin reset:** Admins can reset a student’s per-subject restart counter from Reports (student detail).

```mermaid
flowchart TD
  Exit[Student exits attempt] --> Mode{TIMER_FUNCTION}
  Mode -->|pause-timer| Pause[POST pause store remainingMs]
  Mode -->|start-over| Void[POST abandon void attempt increment restartCount]
  Mode -->|none| Noop[No pause wall clock continues]
  Return[Student starts again] --> StartMode{mode}
  StartMode -->|pause-timer| Resume[Resume remainingMs reshuffle unanswered]
  StartMode -->|start-over| CheckQuota{restartCount vs maxRestarts}
  CheckQuota -->|allowed| Fresh[Delete void create fresh shuffle full timer]
  CheckQuota -->|exhausted| Block[403 RESTARTS_EXHAUSTED]
  StartMode -->|none| Cont[Continue or auto-submit if deadline passed]
```

---

## 1. Config

[`api/src/config/env.ts`](api/src/config/env.ts) + [`api/.env`](api/.env) / `.env.example`:

```ts
TIMER_FUNCTION: z.enum(['pause-timer', 'start-over', 'none']).default('start-over')
```

Central helper [`api/src/lib/timer-mode.ts`](api/src/lib/timer-mode.ts): `getTimerFunction()`, used by attempts routes and (read-only) exposed to admin/student clients if useful for UI copy.

---

## 2. Schema

**Assessment** ([`schema.prisma`](api/prisma/schema.prisma)):

- `maxRestarts Int?` — `null` = unlimited; `0` = no restarts after first interrupt (first start allowed); `N` = up to N voids/restarts per subject.
  - Only meaningful when `TIMER_FUNCTION=start-over`; still stored for when ops switch modes.

**SubjectAttemptRestart** (survives voided attempts; unique constraint on live attempt stays):

```prisma
model SubjectAttemptRestart {
  id           String @id
  schoolId     String
  assessmentId String
  studentId    String
  subjectId    String
  restartCount Int    @default(0)
  exhaustedAt  DateTime?
  updatedAt    DateTime
  @@unique([studentId, assessmentId, subjectId])
}
```

Migration + regenerate.

Unique `SubjectAttempt` row is **deleted** (cascade responses) on void so a fresh attempt can be created. History of voids is the counter + optional audit notification; submitted attempts are never voided.

---

## 3. Attempt API behaviour ([`api/src/modules/attempts/routes.ts`](api/src/modules/attempts/routes.ts))

Branch all disconnect / resume logic on `getTimerFunction()`:

| Mode | `POST /:id/pause` (exit beacon) | `GET /current` / resume | `POST /start` with existing `in_progress` |
|------|----------------------------------|-------------------------|------------------------------------------|
| `pause-timer` | Pause → `remainingMs` (current) | Resume + reshuffle unanswered | Resume |
| `start-over` | **Abandon/void** (see below) | If somehow still in progress, do not “resume progress” | Void leftover if any (idempotent count), then create fresh **if** under limit |
| `none` | No-op `{ ok: true, ignored: true }` | Wall-clock; auto-submit if `deadlineAt` passed | Continue same attempt (no reshuffle of remaining); auto-submit if expired |

**Void/abandon (start-over):**

1. Load attempt; if not `in_progress`, return ok.
2. Upsert `SubjectAttemptRestart`: `restartCount += 1`; set `exhaustedAt` if `maxRestarts != null && restartCount > maxRestarts` — wait: doc says after 5th interrupted attempt no further starts. So: first start free; each interrupt increments; block when `restartCount >= maxRestarts` for `maxRestarts=5` meaning 5 interrupts allowed then 6th start blocked? Doc: “After the 5th interrupted attempt, no further attempts”. So `restartCount` after void; block start when `restartCount >= maxRestarts` (for max=5, after 5 voids, start blocked). For `maxRestarts=0`, first void → count=1 ≥ 0 → blocked. For `null`, never block.
3. Delete attempt (responses cascade).
4. Return `{ voided: true, restartCount }`.

**Client exit:** keep calling pause URL; server interprets by mode (pause vs abandon vs noop). Optionally rename client helper to `beaconExit` but path can stay `/pause` for less churn, or add `/abandon` and have pause delegate — **use single `POST /:id/disconnect`** that switches internally; keep `/pause` as alias for back-compat.

**Quota on start (start-over):** before creating, if restart row `restartCount >= maxRestarts` (when max not null), `403 RESTARTS_EXHAUSTED`. Dashboard surfaces state.

**Admin reset:** `POST /api/reports/students/:studentId/subjects/:subjectId/reset-restarts` (or under assessments) — sets `restartCount=0`, clears `exhaustedAt`; require admin; scoped to school. Also allow reset from assessment context with `assessmentId` in body.

---

## 4. Admin assessment form

[`web/src/pages/admin/assessments.tsx`](web/src/pages/admin/assessments.tsx) (+ API create/patch validation):

- Fields when creating/editing: **Max restarts** — radio/select: Unlimited | Disabled (0) | Limited (number input).
- Persist `maxRestarts`.
- Hint text: “Applies only when server `TIMER_FUNCTION=start-over`.”

Expose current mode on `GET /api/settings` or assessments meta so UI can show a read-only badge “Server timer mode: start-over”.

---

## 5. Student UX

[`web/src/pages/assessment.tsx`](web/src/pages/assessment.tsx): keep exit beacon; behaviour is server-driven.

[`web/src/pages/student-dashboard.tsx`](web/src/pages/student-dashboard.tsx): for each subject include `restartCount`, `maxRestarts`, `restartsExhausted`; disable Start when exhausted; short message.

---

## 6. Reports

[`web/src/pages/admin/reports.tsx`](web/src/pages/admin/reports.tsx) + [`api/src/modules/reports/service.ts`](api/src/modules/reports/service.ts):

- Student detail / subject attempt rows: restart count, remaining (or Unlimited), exhausted flag, final status.
- **Reset restarts** button per subject row (confirm dialog) → admin reset endpoint.

---

## 7. README

Update root [`README.md`](README.md) with a dedicated section: purpose, values, default, comparison table, examples (from the doc), when to choose each mode. Point to `TIMER_FUNCTION` in `.env.example`.

---

## Implementation order

1. Env + `timer-mode` helper  
2. Migration `maxRestarts` + `SubjectAttemptRestart`  
3. Attempts: disconnect/start/current branching + abandon + quota  
4. Assessment CRUD + admin form  
5. Dashboard + reports + reset endpoint/UI  
6. README + smoke: each mode once

## Out of scope

- Changing tab-blur / anti-cheat rules  
- Per-mode DB config (env-only as specified)  
- Historical void attempt rows (counter only; live attempt deleted on void)
