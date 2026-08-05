# Installation

Install dependencies and tooling for LevelUP. Runtime setup steps continue in [LOCAL_SETUP.md](./LOCAL_SETUP.md). Sources: `HOW-TO-RUN.md`, `package.json` files, `docker-compose.yml`.

Related: [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md) · [../02-system/TECH_STACK.md](../02-system/TECH_STACK.md)

---

## 1. Prerequisites

| Tool | Version / notes |
|------|-----------------|
| Node.js | **24 LTS or newer** (`engines.node: ">=24"` in root, api, web) |
| npm | Bundled with Node (used by install scripts) |
| Docker Desktop (or Docker Engine + Compose) | For Postgres service |
| Git | To clone repository |
| Browser | Chrome / Firefox / Edge / Safari (`HOW-TO-RUN.md`) |

Optional: OpenRouter API key for subjective AI grading.

---

## 2. Clone repository

```bash
git clone <your-remote-url> LevelUP
cd LevelUP
```

Repository layout: `api/`, `web/` as separate apps — **not** an npm workspace (`root package.json`).

---

## 3. Install database (Docker)

From repo root:

```bash
npm run db:up
# equivalent: docker compose up -d db
```

Image: `postgres:16-alpine`. Credentials: user/password/db `levelup` (`docker-compose.yml`).

Healthcheck: `pg_isready -U levelup -d levelup`.

Stop: `npm run db:down` → `docker compose down` (volume `pgdata` persists unless removed).

Native Postgres install: supported by setting `DATABASE_URL` (`HOW-TO-RUN.md`); Compose not required.

---

## 4. Install API packages

```bash
cd api
cp .env.example .env
npm install
```

`postinstall` runs `prisma generate`.

Edit `.env` if DB URL or secrets differ. See [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md).

---

## 5. Install Web packages

```bash
cd web
cp .env.example .env
npm install
```

Leave `VITE_API_URL` empty for local Vite proxy.

---

## 6. Apply schema & seed (first time)

```bash
cd api
npx prisma migrate dev
npm run prisma:seed
```

Or use scripts: `npm run prisma:migrate`, `npm run prisma:seed`.

---

## 7. Production install notes (from deploy examples)

| Step | Source |
|------|--------|
| Build API | `cd api && npm run build` → `dist/` |
| Run API | `node dist/index.js` or systemd unit |
| Build Web | `cd web && npm run build` → static assets |
| nginx | `deploy/nginx/*.conf.example` |
| Migrations on server | `npm run prisma:deploy` |

Full hosting narrative: `docs/PRODUCTION-HOSTING.md` / suite [DEPLOYMENT.md](./DEPLOYMENT.md) when present.

---

## 8. Verification after install

| Check | Command / URL |
|-------|----------------|
| DB up | Docker health / connect with `DATABASE_URL` |
| API health | `GET http://localhost:3000/health` after `npm run dev` |
| Web | `http://localhost:5173` after `npm run dev` |

---

## 9. Not part of installation

| Item | Status |
|------|--------|
| Root `npm install` for workspaces | Not implemented in current project |
| `docker compose` api/web services | Not implemented in current project |
| CI install pipeline in repo | See [CI_CD.md](./CI_CD.md) if authored; otherwise treat as not verified here |
