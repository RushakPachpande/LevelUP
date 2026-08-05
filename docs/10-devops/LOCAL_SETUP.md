# Local Setup

Step-by-step local development workflow. Primary source: root `HOW-TO-RUN.md`. Related: [INSTALLATION.md](./INSTALLATION.md) · [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md)

---

## 1. Architecture reminder

| App | Path | Dev URL |
|-----|------|---------|
| API | `api/` | http://localhost:3000 |
| Web | `web/` | http://localhost:5173 |
| Postgres | Docker `db` | localhost:5432 |

Install and run **api/** and **web/** separately. `reference-apps/` is read-only reference — do not edit for runtime.

---

## 2. Start Postgres

From repository root:

```bash
docker compose up -d db
# or: npm run db:up
```

Default URL (also in `api/.env.example`):

```
postgresql://levelup:levelup@localhost:5432/levelup?schema=public
```

---

## 3. API

```bash
cd api
cp .env.example .env
npm install
npx prisma migrate dev
npm run prisma:seed
npm run dev
```

| Check | URL |
|-------|-----|
| API | http://localhost:3000 |
| Health | http://localhost:3000/health |

`npm run dev` → `npx tsx watch src/index.ts` (starts attempt sweeper on listen).

### Demo credentials (after seed)

| Actor | Credential |
|-------|------------|
| Admin | `admin@levelup.local` / `Admin@123` |
| Students | `REG5001`, `REG5002`, `REG5003` (and other `REG{grade}00{n}` from seed) |

### Schema changes during development

```bash
npx prisma migrate dev --name describe_your_change
```

Do not edit applied migration SQL in place (immutable migrations rule).

---

## 4. Web

```bash
cd web
cp .env.example .env
npm install
npm run dev
```

| Check | URL |
|-------|-----|
| SPA | http://localhost:5173 |

`VITE_API_URL` empty → Vite proxies `/api` and `/uploads` to `http://localhost:3000` (`web/vite.config.ts`) so cookies stay same-origin.

For split hosts later, set `VITE_API_URL` to the absolute API origin (`web/.env.example`).

---

## 5. Optional OpenRouter AI scoring

Subjective (`short_text` / `long_text`) path (`HOW-TO-RUN.md` + `lib/scoring/*`):

1. Local heuristic short-circuit  
2. OpenRouter when `OPENROUTER_API_KEY` set  
3. Confidence gate (`AI_CONFIDENCE_THRESHOLD` 0.8) → else admin review queue  

In `api/.env`:

```
OPENROUTER_API_KEY=sk-or-...
OPENROUTER_MODEL=openai/gpt-4o-mini
```

Without a key: clear local matches can still auto-pass; other subjective answers go to review.

---

## 6. Useful scripts

### Root

| Script | Action |
|--------|--------|
| `npm run db:up` | Start Postgres |
| `npm run db:down` | Stop Compose |

### API

| Script | Action |
|--------|--------|
| `npm run dev` | Watch server |
| `npm run build` / `start` | Compile + run `dist` |
| `npm test` | Scoring unit tests |
| `npm run prisma:seed` | Seed |
| `npm run db:reset` | migrate reset --force |

### Web

| Script | Action |
|--------|--------|
| `npm run dev` | Vite |
| `npm run build` | `tsc -b && vite build` |
| `npm run preview` | Preview build |

---

## 7. Ports & cleanup

Default ports: API **3000**, Web **5173**, Postgres **5432**. Prefer running long-lived `npm run dev` in an external terminal. Agent/workspace rules require freeing 3000/5173 if an agent started listeners.

---

## 8. Production vs local

Local Compose remains **db only**. Production hosting with nginx/systemd is documented in `docs/PRODUCTION-HOSTING.md` and `deploy/` examples — not started by the local steps above.

---

## 9. Troubleshooting (from documented behaviors)

| Symptom | Check |
|---------|-------|
| Student login 403 `NO_ASSESSMENT` | No published in-window assessment for student’s grade |
| Cookies not sent cross-origin | Use empty `VITE_API_URL` + proxy, or correct `CORS_ORIGIN` + absolute `VITE_API_URL` with credentials |
| Secure cookie issues locally | `NODE_ENV` not `production` so cookies are non-Secure |
| S3 errors | Keep `STORAGE_PROVIDER=local` — S3 stub throws |
