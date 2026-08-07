# How to Run LevelUp (standalone apps)

LevelUp is **three separate apps** — not an npm workspace:

| App | Path | Stack |
|-----|------|--------|
| API | `api/` | Express + Prisma + Postgres |
| Student frontend | `levelup-client/` | Vite + React + Tailwind |
| Admin frontend | `levelup-admin/` | Vite + React + Tailwind |

Both frontends are presentation layers only — all business logic, scoring, permissions and data access live in the API.

`reference-apps/` is read-only reference only. Do not edit it.

---

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | **24 LTS** or newer |
| Docker Desktop | for local Postgres |
| Browser | modern Chrome/Firefox/Edge/Safari |

---

## 1. Start Postgres (Docker)

From the repo root:

```bash
docker compose up -d db
```

Default connection (also in `api/.env.example`):

```
postgresql://levelup:levelup@localhost:5432/levelup?schema=public
```

Native/local Postgres is also fine later — set `DATABASE_URL` accordingly.

---

## 2. API

```bash
cd api
cp .env.example .env
npm install
npx prisma migrate dev
npm run prisma:seed
npm run dev
```

API: http://localhost:3000  
Health: http://localhost:3000/health

### Demo credentials (after seed)

- Admin: `admin@levelup.local` / `Admin@123`
- Students: `REG5001`, `REG5002`, `REG5003`

### Migrations

Every schema change must create a **new** migration:

```bash
npx prisma migrate dev --name describe_your_change
```

Never edit applied migration SQL in place.

---

## 3. Frontends

Run each in its own terminal.

```bash
cd levelup-client
cp .env.example .env
npm install
npm run dev
```

```bash
cd levelup-admin
cp .env.example .env
npm install
npm run dev
```

- Student: http://localhost:5173
- Admin: http://localhost:5174

Leave `VITE_API_URL` empty in local dev to use the Vite proxy (same-origin refresh cookies). In production set it to the API origin, and list both frontend origins in the API's `CORS_ORIGIN`.

---

## Optional: OpenRouter AI scoring (short / long text)

Subjective answers (`short_text` / `long_text`) are graded as follows:

1. **Local heuristic** — only extremely obvious matches (normalized equality, compact form, clear typos, expected keyword contained). Skips the API to save cost.
2. **OpenRouter (primary)** — when `OPENROUTER_API_KEY` is set, semantic grading by meaning (paraphrases, synonyms, implied concepts). Used for anything the heuristic does not short-circuit.
3. **Confidence gate** — if AI `confidence >= 0.80`, trust `isCorrect` / `score` automatically; if lower (or the API fails), send to the admin **Subjective review queue**.

Without `OPENROUTER_API_KEY`, clear local matches still auto-pass; everything else stays in the review queue on Reports.

Set in `api/.env` (required for AI auto-grading at scale):

```
OPENROUTER_API_KEY=sk-or-...
OPENROUTER_MODEL=openai/gpt-4o-mini
```

---

## Production hosting

Canonical guide: [docs/10-devops/DEPLOYMENT.md](docs/10-devops/DEPLOYMENT.md) (hybrid Azure SWA + VM). CI notes: [docs/10-devops/CI_CD.md](docs/10-devops/CI_CD.md).

| URL | Host |
|-----|------|
| `https://levelup.fureinc.com` | Azure Static Web App (`levelup-client`) |
| `https://admin.levelup.fureinc.com` | Azure Static Web App (`levelup-admin`) |
| `https://api.levelup.fureinc.com` | Ubuntu VM nginx → `127.0.0.1:3000` (pm2, single instance) |

Production API `CORS_ORIGIN` must be exactly:

`https://levelup.fureinc.com,https://admin.levelup.fureinc.com`

SPA builds must set `VITE_API_URL=https://api.levelup.fureinc.com` (GitHub Actions workflows do this). Keep all three hostnames under `fureinc.com` so `SameSite=Lax` refresh cookies work.

Samples: [`deploy/ecosystem.config.cjs`](deploy/ecosystem.config.cjs), [`deploy/nginx/api.levelup.conf.example`](deploy/nginx/api.levelup.conf.example). SPA-on-VPS nginx blocks in [`deploy/nginx/levelup.conf.example`](deploy/nginx/levelup.conf.example) are legacy/optional.

Local Compose remains **db only** (`docker compose up -d db`). Uploads stay local (`STORAGE_PROVIDER=local`) unless you implement S3 later.

---

## Removing old Nest monorepo

The previous `apps/`, `packages/`, and root workspaces setup is obsolete. Prefer `api/`, `levelup-client/` and `levelup-admin/` only.
