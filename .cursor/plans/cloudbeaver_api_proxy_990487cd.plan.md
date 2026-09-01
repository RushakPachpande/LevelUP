---
name: CloudBeaver API proxy
overview: Adapt the existing CloudBeaver Compose overlay for LevelUp Postgres, then reverse-proxy it through the Express API so https://api.levelup.fureinc.com/cloudbeaver/ (and local :3000) serve the UI correctly under the `/cloudbeaver` subpath.
todos:
  - id: compose-overlay
    content: Adapt docker-compose-cloudbeaver.yml for LevelUp and add cloudbeaver/entrypoint.sh with preconfigured Postgres
    status: completed
  - id: express-proxy
    content: Add http-proxy-middleware at /cloudbeaver before helmet/json; attach WS upgrade in index.ts
    status: completed
  - id: nginx-env
    content: Add nginx /cloudbeaver locations with Upgrade headers; update .env examples, gitignore, and Zod env
    status: completed
isProject: false
---

# CloudBeaver on the API domain

CloudBeaver stays a **loopback-only Docker service** on `127.0.0.1:8978`. Public access is only via the API host:

```text
Browser
  → https://api.levelup.fureinc.com/cloudbeaver/
  → nginx (WebSocket + long timeouts) → 127.0.0.1:3000
  → Express http-proxy-middleware → 127.0.0.1:8978/cloudbeaver/
  → CloudBeaver (ROOT_URI=/cloudbeaver/) → Postgres hostname db:5432
```

Local: `http://localhost:3000/cloudbeaver/` (same Express proxy; no nginx).

## 1. Finish the Compose overlay

[`docker-compose-cloudbeaver.yml`](docker-compose-cloudbeaver.yml) is already present but is still the induction copy (wrong names, `:3001`, missing `cloudbeaver/entrypoint.sh`).

- Rename container/volume to `levelup-cloudbeaver` / `levelup-cloudbeaver-data`.
- Keep image `dbeaver/cloudbeaver:26.1.4`, bind `127.0.0.1:8978:8978`, `depends_on: db` healthy, `CLOUDBEAVER_ROOT_URI=/cloudbeaver/`, `CLOUDBEAVER_APP_FORWARD_PROXY=true`, H2 internal DB, `CB_ADMIN_*` from root env.
- Defaults: `CB_SERVER_NAME=LevelUp`, `CB_SERVER_URL=http://localhost:3000/cloudbeaver/` (prod override from [`.env.reference.example`](.env.reference.example): `https://api.levelup.fureinc.com/cloudbeaver/`).
- Keep the CRLF-stripping wrapper so Windows-edited `entrypoint.sh` still runs on the VM.

Create **[`cloudbeaver/entrypoint.sh`](cloudbeaver/entrypoint.sh)** (referenced but missing). On start, write `/opt/cloudbeaver/conf/initial-data-sources.conf` with a saved-password connection **LevelUp Postgres** (`host: db`, `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB`), then `exec` the image’s `run-server.sh`. First workspace init copies that file; later restarts keep the volume.

Bring-up (same as the overlay comments):

```bash
docker compose -f docker-compose.yml -f docker-compose-cloudbeaver.yml up -d
```

## 2. Express reverse proxy (must be first middleware)

Add latest stable `http-proxy-middleware` in [`api/`](api/).

New helper e.g. [`api/src/lib/cloudbeaver-proxy.ts`](api/src/lib/cloudbeaver-proxy.ts):

- Target `env.CLOUDBEAVER_UPSTREAM` (Zod default `http://127.0.0.1:8978`).
- `changeOrigin: true`, `ws: true`, `xfwd: true`.
- **No path strip** — HPM v3 restores `req.originalUrl`, so CloudBeaver receives `/cloudbeaver/...` matching `ROOT_URI`.
- Redirect `/cloudbeaver` → `/cloudbeaver/` (308) so the SPA root loads.

Wire it in [`api/src/app.ts`](api/src/app.ts) **before** `helmet`, `cors`, `cookieParser`, and `express.json` so CSP/body parsing cannot break the UI or GraphQL (`/cloudbeaver/api/…` must not hit LevelUp `/api`).

In [`api/src/index.ts`](api/src/index.ts), after `app.listen`, attach `server.on('upgrade', proxy.upgrade)` so CloudBeaver WebSockets work.

Optional: if upstream is down, return 502 with a short message (do not crash the API).

## 3. Nginx on the API domain

[`deploy/nginx/api.levelup.conf.example`](deploy/nginx/api.levelup.conf.example) and [`deploy/nginx/api.levelup.http2.conf.example`](deploy/nginx/api.levelup.http2.conf.example) currently send everything to `:3000` **without** `Upgrade` / `Connection`. Add:

- `location = /cloudbeaver` → `301 /cloudbeaver/`
- `location /cloudbeaver/` → `proxy_pass http://127.0.0.1:3000` with HTTP/1.1, `Upgrade` / `Connection`, `X-Forwarded-*`, `proxy_buffering off`, read/send timeout **600s** (SQL/WS)

Still proxy to the Node API (your choice), not directly to `:8978`.

## 4. Env files

Root Compose (gitignored `.env` copied from examples):

- [`.env.example`](.env.example): `CLOUDBEAVER_ADMIN_USER`, `CLOUDBEAVER_ADMIN_PASSWORD`, `CLOUDBEAVER_SERVER_URL` (local default `http://localhost:3000/cloudbeaver/`).
- Keep [`.env.reference.example`](.env.reference.example) as the prod-shaped template; add `!.env.reference.example` to [`.gitignore`](.gitignore) so `.env.*` does not hide it.

API:

- [`api/.env.example`](api/.env.example) + Zod in [`api/src/config/env.ts`](api/src/config/env.ts): optional `CLOUDBEAVER_UPSTREAM=http://127.0.0.1:8978`.

CloudBeaver login is **its own admin** (`CB_ADMIN_*`), not LevelUp JWT. Anonymous access and custom connections stay off.

## 5. Verify “properly”

Subpath success means:

- `/cloudbeaver` redirects to `/cloudbeaver/`
- HTML/JS load under `/cloudbeaver/…`, not `/`
- GraphQL is `/cloudbeaver/api/…`, not LevelUp `/api`
- Login works; preconfigured **LevelUp Postgres** appears
- SQL editor WebSocket stays up (nginx Upgrade + Express `upgrade`)

After `npm install` in `api/`, run `npm audit` and confirm no new high/critical issues from `http-proxy-middleware`.
