# Production & Docker notes (post local MVP)

## Split hosting

- **API** → VPS (Node 24), env: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `UPLOAD_DIR`
- **Web** → static host; build with `VITE_API_URL=https://api.yourdomain.com`

## CORS

Set `CORS_ORIGIN` to the exact frontend origin(s), comma-separated.

## Storage

Today: `STORAGE_PROVIDER=local` writes under `api/uploads`.

Future cloud: implement `S3StorageProvider` in `api/src/lib/storage.ts` and set `STORAGE_PROVIDER=s3` with bucket credentials. No shared package — keep the interface in the API only.

## Multi-school

Schema already has `schoolId` on core models. UI/admin tenancy is single-school for MVP.

## Docker (future)

Compose currently runs Postgres only. Next step: add `api` and `web` services with multi-stage Dockerfiles, without coupling installs (each app builds from its own folder).

## Audit logs

`AuditLog` table exists for post-MVP UI; not exposed in admin yet.
