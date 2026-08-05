# Deployment

Canonical production procedure for same-VPS + nginx hosting. Absorbed from [`docs/_archive/PRODUCTION-HOSTING.md`](../_archive/PRODUCTION-HOSTING.md) and [`docs/_archive/PRODUCTION-NOTES.md`](../_archive/PRODUCTION-NOTES.md). Samples: `deploy/nginx/*.example`, `deploy/levelup-api.service.example`.

Related: [BUILD_PROCESS.md](./BUILD_PROCESS.md) · [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md) · [CI_CD.md](./CI_CD.md) · [LOCAL_SETUP.md](./LOCAL_SETUP.md)

---

## 1. Target architecture

| Public URL | Role |
|------------|------|
| `https://levelup.mydomain.com` | Frontend static (`web/dist`) |
| `https://api.levelup.mydomain.com` | nginx → `127.0.0.1:3000` (Node API) |

```text
Browser
  → nginx (TLS)
       → levelup…     = files in web/dist
       → api.levelup… = proxy_pass http://127.0.0.1:3000
            → Node (systemd) → Postgres → uploads/
```

Replace `mydomain.com` with the real domain.

**Not used in current production guide:** Docker images for API/web. Compose runs **Postgres only** (`docker-compose.yml`). Future Compose app services noted as comments only.

---

## 2. Prerequisites

| Item | Notes |
|------|--------|
| VPS | Same machine as other nginx apps (add **new** sites only) |
| DNS | A/AAAA for `levelup` and `api.levelup` → VPS IP |
| nginx + certbot | Already used for other sites |
| Node.js | **24 LTS** on VPS (`node -v`) |
| Docker | Optional — for Postgres via root `docker-compose.yml` |
| Firewall | 80/443 open; do **not** expose Postgres `5432` or API `3000` publicly |

Local development remains [LOCAL_SETUP.md](./LOCAL_SETUP.md) / root `HOW-TO-RUN.md`.

---

## 3. Place the app on the VPS

Example layout:

```text
/var/www/levelup/
  api/
  web/
  docker-compose.yml
  deploy/
```

```bash
sudo mkdir -p /var/www/levelup
# sync/clone into /var/www/levelup
sudo chown -R "$USER":www-data /var/www/levelup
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
cd /var/www/levelup/api
cp .env.example .env
# edit .env
```

Minimum production `.env` (from hosting guide):

```env
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
DATABASE_URL=postgresql://levelup:YOUR_PASSWORD@127.0.0.1:5432/levelup?schema=public
JWT_SECRET=use-a-long-random-secret-at-least-16-chars
CORS_ORIGIN=https://levelup.mydomain.com
UPLOAD_DIR=/var/www/levelup/api/uploads
```

Optional: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (see `api/.env.example`).

```bash
npm ci
npx prisma migrate deploy
npm run build
mkdir -p uploads
sudo chown -R www-data:www-data uploads
```

Optional seed (demos only):

```bash
npm run prisma:seed
```

| Role | Login (seed) |
|------|----------------|
| Admin | `admin@levelup.local` / `Admin@123` |
| Students | `REG5001`, `REG5002`, `REG5003` |

Smoke before systemd:

```bash
HOST=127.0.0.1 NODE_ENV=production node dist/index.js
# other terminal:
curl -sS http://127.0.0.1:3000/health
```

---

## 6. systemd (API)

Sample unit: [`deploy/levelup-api.service.example`](../../deploy/levelup-api.service.example)

```bash
sudo cp /var/www/levelup/deploy/levelup-api.service.example /etc/systemd/system/levelup-api.service
sudo nano /etc/systemd/system/levelup-api.service
```

Adjust `User`, `WorkingDirectory`, `EnvironmentFile`, `ExecStart` (Node path via `which node` if not `/usr/bin/node`).

Unit notes from sample:

- `Type=simple`, `Restart=always`, `RestartSec=5`
- `Environment=NODE_ENV=production` + `EnvironmentFile=…/api/.env`
- `ExecStart=/usr/bin/node dist/index.js`
- Comment: **single process** — in-process attempt sweeper is not multi-instance safe
- Hardening: `NoNewPrivileges=true`, `PrivateTmp=true`

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now levelup-api
sudo systemctl status levelup-api
curl -sS http://127.0.0.1:3000/health
```

Logs: `journalctl -u levelup-api -f`

---

## 7. Build the frontend

```bash
cd /var/www/levelup/web
npm ci
VITE_API_URL=https://api.levelup.mydomain.com npm run build
sudo chown -R www-data:www-data dist
```

`VITE_API_URL` is baked at build time — rebuild after API URL changes.

---

## 8. nginx sites (new only)

Samples:

- [`deploy/nginx/levelup.conf.example`](../../deploy/nginx/levelup.conf.example) — SPA (`try_files` → `index.html`; optional `/assets/` cache 7d)
- [`deploy/nginx/api.levelup.conf.example`](../../deploy/nginx/api.levelup.conf.example) — API proxy; `client_max_body_size 20m`; export location timeouts **600s**; default `proxy_read_timeout` **120s**

```bash
sudo cp /var/www/levelup/deploy/nginx/levelup.conf.example /etc/nginx/sites-available/levelup
sudo cp /var/www/levelup/deploy/nginx/api.levelup.conf.example /etc/nginx/sites-available/api.levelup
# edit server_name + root
sudo ln -sf /etc/nginx/sites-available/levelup /etc/nginx/sites-enabled/levelup
sudo ln -sf /etc/nginx/sites-available/api.levelup /etc/nginx/sites-enabled/api.levelup
sudo nginx -t && sudo systemctl reload nginx
```

**Do not** edit other apps’ server blocks. Never reload if `nginx -t` fails.

TLS:

```bash
sudo certbot --nginx -d levelup.mydomain.com -d api.levelup.mydomain.com
```

---

## 9. Verify

1. Other sites on this VPS still work.
2. `https://levelup.mydomain.com` — SPA loads.
3. `https://api.levelup.mydomain.com/health` — OK JSON.
4. Admin login; refresh — session remains (refresh cookie on API host).
5. Student login (e.g. `REG5001` after seed).
6. Upload an image; still available after `sudo systemctl restart levelup-api`.

---

## 10. Redeploy

```bash
cd /var/www/levelup
# pull / sync new code

cd api
npm ci
npx prisma migrate deploy
npm run build
sudo systemctl restart levelup-api

cd ../web
npm ci
VITE_API_URL=https://api.levelup.mydomain.com npm run build
# nginx serves web/dist; reload only if nginx config changed
```

---

## 11. Backup

| Data | Location |
|------|----------|
| Database | Postgres volume / `pg_dump` |
| Uploads | `UPLOAD_DIR` (e.g. `/var/www/levelup/api/uploads`) |

```bash
docker compose exec -T db pg_dump -U levelup levelup > levelup-backup.sql
```

---

## 12. Tear down LevelUp only

```bash
sudo systemctl disable --now levelup-api
sudo rm -f /etc/nginx/sites-enabled/levelup /etc/nginx/sites-enabled/api.levelup
sudo nginx -t && sudo systemctl reload nginx
# optional: remove sites-available and /var/www/levelup
```

Other apps remain untouched.

---

## 13. Troubleshooting

| Symptom | Check |
|---------|--------|
| 502 on API subdomain | `systemctl status levelup-api`; `curl http://127.0.0.1:3000/health` |
| CORS / login refresh fails | `CORS_ORIGIN` exact frontend origin; web rebuilt with correct `VITE_API_URL` |
| Cookies not secure | `NODE_ENV=production`; HTTPS; `X-Forwarded-Proto` in API site |
| SPA blank on deep links | `try_files … /index.html` on frontend site |
| Permission denied on uploads | `www-data` owns `UPLOAD_DIR` |
| Port 3000 conflict | Change `PORT` in `.env` and matching `proxy_pass` |
| Export 504 | Dedicated `/api/reports/export` location with 600s timeouts |

---

## 14. Operational notes (from PRODUCTION-NOTES)

- Single API process (attempt sweeper in-process).
- Uploads: `STORAGE_PROVIDER=local` under `api/uploads` or `UPLOAD_DIR`.
- Future S3: implement `S3StorageProvider` in `api/src/lib/storage.ts` — **stub throws today** if `s3` selected.
- Schema has `schoolId` on core models; UI/admin tenancy is single-school for MVP.
- `AuditLog` table exists; not exposed in admin UI yet.
- Automated CD from git: **Not implemented in current project.** See [CI_CD.md](./CI_CD.md).
