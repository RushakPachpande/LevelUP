# Production hosting (same VPS + nginx)

Deploy LevelUp on an existing VPS that already runs **nginx** for other apps. This guide adds two **new** sites only and does not replace your current reverse-proxy setup.

| Public URL | Role |
|------------|------|
| `https://levelup.mydomain.com` | Frontend (static `web/dist`) |
| `https://api.levelup.mydomain.com` | API (nginx → `127.0.0.1:3000`) |

Replace `mydomain.com` with your real domain everywhere.

```text
Browser
  → nginx (TLS)
       → levelup…     = files in web/dist
       → api.levelup… = proxy_pass http://127.0.0.1:3000
            → Node (systemd) → Postgres → uploads/
```

Local development is unchanged: [HOW-TO-RUN.md](../HOW-TO-RUN.md) (`docker compose up -d db` + `npm run dev`).

---

## Prerequisites

| Item | Notes |
|------|--------|
| VPS | Same machine as your other nginx apps |
| DNS | A/AAAA for `levelup` and `api.levelup` → VPS IP |
| nginx + certbot | Already used for other sites |
| Node.js | **24 LTS** on the VPS (`node -v`) |
| Docker | For Postgres via root [`docker-compose.yml`](../docker-compose.yml) |
| Firewall | Keep 80/443 as today; do **not** expose Postgres `5432` or API `3000` publicly |

---

## 1. Place the app on the VPS

Example layout:

```text
/var/www/html/LevelUP/
  api/
  web/
  docker-compose.yml   # optional, for Postgres
```

Copy or clone the repo (at least `api/`, `web/`, `deploy/`, and `docker-compose.yml` if you use Compose for the DB).

```bash
sudo mkdir -p /var/www/html/LevelUP
# sync/clone into /var/www/html/LevelUP
sudo chown -R "$USER":www-data /var/www/html/LevelUP
```

---

## 2. Postgres

From `/var/www/html/LevelUP` (or wherever `docker-compose.yml` lives):

```bash
# Prefer a strong alphanumeric password in compose / .env for Postgres
docker compose up -d db
```

Confirm it listens only as you intend (ideally localhost / Docker bridge, not `0.0.0.0:5432` on a public interface).

Default URL shape:

```text
postgresql://levelup:YOUR_PASSWORD@127.0.0.1:5432/levelup?schema=public
```

---

## 3. Configure and build the API

```bash
cd /var/www/html/LevelUP/api
cp .env.example .env
nano .env
```

Production `.env` (minimum):

```env
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
DATABASE_URL=postgresql://levelup:YOUR_PASSWORD@127.0.0.1:5432/levelup?schema=public
JWT_SECRET=use-a-long-random-secret-at-least-16-chars
CORS_ORIGIN=https://levelup.mydomain.com
UPLOAD_DIR=/var/www/html/LevelUP/api/uploads
```

Optional: `OPENROUTER_API_KEY` (see `.env.example`).

```bash
npm ci
npx prisma migrate deploy
npm run build
mkdir -p uploads
sudo chown -R www-data:www-data uploads
```

Seed once (optional, for demos):

```bash
npm run prisma:seed
```

| Role | Login |
|------|--------|
| Admin | `admin@levelup.local` / `Admin@123` |
| Students | `REG5001`, `REG5002`, `REG5003` |

Smoke-test before nginx:

```bash
HOST=127.0.0.1 NODE_ENV=production node dist/index.js
# other terminal:
curl -sS http://127.0.0.1:3000/health
# Ctrl+C when done — systemd will own the process next
```

---

## 4. systemd (API)

```bash
# Ensure ExecStart node path matches: which node
sudo cp /var/www/html/LevelUP/deploy/levelup-api.service.example /etc/systemd/system/levelup-api.service
sudo nano /etc/systemd/system/levelup-api.service
```

Adjust `User`, `WorkingDirectory`, `EnvironmentFile`, and `ExecStart` if your Node path is not `/usr/bin/node` (e.g. nvm → use the full path from `which node`).

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now levelup-api
sudo systemctl status levelup-api
curl -sS http://127.0.0.1:3000/health
```

Logs: `journalctl -u levelup-api -f`

---

## 5. Build the frontend

```bash
cd /var/www/html/LevelUP/web
npm ci
VITE_API_URL=https://api.levelup.mydomain.com npm run build
# output: /var/www/html/LevelUP/web/dist
sudo chown -R www-data:www-data dist
```

`VITE_API_URL` is baked in at **build** time. Rebuild after any API URL change.

---

## 6. nginx sites (new only)

Samples in the repo:

- [`deploy/nginx/levelup.conf.example`](../deploy/nginx/levelup.conf.example) — SPA
- [`deploy/nginx/api.levelup.conf.example`](../deploy/nginx/api.levelup.conf.example) — API proxy

```bash
sudo cp /var/www/html/LevelUP/deploy/nginx/levelup.conf.example /etc/nginx/sites-available/levelup
sudo cp /var/www/html/LevelUP/deploy/nginx/api.levelup.conf.example /etc/nginx/sites-available/api.levelup
sudo nano /etc/nginx/sites-available/levelup      # server_name + root
sudo nano /etc/nginx/sites-available/api.levelup  # server_name

sudo ln -sf /etc/nginx/sites-available/levelup /etc/nginx/sites-enabled/levelup
sudo ln -sf /etc/nginx/sites-available/api.levelup /etc/nginx/sites-enabled/api.levelup

sudo nginx -t && sudo systemctl reload nginx
```

**Do not** edit other apps’ server blocks. Never reload if `nginx -t` fails.

Large report Excel exports (`GET /api/reports/export`) need the dedicated nginx location with `proxy_read_timeout` / `proxy_send_timeout` of **600s** (see the API conf example). Default 120s elsewhere is fine.

TLS (same pattern as your other sites):

```bash
sudo certbot --nginx -d levelup.mydomain.com -d api.levelup.mydomain.com
```

Or issue each domain separately if you prefer.

---

## 7. Verify

1. Other sites on this VPS still work.
2. `https://levelup.mydomain.com` — SPA loads.
3. `https://api.levelup.mydomain.com/health` — `{"ok":true,...}`.
4. Admin login; refresh the page — session remains (refresh cookie on API host).
5. Student login with `REG5001`.
6. Upload an image; still available after `sudo systemctl restart levelup-api`.

---

## Redeploy

```bash
cd /var/www/html/LevelUP
# pull / sync new code

cd api
npm ci
npx prisma migrate deploy
npm run build
sudo systemctl restart levelup-api

cd ../web
npm ci
VITE_API_URL=https://api.levelup.mydomain.com npm run build
# nginx serves web/dist; no reload needed unless nginx config changed
```

---

## Backup

| Data | Location |
|------|----------|
| Database | Postgres volume / `pg_dump` |
| Uploads | `UPLOAD_DIR` (e.g. `/var/www/html/LevelUP/api/uploads`) |

```bash
docker compose exec -T db pg_dump -U levelup levelup > levelup-backup.sql
```

---

## Tear down LevelUp only

```bash
sudo systemctl disable --now levelup-api
sudo rm -f /etc/nginx/sites-enabled/levelup /etc/nginx/sites-enabled/api.levelup
sudo nginx -t && sudo systemctl reload nginx
# optional: remove sites-available files and /var/www/html/LevelUP
```

Other apps remain untouched.

---

## Troubleshooting

| Symptom | Check |
|---------|--------|
| 502 on API subdomain | `systemctl status levelup-api`; `curl http://127.0.0.1:3000/health` |
| CORS / login refresh fails | `CORS_ORIGIN` exact `https://levelup.mydomain.com`; web rebuilt with correct `VITE_API_URL` |
| Cookies not secure | `NODE_ENV=production`; HTTPS via nginx; `X-Forwarded-Proto` set in API site |
| SPA blank on deep links | `try_files … /index.html` on frontend site |
| Permission denied on uploads | `www-data` owns `UPLOAD_DIR` |
| Port 3000 conflict | Change `PORT` in `.env` and matching `proxy_pass` |

---

## Notes

- Single API process (attempt sweeper is in-process).
- Uploads are local disk (`STORAGE_PROVIDER=local`).
- App Docker images are not used; only Postgres via Compose (or any Postgres you already run).
