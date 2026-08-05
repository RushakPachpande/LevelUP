# Authentication

Source: [`api/src/modules/auth/routes.ts`](../../api/src/modules/auth/routes.ts), [`api/src/lib/jwt.ts`](../../api/src/lib/jwt.ts), [`api/src/lib/auth-sessions.ts`](../../api/src/lib/auth-sessions.ts), [`api/src/middleware/auth.ts`](../../api/src/middleware/auth.ts).

## Mechanisms in use

| Mechanism | Where |
|-----------|--------|
| Access JWT (Bearer) | `Authorization: Bearer <token>` on protected routes |
| Refresh token cookie | `levelup_rt` httpOnly, path `/`, sameSite `lax`, secure in production |
| Trusted device cookie (admin MFA) | `levelup_td` httpOnly, 24h, path `/` |
| TOTP (otplib) | Admin MFA when `user.totpEnabled` |
| bcrypt | Admin password verify/hash |
| Session version | Student/User `sessionVersion` for single-session kick |

**Not implemented in current project:** OAuth/OIDC, magic links, password reset email, API keys for third parties, student passwords (students login by registration ID only).

## JWT access token

[`api/src/lib/jwt.ts`](../../api/src/lib/jwt.ts):

```ts
type JwtPayload = {
  sub: string;           // user or student id
  role: 'student' | 'admin';
  schoolId: string | null;
  sid: string;           // AuthSession id
  sessionVersion?: number;
  typ: 'student' | 'admin';
};
```

- Sign: `jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN })` (default `15m`)
- Verify: `jwt.verify(token, JWT_SECRET)`

## Refresh / session store

[`api/src/lib/auth-sessions.ts`](../../api/src/lib/auth-sessions.ts):

| Constant | Value |
|----------|-------|
| `REFRESH_COOKIE` | `levelup_rt` |
| `TRUSTED_DEVICE_COOKIE` | `levelup_td` |
| Absolute refresh lifetime | 7 days (`REFRESH_ABS_MS`) |
| Idle refresh lifetime | 7 days (`REFRESH_IDLE_MS`) |
| Trusted device lifetime | 24 hours |

Opaque tokens: 32 random bytes, base64url. Stored as SHA-256 hash (`hashToken`).

### Create session (`createAuthSession`)

Creates `AuthSession` with:

- `familyId` = new UUID
- `refreshTokenHash`
- `expiresAt` = now + idle TTL
- `absoluteExpiresAt` = now + absolute TTL
- `label` from User-Agent (`deviceLabel`)
- optional `ipAddress`, `userAgent`
- either `userId` or `studentId`

Returns `{ session, rawRefresh }`. Route sets cookie via `setRefreshCookie`.

### Rotate (`rotateRefreshToken`)

1. Lookup by hash
2. If `replacedById` set → reuse attack → `revokeFamily` → throw `REUSE`
3. If `revokedAt` → return `null`
4. If absolute or idle expired → revoke → `null`
5. Else create next session (same family, same absolute expiry), mark old with `replacedById` + `revokedAt`

### Cookie flags

- `httpOnly: true`
- `secure: process.env.NODE_ENV === 'production'`
- `sameSite: 'lax'`
- `path: '/'`

## RequireAuth gate ([`api/src/middleware/auth.ts`](../../api/src/middleware/auth.ts))

1. Require `Authorization` starting with `Bearer `
2. `verifyToken`
3. Require `payload.sid`
4. Load `authSession` by id; reject if missing or `absoluteExpiresAt <= now` (`SESSION_REVOKED`)
5. If `revokedAt` **and** no `replacedById` → rejected (`SESSION_REVOKED`). Rotated sessions (revoked + replaced) still allow access JWT until JWT TTL expires
6. **Student:** load student; must be active; `sessionVersion` must match if present on JWT; session.studentId must match (`SESSION_KICKED` / `SESSION_INVALID`)
7. **Admin:** same pattern on `User`
8. Attach `req.auth = payload`

## Student login — `POST /api/auth/student/login`

Body (Zod): `{ registrationId: string.min(1), force?: boolean default false }`

Flow:

1. Find active student by case-insensitive `registrationId`
2. `listActiveAssessmentsForStudent` — if none → 403 `NO_ASSESSMENT`
3. If active auth session and `!force`:
   - Incomplete attempt → 409 `ACTIVE_ASSESSMENT` + `requiresForce: true`
   - Else → 409 `ACTIVE_SESSION` + `requiresForce: true`
4. `revokeStudentSessions`
5. If `force` and incomplete attempts → `discardAllIncompleteAttemptsForStudent`
6. Increment `sessionVersion`, set `lastLoginAt` / `lastActivityAt`
7. Create session + JWT + refresh cookie
8. Return `{ token, user: { id, name, registrationId, grade, school, role: 'student' } }`

## Admin login — `POST /api/auth/admin/login`

Body: `{ email, password, totpCode?, rememberDevice? default false, force? default false }`

Flow:

1. Find user by lowercased email; must be active
2. bcrypt password check
3. If `totpEnabled`:
   - Valid trusted device cookie → update `lastUsedAt`, skip TOTP
   - Else require `totpCode`; invalid → 401; missing → 401 JSON `{ code: 'TOTP_REQUIRED' }`
4. Active session without `force` → 409 `ACTIVE_SESSION`
5. Ensure `schoolId` (or `getDefaultSchoolId`)
6. Revoke user sessions; increment `sessionVersion`; create session + JWT + refresh cookie
7. If `rememberDevice && totpVerified` → create trusted device + set cookie
8. Return admin user shape including `totpEnabled`, `avatarUrl`

## Refresh — `POST /api/auth/refresh`

- Cookie required; missing → 401 `REFRESH_MISSING`
- Reuse → clear cookie, 401 `REFRESH_REUSE`
- Expired/invalid → clear cookie, 401 `REFRESH_EXPIRED`
- Issues new access JWT + rotated refresh cookie
- Response mirrors login user object for admin or student

## Logout — `POST /api/auth/logout`

- `requireAuth`
- `revokeSessionById(sid)`
- Increment `sessionVersion`; set `lastLoginAt: null`
- Clear refresh cookie
- **Trusted device cookie intentionally kept** (comment in source) so MFA can be skipped within 24h
- `{ ok: true }`

## Me — `GET /api/auth/me`

Returns current student or admin profile from DB.

## Admin sessions / trusted devices

All require `requireAuth` + `requireAdmin`:

| Endpoint | Behavior |
|----------|----------|
| `GET /sessions` | Non-revoked, non-expired, non-replaced sessions; marks `current` by familyId |
| `DELETE /sessions/:id` | Revoke one; clear refresh if current |
| `DELETE /sessions` | Revoke all except current `sid` |
| `GET /trusted-devices` | Active devices; `current` if cookie matches |
| `DELETE /trusted-devices/:id` | Revoke one; clear cookie if current |
| `DELETE /trusted-devices` | Revoke all; clear cookie |

## Admin TOTP

| Endpoint | Notes |
|----------|-------|
| `POST /admin/totp/setup` | If already enabled, requires `password` + `code` (`TOTP_REPLACE_REQUIRED`). Stores `totpPendingSecret`, returns `secret`, `otpauth`, QR data URL |
| `POST /admin/totp/setup/cancel` | Clears pending secret |
| `POST /admin/totp/enable` | Body `{ code }`; moves pending → enabled; notification `security` |
| `POST /admin/totp/disable` | Body `{ code, password }`; clears secrets; revokes all trusted devices |

Issuer name in otpauth: `LevelUp`.

## Rate limits on auth

From [`api/src/app.ts`](../../api/src/app.ts):

- All `/api` including auth: **120 / minute**
- `/api/auth` additionally: **20 / minute**

Health and `/uploads` are not under these limiters.

## Session invalidation scenarios

| Event | Effect |
|-------|--------|
| New login (student/admin) | Prior sessions revoked; `sessionVersion++` → old JWTs fail with `SESSION_KICKED` once version mismatches |
| Logout | Current session revoked; version bumped |
| Refresh token reuse | Entire refresh family revoked |
| Admin password reset by another admin (`POST /api/users/:id/reset-password`) | Target `sessionVersion++` (forces re-auth on next requireAuth) |
| Force student login with in-progress assessment | Incomplete attempts discarded |

## Related

- [AUTHORIZATION.md](./AUTHORIZATION.md)
- [MIDDLEWARE.md](./MIDDLEWARE.md)
- [ENDPOINT_DOCUMENTATION.md](./ENDPOINT_DOCUMENTATION.md) auth section
