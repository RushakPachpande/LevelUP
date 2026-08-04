# Production & Docker notes (post local MVP)

## Production hosting (same VPS + nginx)

Split subdomains behind existing nginx + systemd API:

- Frontend: `https://levelup.mydomain.com` (static `web/dist`)
- API: `https://api.levelup.mydomain.com` → `127.0.0.1:3000`

Full steps, env, and sample configs: [PRODUCTION-HOSTING.md](PRODUCTION-HOSTING.md).

Samples: [`deploy/nginx/`](../deploy/nginx/), [`deploy/levelup-api.service.example`](../deploy/levelup-api.service.example).

## Split hosting (summary)

- **API** → VPS (Node 24), env: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `UPLOAD_DIR`, `HOST=127.0.0.1`, `NODE_ENV=production`
- **Web** → static files; build with `VITE_API_URL=https://api.yourdomain.com`

## CORS

Set `CORS_ORIGIN` to the exact frontend origin(s), comma-separated.

## Storage

Today: `STORAGE_PROVIDER=local` writes under `api/uploads` (or `UPLOAD_DIR`).

Future cloud: implement `S3StorageProvider` in `api/src/lib/storage.ts` and set `STORAGE_PROVIDER=s3` with bucket credentials. No shared package — keep the interface in the API only.

## Multi-school

Schema already has `schoolId` on core models. UI/admin tenancy is single-school for MVP.

## Docker

Compose currently runs **Postgres only** ([`docker-compose.yml`](../docker-compose.yml)). Production API/web run on the host (systemd + nginx), not as Compose app services.

## Audit logs

`AuditLog` table exists for post-MVP UI; not exposed in admin yet.
