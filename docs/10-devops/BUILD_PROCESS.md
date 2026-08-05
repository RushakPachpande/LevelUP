# Build Process

Sources: `api/package.json`, `web/package.json`, root `package.json`, `HOW-TO-RUN.md`, `docs/_archive/PRODUCTION-HOSTING.md`.

Related: [DEPLOYMENT.md](./DEPLOYMENT.md) · [LOCAL_SETUP.md](./LOCAL_SETUP.md) · [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md)

---

## 1. Repository model

LevelUP is **two standalone apps**, not an npm workspace:

| Package | Path | Build output |
|---------|------|--------------|
| `levelup-api` | `api/` | `api/dist/` (TypeScript → JS) |
| `levelup-web` | `web/` | `web/dist/` (Vite static assets) |
| `levelup` (root) | `/` | No app build — helpers `db:up` / `db:down` only |

Node engine: **≥ 24** (root, api, web `engines`).

---

## 2. Prerequisites for any build

1. Node.js 24 LTS+
2. npm (bundled)
3. For API runtime after build: Postgres reachable via `DATABASE_URL`
4. Prisma client generated (`postinstall` / `prisma generate`)

Docker is required only for local Compose Postgres, not for compiling TypeScript/Vite.

---

## 3. API build

### Scripts (`api/package.json`)

| Script | Command | Purpose |
|--------|---------|---------|
| `postinstall` | `prisma generate` | Generate Prisma Client |
| `prisma:generate` | `prisma generate` | Same, explicit |
| `build` | `tsc` | Compile `src` → `dist` |
| `start` | `node dist/index.js` | Production entry |
| `dev` | `npx tsx watch src/index.ts` | Dev (no `dist` required) |

### Production build sequence

```bash
cd api
cp .env.example .env   # if needed; configure for target
npm ci                 # or npm install
npx prisma migrate deploy   # schema on target DB (deploy), not part of tsc
npm run build          # tsc → dist/
mkdir -p uploads       # or ensure UPLOAD_DIR exists
```

### Artifacts

- `api/dist/**` — compiled JS
- Prisma Client in `node_modules/@prisma/client` (generated)
- Runtime still needs `.env`, `node_modules`, and migrations for `migrate deploy`

### Not part of API `tsc` build

- Running migrations
- Seeding (`npm run prisma:seed`)
- Bundling uploads
- Docker image build for API — **Not implemented in current project.** (Compose is DB-only)

---

## 4. Web build

### Scripts (`web/package.json`)

| Script | Command | Purpose |
|--------|---------|---------|
| `dev` | `vite` | Dev server :5173 |
| `build` | `tsc -b && vite build` | Typecheck project refs + production bundle |
| `preview` | `vite preview` | Local preview of `dist` |

### Production build sequence

```bash
cd web
npm ci
VITE_API_URL=https://api.levelup.mydomain.com npm run build
# output: web/dist
```

### Build-time env

| Variable | Effect |
|----------|--------|
| `VITE_API_URL` | Baked into client at **build** time. Empty → same-origin / Vite proxy in dev (`web/.env.example`). |

Changing API origin in production requires a **rebuild** of the web app.

### Artifacts

- `web/dist/index.html`
- `web/dist/assets/*` (hashed)

Served as static files (nginx `root` → `web/dist`).

---

## 5. Local vs production build matrix

| Goal | API | Web | DB |
|------|-----|-----|-----|
| Local develop | `npm run dev` (tsx watch) | `npm run dev` (Vite) | `docker compose up -d db` |
| Local verify prod bundles | `npm run build && npm start` | `npm run build && npm run preview` | same |
| VPS production | `npm ci` → migrate deploy → `npm run build` → systemd `node dist/index.js` | `VITE_API_URL=… npm run build` → nginx static | Compose or external Postgres |

---

## 6. Typechecking / lint

| Tool | Where | Notes |
|------|-------|-------|
| `tsc` | API `build` | Full compile |
| `tsc -b` | Web `build` | Project references before Vite |
| `oxlint` | Web `devDependencies` | Present; no `lint` script in `web/package.json` |

Dedicated lint CI step: **Not implemented in current project.**

---

## 7. Tests in the build pipeline

`api` `npm test` is **not** wired into `build` or `start`. Invoke separately:

```bash
cd api && npm test
```

See [../09-testing/TESTING_STRATEGY.md](../09-testing/TESTING_STRATEGY.md).

---

## 8. Rebuild checklist (operator)

After code sync:

1. API: `npm ci` → `npx prisma migrate deploy` → `npm run build` → restart process
2. Web: `npm ci` → `VITE_API_URL=… npm run build`
3. nginx reload only if site configs changed
4. Smoke `/health` + SPA load

Full deploy steps: [DEPLOYMENT.md](./DEPLOYMENT.md).
