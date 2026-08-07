# Deployment

Canonical production procedure for **hybrid hosting**: Ubuntu VM API (pm2 + nginx) and two Azure Static Web Apps for the SPAs. Samples: `deploy/nginx/*.example`, `deploy/ecosystem.config.cjs`, `deploy/levelup-api.service.example` (systemd alternative).

Related: [BUILD_PROCESS.md](./BUILD_PROCESS.md) · [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md) · [CI_CD.md](./CI_CD.md) · [LOCAL_SETUP.md](./LOCAL_SETUP.md)

---

## 1. Target architecture

| Public URL | Role |
|------------|------|
| `https://levelup.fureinc.com` | Azure Static Web App — student SPA (`levelup-client`) |
| `https://admin.levelup.fureinc.com` | Azure Static Web App — admin SPA (`levelup-admin`) |
| `https://api.levelup.fureinc.com` | VM nginx → `127.0.0.1:3000` (Node API via **pm2**, single instance) |

```text
Browser
  → Azure SWA (levelup.fureinc.com / admin.levelup.fureinc.com)
       → fetch VITE_API_URL (https://api.levelup.fureinc.com) with credentials
  → nginx TLS on VM (api.levelup.fureinc.com)
       → proxy_pass http://127.0.0.1:3000
            → pm2 (levelup-api) → Postgres → uploads/
```

Keep API and both SPAs under `fureinc.com` so refresh cookies (`SameSite=Lax`) work across subdomains.

**Compose** runs **Postgres only** (`docker-compose.yml`). Do not expose API port `3000` or Postgres `5432` publicly.

---

## 2. Prerequisites

| Item | Notes |
|------|--------|
| GitHub monorepo | One repo containing `api/`, `levelup-client/`, `levelup-admin/` |
| Ubuntu VM | Existing nginx OK (other apps e.g. port 4000 untouched) |
| DNS | `api.levelup.fureinc.com` → VM; SWA custom domains for `levelup` / `admin` |
| Azure | Two Static Web Apps; deploy tokens in GitHub secrets (see [CI_CD.md](./CI_CD.md)) |
| Node.js | **24 LTS** on VM (`node -v`; see root `.nvmrc`) |
| Docker | Optional — Postgres via root `docker-compose.yml` |
| Firewall | 80/443 open; do **not** expose `5432` or `3000` publicly |

Local development remains [LOCAL_SETUP.md](./LOCAL_SETUP.md) / root `HOW-TO-RUN.md`.

---

## 3. Place the API on the VPS

Example layout:

```text
/var/www/html/LevelUP/
  api/
  deploy/
  docker-compose.yml   # optional, if DB is on this host
```

Frontends are **not** required on the VM when using Azure SWA.

```bash
sudo mkdir -p /var/www/html/LevelUP
# clone or sync the monorepo (at least api/ and deploy/)
sudo chown -R "$USER":www-data /var/www/html/LevelUP
```

---

## 4. Postgres

From the directory containing `docker-compose.yml`:

```bash
docker compose up -d db
```

Prefer a strong alphanumeric password in compose / env for production.

Default URL shape:

```text
postgresql://levelup:YOUR_PASSWORD@127.0.0.1:5432/levelup?schema=public
```

Confirm Postgres is not bound on a public interface unintentionally.

---

## 5. Configure and build the API

```bash
cd /var/www/html/LevelUP/api
cp .env.example .env
# edit .env
```

Minimum production `.env`:

```env
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
DATABASE_URL=postgresql://levelup:YOUR_PASSWORD@127.0.0.1:5432/levelup?schema=public
JWT_SECRET=use-a-long-random-secret-at-least-16-chars
CORS_ORIGIN=https://levelup.fureinc.com,https://admin.levelup.fureinc.com
UPLOAD_DIR=/var/www/html/LevelUP/api/uploads
```

Optional: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (see `api/.env.example`).

Exact origins only — `https`, no trailing slashes. Trailing commas / blank segments are ignored by the API CORS parser.

```bash
npm ci
npx prisma migrate deploy
npm run build
mkdir -p uploads
```

Optional seed (demos only):

```bash
npm run prisma:seed
```

| Role | Login (seed) |
|------|----------------|
| Admin | `admin@levelup.local` / `Admin@123` |
| Students | `REG5001`, `REG5002`, `REG5003` |

Smoke before pm2:

```bash
HOST=127.0.0.1 NODE_ENV=production node dist/index.js
# other terminal:
curl -sS http://127.0.0.1:3000/health
```

---

## 6. pm2 (API) — preferred

Sample: [`deploy/ecosystem.config.cjs`](../../deploy/ecosystem.config.cjs)

```bash
cd /var/www/html/LevelUP
# ensure api/.env exists and dist/ is built
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup   # follow the printed systemd enable command
pm2 status
curl -sS http://127.0.0.1:3000/health
```

Rules:

- **`instances: 1` only** — in-process attempt sweeper is not multi-instance safe. Do not use `pm2 -i max`.
- `NODE_ENV=production` is set in the ecosystem file (Secure cookies).
- App loads secrets from `api/.env` via dotenv at runtime.

Logs: `pm2 logs levelup-api`

### systemd alternative

Sample unit: [`deploy/levelup-api.service.example`](../../deploy/levelup-api.service.example). Prefer pm2 for this deployment unless your ops standard requires systemd.

---

## 7. Azure Static Web Apps (frontends)

1. Create **two** Static Web Apps (student + admin), linked to the **same** GitHub monorepo (or deploy via the workflows already in `.github/workflows/`).
2. Add GitHub secrets (see [CI_CD.md](./CI_CD.md)):
   - `AZURE_STATIC_WEB_APPS_API_TOKEN_CLIENT`
   - `AZURE_STATIC_WEB_APPS_API_TOKEN_ADMIN`
3. Workflows build with Node **24** and `VITE_API_URL=https://api.levelup.fureinc.com`, then upload `dist` with `skip_app_build: true` (avoids Oryx Node mismatches).
4. Attach custom domains: `levelup.fureinc.com`, `admin.levelup.fureinc.com`.
5. SPA deep links use `public/staticwebapp.config.json` (copied into `dist` by Vite).

`VITE_API_URL` is baked at **build** time — change the workflow env and redeploy if the API origin changes.

---

## 8. nginx (API site only)

Sample: [`deploy/nginx/api.levelup.conf.example`](../../deploy/nginx/api.levelup.conf.example)

- `server_name api.levelup.fureinc.com`
- `client_max_body_size 20m`
- `/api/reports/export` timeouts **600s**; default proxy timeout **120s**
- Forward `X-Forwarded-Proto` / `X-Forwarded-For` / `Host`

```bash
sudo cp /var/www/html/LevelUP/deploy/nginx/api.levelup.conf.example /etc/nginx/sites-available/api.levelup
sudo ln -sf /etc/nginx/sites-available/api.levelup /etc/nginx/sites-enabled/api.levelup
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d api.levelup.fureinc.com
```

**Do not** edit other apps’ server blocks. Never reload if `nginx -t` fails.

SPA nginx blocks in [`deploy/nginx/levelup.conf.example`](../../deploy/nginx/levelup.conf.example) are **legacy / optional** (only if you host static builds on the VM instead of Azure).

---

## 9. Verify

1. Other sites on this VPS still work (e.g. app on port 4000).
2. `https://api.levelup.fureinc.com/health` — `{ ok: true, service: "levelup-api", ... }`.
3. `https://levelup.fureinc.com` and `https://admin.levelup.fureinc.com` load.
4. Student login; hard refresh — session remains (refresh cookie on API host).
5. Admin login; same refresh check.
6. Upload an image; still available after `pm2 restart levelup-api`.
7. Large report export does not 504 (nginx 600s location).
8. Deep link (e.g. refresh on an in-app route) does not 404 on either SWA.

---

## 10. Redeploy

**API (VM):**

```bash
cd /var/www/html/LevelUP
# pull / sync new code

cd api
npm ci
npx prisma migrate deploy
npm run build
pm2 restart levelup-api
```

**Frontends:** push to `main` (paths under `levelup-client/**` or `levelup-admin/**`); GitHub Actions deploy to the matching SWA. Or re-run the workflow manually.

---

## 11. Backup

| Data | Location |
|------|----------|
| Database | Postgres volume / `pg_dump` |
| Uploads | `UPLOAD_DIR` (e.g. `/var/www/html/LevelUP/api/uploads`) |

```bash
docker compose exec -T db pg_dump -U levelup levelup > levelup-backup.sql
```

---

## 12. Tear down LevelUp only

```bash
pm2 delete levelup-api
pm2 save
sudo rm -f /etc/nginx/sites-enabled/api.levelup
sudo nginx -t && sudo systemctl reload nginx
# optional: remove sites-available and /var/www/html/LevelUP
# delete or stop the two Azure Static Web Apps in the portal
```

Other apps on the VM remain untouched.

---

## 13. Troubleshooting

| Symptom | Check |
|---------|--------|
| 502 on API hostname | `pm2 status`; `curl http://127.0.0.1:3000/health` |
| CORS / login refresh fails | `CORS_ORIGIN` exact SWA origins; SPA rebuilt with `VITE_API_URL=https://api.levelup.fureinc.com` |
| Cookies not sent | API must be under `fureinc.com`; `NODE_ENV=production`; HTTPS; `X-Forwarded-Proto` |
| SPA blank on deep links | `staticwebapp.config.json` in deployed `dist` |
| Permission denied on uploads | process user can write `UPLOAD_DIR` |
| Port 3000 conflict | Change `PORT` in `.env` and matching `proxy_pass` |
| Export 504 | Dedicated `/api/reports/export` location with 600s timeouts |
| SWA build Node errors | Workflows use `setup-node` 24 + `skip_app_build` — do not rely on Oryx for app build |

---

## 14. Operational notes

- Single API process (attempt sweeper in-process).
- Uploads: `STORAGE_PROVIDER=local` under `api/uploads` or `UPLOAD_DIR`.
- Future S3: implement `S3StorageProvider` in `api/src/lib/storage.ts` — **stub throws today** if `s3` selected.
- Schema has `schoolId` on core models; UI/admin tenancy is single-school for MVP.
- Frontend CD: GitHub Actions → Azure SWA. API CD: manual (or your own SSH sync) on the VM. See [CI_CD.md](./CI_CD.md).
