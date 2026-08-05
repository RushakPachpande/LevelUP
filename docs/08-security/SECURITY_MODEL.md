# Security Model

Security controls implemented in LevelUP source. Related: [PERMISSIONS.md](./PERMISSIONS.md) · [ROLES.md](./ROLES.md) · [SECRETS_AND_ENV.md](./SECRETS_AND_ENV.md) · [RATE_LIMITING.md](./RATE_LIMITING.md) · [../04-backend/AUTHENTICATION.md](../04-backend/AUTHENTICATION.md)

---

## 1. Threat surface (what is exposed)

| Surface | Binding | Auth |
|---------|---------|------|
| `GET /health` | public | none |
| `/uploads/*` static | public filesystem under `UPLOAD_DIR` | none (`app.ts`) |
| Sample downloads under students/questions | public (registered before `requireAuth`) | none |
| `/api/auth/student/login`, `/admin/login`, `/refresh` | public | credential / cookie |
| Remaining `/api/*` | requires Bearer JWT (+ session checks) | `requireAuth` etc. |

---

## 2. Transport & HTTP hardening

| Control | Implementation | Source |
|---------|----------------|--------|
| Security headers | `helmet` with `crossOriginResourcePolicy: cross-origin` | `app.ts` |
| CORS | allowlist `CORS_ORIGIN` (comma-separated), `credentials: true` | `app.ts` |
| Trust proxy | `1` hop (for `req.ip` behind nginx) | `app.ts` |
| JSON body limit | 2mb | `app.ts` |
| Cookie Secure flag | only when `NODE_ENV === 'production'` | `auth-sessions.ts` |
| Cookie HttpOnly | refresh + trusted device | `auth-sessions.ts` |
| Cookie SameSite | `lax` | `auth-sessions.ts` |

HTTPS termination: nginx examples in `deploy/`; not implemented inside Node itself.

---

## 3. Authentication model

### Access token

- JWT HS256-style via `jsonwebtoken` + `JWT_SECRET` (`lib/jwt.ts`).
- Sent as `Authorization: Bearer`.
- Claims: `sub`, `role`, `schoolId`, `sid`, `sessionVersion`, `typ`.

### Refresh token

- Opaque 32-byte base64url; stored as SHA-256 hash (`auth-sessions.ts`).
- Cookie name `levelup_rt`.
- Rotation with reuse detection (family revoke).
- Absolute lifetime 7 days; idle expiry 7 days (reset on rotate).

### Session binding

`requireAuth` loads `AuthSession` by JWT `sid` and rejects:

- missing/expired absolute session
- revoked without replacement (logout/kick)
- actor inactive
- `sessionVersion` mismatch (`SESSION_KICKED`)
- session actor id mismatch (`SESSION_INVALID`)

### Single active session

Login revokes prior sessions for that actor and increments `sessionVersion`. Concurrent login without `force` returns 409 `ACTIVE_SESSION` (students also `ACTIVE_ASSESSMENT` when incomplete attempt exists).

### Admin MFA

- Optional TOTP (`otplib`) when `User.totpEnabled`.
- Trusted device cookie `levelup_td` (24h) can skip TOTP after successful code + `rememberDevice`.
- Setup uses pending secret fields; disable requires password + code.

### Student login

No password. Active student + registration ID (case-insensitive) + at least one available assessment (`auth/routes.ts`).

---

## 4. Password storage

Admin passwords: `bcryptjs` hash in `User.passwordHash`. Hash cost `10` on create/change/reset (`users/routes.ts`, seed).

---

## 5. Authorization

Coarse RBAC only: JWT role `admin` or `student` (`requireRoles`). No per-permission matrix tables. See [PERMISSIONS.md](./PERMISSIONS.md).

School scoping: admin routes use `req.auth.schoolId` (often required non-null after login default school assignment). Students only access own attempts (`studentId: req.auth.sub`).

---

## 6. Upload security

| Control | Source |
|---------|--------|
| Size limits | `lib/upload-limits.ts` (avatar 5MB, question image 10MB, import 15MB) |
| Image type check | multer fileFilter messages → `INVALID_FILE_TYPE` (`errors.ts`) |
| Path sanitization | `storage.ts` `sanitizeSegment` / `resolveSafe` |
| Public URL | `/uploads/...` — no auth on static serve |

---

## 7. Sensitive operations

| Operation | Extra check |
|-----------|-------------|
| `POST /api/reports/prune` | Admin password + `confirm: true` (`reports/routes.ts`) — temporary testing wipe |
| TOTP replace/disable | password and/or current code |
| Admin deactivate | cannot deactivate self |

---

## 8. Data not logged / absent controls

| Control | Status |
|---------|--------|
| AuditLog writers | Not implemented in current project |
| CSRF tokens | Not implemented in current project (relies on SameSite lax + Bearer) |
| Content Security Policy customization beyond helmet defaults | Not customized in `app.ts` beyond CORP |
| Field-level encryption | Not implemented in current project |
| WAF | Not implemented in current project |

---

## 9. Frontend storage

Access token + user snapshot in `sessionStorage` key `levelup.auth` (`web/src/lib/auth.tsx`). Legacy `localStorage` key cleared on logout. Refresh remains HttpOnly cookie — not readable by JS.
