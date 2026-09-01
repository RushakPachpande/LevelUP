# CI / CD

## Status

| Pipeline | Status |
|----------|--------|
| Azure Static Web Apps (client + admin) | **Implemented** — GitHub Actions under `.github/workflows/` |
| API deploy to Ubuntu VM | **Manual** — pm2 + nginx ([DEPLOYMENT.md](./DEPLOYMENT.md)) |
| Full CI (api test/build on every PR) | **Not implemented** |

Root `package.json` exposes only `db:up` / `db:down`.

---

## Frontend CD (Azure Static Web Apps)

Workflows (monorepo, Node **24**, Oryx app build skipped):

| Workflow | App | Secret (GitHub Environment `production`) |
|----------|-----|--------|
| [`.github/workflows/azure-swa-client.yml`](../../.github/workflows/azure-swa-client.yml) | `levelup-client` | `AZURE_STATIC_WEB_APPS_API_TOKEN_CLIENT` |
| [`.github/workflows/azure-swa-admin.yml`](../../.github/workflows/azure-swa-admin.yml) | `levelup-admin` | `AZURE_STATIC_WEB_APPS_API_TOKEN_ADMIN` |

Each workflow:

1. Triggers on branch **`hosting`** (and PRs targeting it) with path filters for that app.
2. Jobs use `environment: production` so Environment secrets are available.
3. `actions/setup-node@v4` with `node-version: "24"`.
4. `npm ci` + `npm run build` with `VITE_API_URL=https://api.levelup.fureinc.com`.
5. Deploys `*/dist` via `Azure/static-web-apps-deploy@v1` with `skip_app_build: true`.

### One-time Azure / GitHub setup

1. Push this monorepo to GitHub (`hosting` branch).
2. Create two Static Web Apps (student + admin). Prefer “Other” / bring-your-own workflow if Azure would generate a conflicting file.
3. Add the two deployment tokens as secrets on the **`production`** Environment (names above).
4. Map custom domains: `levelup.fureinc.com`, `admin.levelup.fureinc.com`.
5. Confirm a green Actions run after push to `hosting`.

If Azure auto-creates a workflow on connect, replace or disable it so only the repo workflows above deploy (avoids double deploys / wrong `app_location`).

---

## API CD (manual on VM)

Operators:

1. Sync/clone code to `/var/www/html/LevelUP` (at least `api/` + `deploy/`).
2. `api`: `npm ci` → `npx prisma migrate deploy` → `npm run build` → `pm2 restart levelup-api`.
3. Smoke: `https://api.levelup.fureinc.com/health`, SPA login + refresh.

Infra samples (not CI):

- `deploy/ecosystem.config.cjs` — **preferred** (pm2, single instance)
- `deploy/nginx/api.levelup.conf.example`
- `deploy/levelup-api.service.example` — systemd alternative
- `deploy/nginx/levelup.conf.example` — legacy SPA-on-VPS only

Do **not** run multiple API instances without redesigning the attempt sweeper.

---

## Local quality gates (optional)

| Gate | Command | Wired to CI? |
|------|---------|--------------|
| API scoring unit tests | `cd api && npm test` | No |
| API compile | `cd api && npm run build` | No |
| Client compile + Vite build | `cd levelup-client && VITE_API_URL=https://api.levelup.fureinc.com npm run build` | Via client SWA workflow |
| Admin compile + Vite build | `cd levelup-admin && VITE_API_URL=https://api.levelup.fureinc.com npm run build` | Via admin SWA workflow |

See [../09-testing/TESTING_STRATEGY.md](../09-testing/TESTING_STRATEGY.md) and [BUILD_PROCESS.md](./BUILD_PROCESS.md).

---

## Secrets

| Secret / env | Where | Use |
|--------------|-------|-----|
| `AZURE_STATIC_WEB_APPS_API_TOKEN_CLIENT` | GitHub Actions secret | Client SWA deploy |
| `AZURE_STATIC_WEB_APPS_API_TOKEN_ADMIN` | GitHub Actions secret | Admin SWA deploy |
| `DATABASE_URL` / `JWT_SECRET` / `CORS_ORIGIN` / etc. | VM `api/.env` only | API runtime — never bake into frontend |
| `VITE_API_URL` | Workflow env (client/admin build) | Absolute API origin `https://api.levelup.fureinc.com` |
| `OPENROUTER_API_KEY` | VM `api/.env` only | AI grading |

Never commit production `.env`. See [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md) and [../08-security/SECRETS_AND_ENV.md](../08-security/SECRETS_AND_ENV.md).

---

## Branch / release process

Frontend: merge to `main` → path-filtered SWA workflows deploy.

API: deploy manually on the VM after pull/sync.

Immutable migrations rule still applies: always add a **new** migration under `api/prisma/migrations/` — never edit applied SQL.
