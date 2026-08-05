---
name: Single Active Session
overview: Extend the existing student force-login / sessionVersion kick pattern to all users, detect real AuthSessions (not the 8h heuristic), add assessment-aware confirm dialogs, discard in-progress attempts on confirmed student takeover, and enforce single-session for admins via User.sessionVersion.
todos:
  - id: auth-helpers
    content: Add hasActiveAuthSession, revokeUserSessions, discardAllIncompleteAttemptsForStudent; fix refresh revoked-vs-reuse
    status: completed
  - id: student-login-api
    content: "Harden student login: AuthSession detection, ACTIVE_ASSESSMENT vs ACTIVE_SESSION, discard on force"
    status: completed
  - id: admin-login-api
    content: Add admin force + sessionVersion JWT/middleware/logout bump
    status: completed
  - id: frontend-dialogs
    content: Extend ConfirmDialog + student/admin login flows + auth.tsx force handling
    status: completed
isProject: false
---

# Single Active Session Management

## Current state

Student login already partially implements this in [`api/src/modules/auth/routes.ts`](api/src/modules/auth/routes.ts):

- `POST /api/auth/student/login` accepts `force`, returns `409 ACTIVE_SESSION` when it thinks another session exists, then on force revokes sessions and bumps `sessionVersion`.
- Detection is a **heuristic** (`sessionVersion > 0` + `lastLoginAt` within 8h), not real `AuthSession` rows.
- Force login does **not** discard in-progress `SubjectAttempt`s.
- UI is an inline banner + button relabel, not Continue/Cancel dialogs ([`web/src/pages/student-login.tsx`](web/src/pages/student-login.tsx)).

Admin login creates a new `AuthSession` with **no** conflict check, and admin JWTs omit `sessionVersion` so middleware cannot kick them ([`api/src/middleware/auth.ts`](api/src/middleware/auth.ts)).

Forced logout UX already exists for students via `SESSION_KICKED` + toast in [`web/src/lib/auth.tsx`](web/src/lib/auth.tsx).

```mermaid
sequenceDiagram
  participant UI as LoginUI
  participant API as AuthAPI
  participant DB as AuthSession
  participant Att as SubjectAttempt

  UI->>API: login credentials
  API->>DB: find non-revoked sessions
  alt no active session
    API-->>UI: token + user
  else active session
    API-->>UI: 409 ACTIVE_SESSION or ACTIVE_ASSESSMENT
    UI->>UI: ConfirmDialog
    alt Cancel
      UI-->>UI: stay on login
    else Continue
      UI->>API: login force=true
      API->>DB: revoke all sessions, bump sessionVersion
      opt student + in_progress
        API->>Att: discardIncompleteAttempt each
      end
      API-->>UI: new token + user
    end
  end
```

## Approach

Reuse and harden the existing `force` + `sessionVersion` pattern for both roles. No schema migration needed (`User.sessionVersion` and `Student.sessionVersion` already exist).

### 1. Server: shared active-session helpers

In [`api/src/lib/auth-sessions.ts`](api/src/lib/auth-sessions.ts):

- Add `hasActiveAuthSession({ studentId? | userId? })` — count rows where `revokedAt` is null and `absoluteExpiresAt > now` (and preferably `expiresAt > now`).
- Add `revokeUserSessions(userId)` mirroring `revokeStudentSessions`.

In [`api/src/lib/attempt-lifecycle.ts`](api/src/lib/attempt-lifecycle.ts):

- Add `discardAllIncompleteAttemptsForStudent(studentId)` that finds `status in (in_progress, paused)` and deletes each via existing `discardIncompleteAttempt` (cascade deletes answers). Do **not** touch submitted / auto_submitted attempts.

### 2. Server: student login

Update `POST /api/auth/student/login`:

1. After credential / assessment availability checks, query active `AuthSession` for the student (replace 8h heuristic).
2. If active and `!force`:
   - If any incomplete `SubjectAttempt` exists → `409` with `code: 'ACTIVE_ASSESSMENT'`, `requiresForce: true`, `assessmentInProgress: true`.
   - Else → `409` with `code: 'ACTIVE_SESSION'`, `requiresForce: true`, `assessmentInProgress: false`.
3. If `force` (or no active session):
   - `revokeStudentSessions`
   - Increment `sessionVersion`, set `lastLoginAt` / `lastActivityAt`
   - If forcing while incomplete attempts exist → `discardAllIncompleteAttemptsForStudent`
   - Create new session + JWT (unchanged)

Cancel path needs no API work — client simply does not call with `force: true`.

### 3. Server: admin login

Update `POST /api/auth/admin/login` in the same file:

1. Keep password + TOTP / trusted-device checks first (session conflict only after auth succeeds).
2. Add optional `force` to `adminLoginSchema`.
3. If `hasActiveAuthSession({ userId })` and `!force` → `409 ACTIVE_SESSION` / `requiresForce: true`.
4. On proceed: `revokeUserSessions`, increment `User.sessionVersion`, set `lastLoginAt`, create session, sign JWT **including `sessionVersion`**.

Also bump `sessionVersion` on admin logout (student already does) so lingering access JWTs die immediately.

### 4. Server: middleware + refresh kick UX

In [`api/src/middleware/auth.ts`](api/src/middleware/auth.ts): for admin branch, mirror student — if JWT has `sessionVersion` and it mismatches `user.sessionVersion`, throw `SESSION_KICKED`.

In [`api/src/lib/auth-sessions.ts`](api/src/lib/auth-sessions.ts) `rotateRefreshToken`: today any revoked refresh throws `REUSE` (wrong toast after a kick once the short JWT expires). Change to:

- `revokedAt && replacedById` → reuse attack → `REUSE` (unchanged)
- `revokedAt && !replacedById` → logout/kick → return `null` (refresh fails cleanly; client already shows session-ended messaging)

Update JWT comment in [`api/src/lib/jwt.ts`](api/src/lib/jwt.ts) so `sessionVersion` applies to both roles.

### 5. Frontend: auth client

In [`web/src/lib/auth.tsx`](web/src/lib/auth.tsx):

- `loginStudent`: return `{ requiresForce, assessmentInProgress }` from `ACTIVE_SESSION` / `ACTIVE_ASSESSMENT` (read `data` / code from `ApiError`).
- `loginAdmin`: accept `force`, handle `ACTIVE_SESSION` the same way; keep existing `TOTP_REQUIRED` handling. Order of UI steps: credentials → TOTP (if needed) → session conflict dialog → resubmit with `force: true`.

### 6. Frontend: confirmation dialogs

Reuse [`web/src/components/confirm-dialog.tsx`](web/src/components/confirm-dialog.tsx). Extend `description` to `React.ReactNode` so multi-paragraph assessment copy renders cleanly.

**Student** ([`web/src/pages/student-login.tsx`](web/src/pages/student-login.tsx)):

- Remove inline “kick other session” button mode.
- On `requiresForce`, open ConfirmDialog:
  - Assessment case: title **Active Assessment Detected**, destructive confirm, copy matching the requirement (discard attempt / answers / cannot undo).
  - Session-only case: title **Active Session Detected**, standard copy.
- Confirm → `loginStudent(regId, true)` then navigate. Cancel → close dialog, stay on login, do not force.

**Admin** ([`web/src/pages/admin-login.tsx`](web/src/pages/admin-login.tsx)):

- Same pattern after credentials (and TOTP if applicable).
- Copy: admin session detected; unsaved work in other session may be lost.
- Confirm → resubmit login with `force: true` (+ totp / rememberDevice as before).

Kicked-session toast already covers “signed in elsewhere”; ensure admin kicks surface `SESSION_KICKED` the same way (middleware change above).

## Out of scope / unchanged

- Assessment timer, sweeper, start/answer/submit flows (except discard on confirmed student force-login).
- Trusted devices / TOTP (still work; session check runs after MFA).
- Admin settings session list UI can remain (will typically show one row).
- No Prisma migration.

## Verification (after implementation)

- Student: login with no other session → normal.
- Student: other session, no attempt → dialog → Cancel leaves other session; Continue kicks + allows login.
- Student: other session with `in_progress` attempt → stronger dialog → Continue deletes attempt+answers and kicks; Cancel leaves attempt intact.
- Admin: parallel session → dialog → Continue kicks; old admin API calls get `SESSION_KICKED`.
- Old client after kick cannot answer / save (401); toast redirects conceptually via auth failure clearing local session.
