# State Transitions — LevelUP

> States and transitions as implemented. Enum values that exist in Prisma but are unused by routes are called out.

---

## 1. AssessmentStatus

```mermaid
stateDiagram-v2
  [*] --> draft: create (Prisma default)
  draft --> published: POST /publish
  published --> published: POST /publish (idempotent)
  published --> closed: POST /close
  closed --> published: POST /publish (republish)
  closed --> closed: POST /close
```

| From | To | Trigger | Source |
|------|-----|---------|--------|
| (new) | draft | create | schema default; assessments create |
| draft/closed | published | publish | assessments routes |
| published | closed | close | assessments routes |

Student visibility: only `published` + in window (`assessment-access.ts`).

---

## 2. SubjectAttempt AttemptStatus

```mermaid
stateDiagram-v2
  [*] --> in_progress: POST /start
  in_progress --> in_progress: POST /answer (mid)
  in_progress --> submitted: last answer / POST submit auto=false
  in_progress --> auto_submitted: expiry paths / sweeper / submit auto=true
  in_progress --> [*]: discard delete
  paused --> submitted: finalize (if present)
  paused --> auto_submitted: expiry finalize
  paused --> [*]: discard delete
```

| From | To | Trigger |
|------|-----|---------|
| — | in_progress | start create |
| in_progress | submitted | `finalizeAttempt(false)` |
| in_progress | auto_submitted | `finalizeAttempt(true)` |
| in_progress/paused | (deleted) | `discardIncompleteAttempt` |
| submitted/auto_submitted | — | terminal; restart blocked |

**Unused in attempt routes:** `not_started`, `voided`.  
**`paused`:** handled in finalize/discard/access mapping; no API sets paused. Sweeper selects only `in_progress`.

---

## 3. StudentAssessmentStatus (`Student.status`)

```mermaid
stateDiagram-v2
  [*] --> not_started: create / prune reset
  not_started --> in_progress: start subject
  in_progress --> in_progress: further starts
  in_progress --> completed: all subjects submitted|auto_submitted
  completed --> not_started: reports prune (if reset)
```

| Transition | Trigger | Source |
|------------|---------|--------|
| → in_progress | attempt start | attempts routes |
| → completed | finalize when all subjects done | attempt-lifecycle |
| → not_started | prune | reports routes |

Note: Multi-assessment reality means a student may still have other assessments available while `status` is `completed` from a prior assessment — `status` is a single field updated on finalize, not per-assessment.

---

## 4. QuestionStatus

| Transition | Trigger |
|------------|---------|
| → active (default) | create |
| active ↔ inactive | PATCH status |

Only `active` selected into attempts.

---

## 5. Auth session states

```mermaid
stateDiagram-v2
  [*] --> active: createAuthSession
  active --> replaced: refresh rotation (replacedById set, revokedAt set)
  active --> revoked: logout / force login / revoke APIs / expiry
  replaced --> [*]: access JWT may work until TTL
  revoked --> [*]: refresh rejected; access rejected if no replacedById
```

Trusted device:

| State | Meaning |
|-------|---------|
| valid | hash match, not revoked, expiresAt > now |
| revoked | `revokedAt` set (disable TOTP, DELETE device, revoke all) |
| expired | expiresAt ≤ now |

---

## 6. TOTP user flags

| State | Fields |
|-------|--------|
| Disabled | totpEnabled=false, secrets null |
| Pending setup | totpPendingSecret set |
| Enabled | totpEnabled=true, totpSecret set, pending null |

Transitions: setup → enable; enable → disable (clears + revokes devices); replace via setup while enabled (password+code).

---

## 7. Client quiz session

| State | sessionStorage |
|-------|----------------|
| entering | set on start navigate |
| active | promoted on first mount |
| cleared | after complete/discard/expire leave |

Reload while `active` → discard workflow.

---

## 8. Notification read state

| State | Field |
|-------|-------|
| unread | `readAt` null |
| read | `readAt` set via POST read / read-all |

---

## 9. Subject UI composite states (derived)

Not DB enums — computed in `assessment-access.ts` / dashboard builders:

`locked` → `available` → `in_progress` → `completed`

Unlock: previous subject terminal statuses.

Assessment list rollup: `available` | `in_progress` | `completed`.

---

## 10. Admin login UI step

`credentials` → `totp` (on TOTP_REQUIRED) → authenticated.

---

## 11. Storage provider

| Config | Behavior |
|--------|----------|
| local | save/delete/getPublicUrl work |
| s3 | save/delete throw |

No runtime transition between working providers beyond env restart.
