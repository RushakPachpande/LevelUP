# LevelUp – Intelligent Assessment Platform

Multi-tenant online assessment SaaS with a React client and NestJS API over PostgreSQL.

## Stack

- **Web:** React, Vite, TypeScript, Tailwind CSS
- **API:** NestJS, Prisma, PostgreSQL, JWT
- **Deploy:** Docker Compose (Hostinger VPS ready)

## Quick start (local)

### 1. Start Postgres

```bash
docker compose up -d db
```

Or use any PostgreSQL 16 instance and set `DATABASE_URL` in `apps/api/.env`.

### 2. Install & migrate

```bash
npm install
npm run build -w @levelup/shared
npm run db:generate
cd apps/api && npx prisma migrate dev --name init && npm run prisma:seed
```

### 3. Run apps

```bash
# terminal 1
npm run dev:api

# terminal 2
npm run dev:web
```

- Student UI: http://localhost:5173/login  
- Admin UI: http://localhost:5173/admin/login  
- API: http://localhost:3000/health  

### Seed credentials

| Role | Credentials |
|------|-------------|
| Platform admin | `admin@levelup.local` / `admin123` |
| School admin | `school@demo.local` / `admin123` |
| Student | school code `demo`, registration ID `STU5001` |

## Docker (full stack)

```bash
docker compose up --build
```

Web on `:8080`, API on `:3000`, Postgres on `:5432`.

## Architecture

- Frontend talks **only** to the NestJS API (no direct DB access).
- Tenancy via `school_id` on all business tables + JWT claims + `TenantGuard`.
- Assessment engine is server-authoritative (timer deadline, shuffle seed, autosave, no back/skip).

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev:api` | NestJS watch mode |
| `npm run dev:web` | Vite dev server |
| `npm run build` | Build shared + api + web |
| `npm run db:seed` | Seed demo school/data |
