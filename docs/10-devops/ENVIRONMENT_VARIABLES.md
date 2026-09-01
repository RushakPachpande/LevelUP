# Environment Variables

Authoritative parsing: `api/src/config/env.ts` (Zod). Examples: `api/.env.example`, `web/.env.example`. Related: [../08-security/SECRETS_AND_ENV.md](../08-security/SECRETS_AND_ENV.md) · [LOCAL_SETUP.md](./LOCAL_SETUP.md)

---

## 1. API (`api/.env`)

| Variable | Required | Default (Zod) | Description |
|----------|----------|---------------|-------------|
| `DATABASE_URL` | Yes | — | PostgreSQL URL for Prisma |
| `JWT_SECRET` | Yes | — | Min 16 chars; JWT signing key |
| `JWT_EXPIRES_IN` | No | `15m` | Passed to `jwt.sign` `expiresIn` |
| `PORT` | No | `3000` | Listen port |
| `HOST` | No | `0.0.0.0` | Bind address; prod behind nginx: `127.0.0.1` |
| `UPLOAD_DIR` | No | `./uploads` | Local storage root |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated allowlist |
| `OPENROUTER_API_KEY` | No | `''` | Empty disables OpenRouter path |
| `OPENROUTER_MODEL` | No | `openai/gpt-4o-mini` | Model id for grader |
| `STORAGE_PROVIDER` | No | `local` | Enum `local` \| `s3` (`s3` stub throws) |

### Documented but not Zod-parsed

| Variable | Where used | Notes |
|----------|------------|-------|
| `NODE_ENV` | `auth-sessions.ts` cookieSecure; systemd example | `production` → `Secure` cookies |

### Example file contents (`api/.env.example`)

```
DATABASE_URL=postgresql://levelup:levelup@localhost:5432/levelup?schema=public
JWT_SECRET=dev-jwt-secret-change-in-production-min-32-chars
JWT_EXPIRES_IN=8h
PORT=3000
HOST=0.0.0.0
UPLOAD_DIR=./uploads
CORS_ORIGIN=http://localhost:5173
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openai/gpt-4o-mini
STORAGE_PROVIDER=local
```

Note: example sets `JWT_EXPIRES_IN=8h` while Zod default is `15m` if unset.

---

## 2. Web (`web/.env`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_API_URL` | No | `''` (empty) | Absolute API origin. Empty → same-origin + Vite proxy in dev (`web/src/lib/api.ts`, `web/.env.example`) |

---

## 3. Docker Compose DB

| Variable | Value in `docker-compose.yml` |
|----------|-------------------------------|
| `POSTGRES_USER` | `levelup` |
| `POSTGRES_PASSWORD` | `levelup` |
| `POSTGRES_DB` | `levelup` |

Port publish: `5432:5432`.

---

## 4. systemd example

`deploy/levelup-api.service.example`:

- `Environment=NODE_ENV=production`
- `EnvironmentFile=/var/www/html/LevelUP/api/.env`

---

## 5. Loading mechanism

API: `import 'dotenv/config'` at top of `config/env.ts` then `envSchema.parse(process.env)`. Missing required vars throw at process start.

Web: Vite `import.meta.env.VITE_*` only.

---

## 6. Absent variables

Cloud credentials for S3, email SMTP, OAuth client IDs, Redis URL, Sentry DSN: **Not implemented in current project** (no Zod fields / no readers in `api/src` besides OpenRouter + storage stub).
