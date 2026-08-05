# Secrets and Environment

Cross-links: [../10-devops/ENVIRONMENT_VARIABLES.md](../10-devops/ENVIRONMENT_VARIABLES.md) · [SECURITY_MODEL.md](./SECURITY_MODEL.md)

This file focuses on **secret handling** and sensitive values. Full variable tables live in the devops doc.

---

## 1. Secret inventory (API)

Validated in `api/src/config/env.ts` unless noted.

| Variable | Secret? | Notes |
|----------|---------|-------|
| `DATABASE_URL` | Yes | Postgres connection string |
| `JWT_SECRET` | Yes | Min length 16 (Zod); signs/verifies access JWT |
| `OPENROUTER_API_KEY` | Yes if used | Optional; empty string default |
| `JWT_EXPIRES_IN` | No | TTL string, default `15m` in schema (example `.env` uses `8h`) |
| `PORT`, `HOST`, `UPLOAD_DIR`, `CORS_ORIGIN`, `OPENROUTER_MODEL`, `STORAGE_PROVIDER` | Config | Not cryptographic secrets |

Not in Zod schema but used:

| Variable | Secret? | Usage |
|----------|---------|-------|
| `NODE_ENV` | No | `production` enables Secure cookies (`auth-sessions.ts`); documented in `.env.example` / systemd unit |

---

## 2. Web env

| Variable | Secret? | Source |
|----------|---------|--------|
| `VITE_API_URL` | No | `web/.env.example`; baked into client build — must not hold secrets |

Access tokens are **not** env vars; they are sessionStorage + cookies.

---

## 3. Files that hold secrets locally

| File | Purpose |
|------|---------|
| `api/.env` | Local API secrets (gitignored in normal practice; do not commit) |
| `api/.env.example` | Non-production placeholders |
| `web/.env` / `.env.example` | API URL only |
| Docker Compose | Default DB password `levelup` for local (`docker-compose.yml`) — **dev only** |

---

## 4. Secrets in database

| Field | Storage |
|-------|---------|
| `User.passwordHash` | bcrypt |
| `User.totpSecret` / `totpPendingSecret` | plaintext in DB columns (encrypted-at-rest: **Not implemented in current project**) |
| `AuthSession.refreshTokenHash` | SHA-256 of opaque token |
| `TrustedDevice.tokenHash` | SHA-256 |

---

## 5. Cookie secrets

Refresh and trusted-device tokens are random (`crypto.randomBytes(32)`), not derived from `JWT_SECRET`. Cookie signing (cookie-parser secret): **Not implemented in current project** (unsigned cookies; HttpOnly).

---

## 6. Production guidance present in repo

From `api/.env.example`, `HOW-TO-RUN.md`, `deploy/levelup-api.service.example`, `docs/PRODUCTION-HOSTING.md`:

- Change `JWT_SECRET` from the example string.
- Set `HOST=127.0.0.1` behind nginx.
- Set `CORS_ORIGIN` to the real web origin.
- Load env via systemd `EnvironmentFile`.

Secret managers (Vault, AWS SM): **Not implemented in current project.**

---

## 7. Example values (non-production)

From `api/.env.example` / Compose:

```
DATABASE_URL=postgresql://levelup:levelup@localhost:5432/levelup?schema=public
JWT_SECRET=dev-jwt-secret-change-in-production-min-32-chars
```

Do not reuse these in production.
