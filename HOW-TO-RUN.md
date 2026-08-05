# How to Run LevelUp (standalone apps)

LevelUp is **two separate apps** — not an npm workspace:

| App | Path | Stack |
|-----|------|--------|
| API | `api/` | Express + Prisma + Postgres |
| Web | `web/` | Vite + React + Tailwind |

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

## 3. Web

```bash
cd web
cp .env.example .env
npm install
npm run dev
```

Web: http://localhost:5173

`VITE_API_URL` must point at the API (default `http://localhost:3000`). For static hosting later (Netlify/Vercel/S3), set this to your VPS API URL.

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

See [docs/PRODUCTION-HOSTING.md](docs/PRODUCTION-HOSTING.md) for same-VPS deploy with existing nginx:

- Frontend: `levelup.yourdomain.com` (static build)
- API: `api.levelup.yourdomain.com` → Node on `127.0.0.1` via systemd

Local Compose remains **db only** (`docker compose up -d db`). Uploads stay local (`STORAGE_PROVIDER=local`) unless you implement S3 later.

---

## Removing old Nest monorepo

The previous `apps/`, `packages/`, and root workspaces setup is obsolete. Prefer `api/` and `web/` only.
