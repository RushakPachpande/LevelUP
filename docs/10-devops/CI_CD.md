# CI / CD

## Status

**Continuous Integration and Continuous Deployment are not implemented in the current LevelUP project.**

### Evidence

| Check | Result |
|-------|--------|
| `.github/workflows/**` | **None** (no GitHub Actions workflows in repo) |
| Other CI configs (GitLab CI, Circle, Jenkinsfile, Azure Pipelines, Buildkite) | **Not found** at repository root for LevelUP runtime apps |
| `api` / `web` scripts that publish or deploy | **Absent** — no `deploy` npm script |
| Automated deploy to VPS | Manual steps only ([DEPLOYMENT.md](./DEPLOYMENT.md)) |

Root `package.json` exposes only `db:up` / `db:down`.

---

## What exists instead (manual pipeline)

Operators follow a **manual** sequence documented in hosting notes:

1. Sync/clone code to VPS  
2. `api`: `npm ci` → `npx prisma migrate deploy` → `npm run build` → `systemctl restart levelup-api`  
3. `web`: `npm ci` → `VITE_API_URL=… npm run build`  
4. Smoke: `/health`, SPA, login  

Sample infra-as-files (not CI):

- `deploy/nginx/levelup.conf.example`
- `deploy/nginx/api.levelup.conf.example`
- `deploy/levelup-api.service.example`

---

## Local quality gates (optional, not CI)

| Gate | Command | Wired to CI? |
|------|---------|--------------|
| API scoring unit tests | `cd api && npm test` | No |
| API compile | `cd api && npm run build` | No |
| Web compile + Vite build | `cd web && npm run build` | No |

See [../09-testing/TESTING_STRATEGY.md](../09-testing/TESTING_STRATEGY.md) and [BUILD_PROCESS.md](./BUILD_PROCESS.md).

---

## Recommended CI for LevelUP-2 (blueprint only)

The following is a **rebuild recommendation**. It is **not** present in the current repository.

### Suggested GitHub Actions jobs (example shape)

1. **api-test** — Node 24, `npm ci`, `npm test`  
2. **api-build** — `npm ci`, `npx prisma generate`, `npm run build`  
3. **web-build** — `npm ci`, `npm run build` (dummy `VITE_API_URL` OK for compile)  
4. **Optional later** — integration tests against Postgres service container  

### Suggested CD (example shape)

- SSH/rsync to VPS + remote migrate/build/restart **or**
- Artifact upload of `web/dist` + API release tarball  

Do **not** run multiple API instances without redesigning the attempt sweeper (single-process assumption).

### Secrets for a future CD

| Secret | Use |
|--------|-----|
| `DATABASE_URL` / deploy host credentials | Migrate + runtime |
| `JWT_SECRET` | Already required on server `.env` — do not bake into frontend |
| `VITE_API_URL` | Web build arg only |
| `OPENROUTER_API_KEY` | Server `.env` only |

Never commit production `.env`. See [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md) and [../08-security/SECRETS_AND_ENV.md](../08-security/SECRETS_AND_ENV.md).

---

## Branch / release process

**Not implemented in current project** as formal protected-branch CI. Development practice is local verification + manual VPS redeploy.

Immutable migrations rule still applies when humans (or future CI) apply schema changes: always add a **new** migration under `api/prisma/migrations/` — never edit applied SQL.
