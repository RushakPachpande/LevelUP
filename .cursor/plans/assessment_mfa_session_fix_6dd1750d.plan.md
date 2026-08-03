---
name: Assessment MFA Session Fix
overview: Fix critical cross-student React Query leakage, improve MFA login into a two-step flow, add disconnect-pause/resume with remaining-question reshuffle, persist tab-switch counts, polish timer/tab-switch UI, harden auto-submit, and center the assessment attempt layout.
todos:
  - id: p0-query-isolation
    content: Clear React Query on logout/login; scope student query keys by userId
    status: completed
  - id: mfa-two-step
    content: Admin login two-step TOTP UI with locked email/password
    status: completed
  - id: pause-resume-api
    content: Migration + pause/resume/remainingMs/tabSwitchCount + reshuffle unanswered
    status: completed
  - id: assessment-client-ui
    content: Beacon pause, timer urgency, tab-switch box, auto-submit flag, centered layout
    status: completed
isProject: false
---

# MFA Login, Assessment Resume, Timer/UI, Student Leak Fix

## Defaults locked

- **Leak (P0):** Clear React Query on logout and before new login; scope student query keys by `user.id`.
- **MFA:** Two-step admin login — credentials first; if `TOTP_REQUIRED`, show TOTP step with email/password disabled (not a red error).
- **Disconnect pause:** Timer **pauses only** on true disconnect / page close (`offline`, `pagehide`/`beforeunload` beacon). Tab blur / visibility for anti-cheat does **not** pause the timer.
- **Resume:** Keep answered questions locked; reshuffle **remaining** unanswered IDs in `questionOrder`; restore `remainingMs` into a new `deadlineAt`.
- **Auto-submit:** On `remainingMs <= 0`, submit with `autoSubmitted: true` (client + server); grade attempted only (existing finalize).
- **Tab switches:** Persist `tabSwitchCount` on `SubjectAttempt`; style badge by bands 1–5 / 6–10 / 10+.

```mermaid
flowchart TD
  Login[Admin email password] -->|ok no MFA| Session[Issue JWT]
  Login -->|TOTP_REQUIRED| TotpStep[TOTP input email password locked]
  TotpStep -->|valid| Session
  Disconnect[offline or pagehide] --> Pause[Store remainingMs pause attempt]
  Resume[GET current or start] --> Unpause[deadlineAt equals now plus remaining]
  Resume --> Reshuffle[Shuffle unanswered only]
  TimerZero[remainingMs 0] --> AutoSubmit[finalize autoSubmitted true]
```

## 1. P0 — Student data isolation

**Root cause:** Logout clears `levelup.auth` only; React Query cache keeps `['student-dashboard']` / `['notifications']` without user id ([`web/src/lib/auth.tsx`](web/src/lib/auth.tsx), [`App.tsx`](web/src/App.tsx)).

**Fix:**
- Export/access `QueryClient` and call `queryClient.clear()` in `logout` and immediately before `setSession` on student/admin login.
- Scope keys: `['student-dashboard', userId]`, `['notifications', userId]` (and any other student-scoped lists).
- On student dashboard mount, do not use placeholderData from previous user.

## 2. MFA two-step admin login

**API** ([`api/src/modules/auth/routes.ts`](api/src/modules/auth/routes.ts)): Keep `401` + `TOTP_REQUIRED` after password OK and MFA enrolled (no code). No change to verify order.

**UI** ([`web/src/pages/admin-login.tsx`](web/src/pages/admin-login.tsx)):
- Step `credentials` → `totp` when `totpRequired`.
- In TOTP step: email + password **readOnly/disabled**; dedicated TOTP field `required`, autofocus; neutral info banner (“Enter your authenticator code”) — not `text-destructive`.
- Submit sends email + password + totpCode; handle `ACTIVE_SESSION` after TOTP as today.

## 3. Disconnect pause + resume + reshuffle remaining

**Schema** ([`api/prisma/schema.prisma`](api/prisma/schema.prisma) `SubjectAttempt`):
- `pausedAt DateTime?`
- `remainingMs Int?` — ms left when paused (null while running)
- `tabSwitchCount Int @default(0)`

Migration + regenerate.

**API** ([`attempts/routes.ts`](api/src/modules/attempts/routes.ts)):
- `POST /:id/pause` (student, in_progress): if not paused, set `remainingMs = max(0, deadlineAt - now)`, `pausedAt = now`, clear active `deadlineAt` or keep last deadline but treat paused as authoritative via `remainingMs`.
- `POST /:id/resume` or on `GET /:id/current` / `POST /start` when resumed: if paused, set `deadlineAt = now + remainingMs`, clear `pausedAt`/`remainingMs`; reshuffle unanswered: `answeredIds` from responses → remaining = `questionOrder.filter(not answered)` → `shuffle(remaining)` → `questionOrder = answeredInOrder + shuffledRemaining`; clamp `currentIndex` to first unanswered.
- Deadline checks use: if paused, do not auto-submit; if running, `deadlineAt`.
- `POST /:id/event` for `tab_blur`: `tabSwitchCount += 1`, return count; still notify admins as today.
- Timer-zero path: `finalizeAttempt(id, true)` so `autoSubmitted` / `auto_submitted` status set. Add `POST /:id/submit` body `{ auto?: boolean }` or dedicated auto path; client timer expiry must send `auto: true`.

**Web** ([`assessment.tsx`](web/src/pages/assessment.tsx)):
- `navigator.sendBeacon` / `fetch(keepalive)` to `/pause` on `pagehide` and `offline`.
- On load / `online`: resume via current endpoint (server unpauses).
- Do **not** call pause on `visibilitychange`/blur (tab switch only increments count).
- Timer display from `deadlineAt` when not paused; if API returns `paused: true`, show paused state until resume completes.

## 4. Timer UI urgency

In assessment header timer chip:
- `> 5 min`: default styling
- `<= 5 min`: orange/amber + gentle pulse/bounce
- `<= 2 min`: bright red + stronger pulse
- Use CSS/`framer-motion` already in project; drive from `remainingMs`.

## 5. Auto-submit on zero

- Client: when `left <= 0`, call submit with `auto: true` once (guard against double submit).
- Server: already auto-submits on late `/current`/`answer`; ensure `autoSubmitted: true` and unanswered counted; reports already surface `autoSubmitted` — verify UI badge if missing.

## 6. Tab-switch UI + persistence

- Read `tabSwitchCount` from `GET .../current` (and after each event).
- Styled box (not plain text):
  - 1–5: amber/yellow soft
  - 6–10: orange-red
  - 11+: bright red
- Count never resets until attempt finalized.

## 7. Assessment attempt layout

Restyle [`assessment.tsx`](web/src/pages/assessment.tsx):
- Centered column `max-w-3xl` (or similar) in a full-height atmospheric shell matching student dashboard tokens.
- Sticky top bar: subject, progress `Q x/y`, timer, tab-switch chip.
- Question card fills width of column; reduce empty side margins; responsive padding.
- Keep paste/copy guards and answer UX.

## Implementation order

1. **P0** query clear + key scoping (unblocks correct testing of everything else)  
2. MFA two-step login UI  
3. Schema migration pause/remaining/tabSwitchCount + pause/resume/event/submit API  
4. Assessment client: beacon pause, resume, auto submit flag, timer/tab UI, layout  
5. Smoke: REG5001 attempt → logout → REG5002 dashboard empty of REG5001 data

## Out of scope

- Pausing timer on tab switch  
- Changing PRD docs beyond behavior (optional one-line note later)  
- Re-grading historical attempts
