# How to Run LevelUp

This guide covers **two ways** to run the app:

1. **Dev mode** — Node runs the API and web locally; only Postgres uses Docker  
2. **Docker mode** — Postgres, API, and web all run in Docker

Do all commands from the project root folder: `LevelUP`

---

## Prerequisites

### Required for both modes

| Tool | Version | Check |
|------|---------|--------|
| Docker Desktop | Latest stable | `docker -v` and `docker compose version` |
| Browser | Any modern browser | — |

Start **Docker Desktop** and wait until it is fully running before any `docker` command.

### Extra requirements for Dev mode only

| Tool | Version | Check |
|------|---------|--------|
| Node.js | **20 or newer** | `node -v` |
| npm | Comes with Node | `npm -v` |

Docker mode does **not** need Node.js on your machine.

---

## Mode comparison

| | Dev mode | Docker mode |
|--|----------|-------------|
| Who should use it | Day-to-day coding | Try the full stack / deploy-like run |
| Web URL | http://localhost:5173 | http://localhost:8080 |
| API URL | http://localhost:3000 | http://localhost:3000 |
| Hot reload | Yes | No (rebuild to update) |
| Needs Node.js | Yes | No |

---

# Mode 1 — Dev mode (normal local development)

**What runs where**

- Postgres → Docker container (`db`)  
- API → `npm run dev:api` on your machine  
- Web → `npm run dev:web` on your machine  

### Step 1 — Start the database

```bash
docker compose up -d db
```

Confirm it is up:

```bash
docker compose ps
```

You should see the `db` service as running / healthy.

### Step 2 — Install npm packages

```bash
npm install
```

### Step 3 — Build the shared package

```bash
npm run build -w @levelup/shared
```

### Step 4 — Create the API `.env` file

**Windows (PowerShell / CMD):**

```bash
copy apps\api\.env.example apps\api\.env
```

**macOS / Linux:**

```bash
cp apps/api/.env.example apps/api/.env
```

The default database URL is:

```text
postgresql://levelup:levelup@localhost:5432/levelup?schema=public
```

You usually do not need to change it for local Docker Postgres.

### Step 5 — Migrate the database and load demo data

**First time** (creates migration if needed):

```bash
cd apps/api
npx prisma migrate dev
npm run prisma:seed
cd ../..
```

**Later runs** (schema already migrated):

```bash
cd apps/api
npx prisma migrate deploy
npm run prisma:seed
cd ../..
```

Or from the repo root:

```bash
npm run db:seed
```

### Step 6 — Start the API (Terminal 1)

```bash
npm run dev:api
```

Leave this terminal open.

- API: http://localhost:3000  
- Health: http://localhost:3000/health  

You should see a message that the API is listening.

### Step 7 — Start the web app (Terminal 2)

Open a **new** terminal in the project root:

```bash
npm run dev:web
```

Leave this terminal open.

- Web: http://localhost:5173  

### Step 8 — Open the app

| Screen | URL |
|--------|-----|
| Student login | http://localhost:5173/login |
| Admin login | http://localhost:5173/admin/login |

### Stop Dev mode

1. In each terminal running the API/web, press `Ctrl + C`  
2. Optional — stop Postgres:

```bash
docker compose stop db
```

---

# Mode 2 — Docker mode (full stack)

**What runs where**

- Postgres → Docker (`db`)  
- API → Docker (`api`) — applies migrations on start  
- Web → Docker (`web`) behind nginx  

### Step 1 — Build and start all services

```bash
docker compose up --build
```

First build can take several minutes. Leave this terminal open to see logs.

To run in the background instead:

```bash
docker compose up --build -d
```

### Step 2 — Wait until services are ready

Check status:

```bash
docker compose ps
```

`db`, `api`, and `web` should be running.  
API health: http://localhost:3000/health  

### Step 3 — Load demo data (seed) once

Migrations run automatically when the API container starts.  
Demo users are **not** created automatically — seed them once:

```bash
docker compose exec api npm run prisma:seed
```

This runs plain Node (`node prisma/seed.js`) inside the API container. No TypeScript tooling is required.

> After pulling this fix, rebuild the API image once so the container includes `seed.js`:
> `docker compose up --build -d api`

### Step 4 — Open the app

| Screen | URL |
|--------|-----|
| Student login | http://localhost:8080/login |
| Admin login | http://localhost:8080/admin/login |
| API (direct) | http://localhost:3000 |

> In Docker mode the browser talks to the web app on port **8080**.  
> The web container proxies `/api` to the API service.

### Stop Docker mode

If running in the foreground: `Ctrl + C`, then:

```bash
docker compose down
```

If running in the background (`-d`):

```bash
docker compose down
```

This stops containers. Database data is kept in a Docker volume.

To also delete the database volume:

```bash
docker compose down -v
```

---

# Demo login credentials

Same for **Dev mode** and **Docker mode** (after seed):

| Role | How to sign in |
|------|----------------|
| **Student** | School code `demo` · Registration ID `STU5001` |
| **School admin** | Email `school@demo.local` · Password `admin123` |
| **Platform admin** | Email `admin@levelup.local` · Password `admin123` |

Other demo students: `STU5002`, `STU6001` (same school code `demo`).

---

# Ports

| Service | Dev mode | Docker mode |
|---------|----------|-------------|
| Web | 5173 | 8080 |
| API | 3000 | 3000 |
| Postgres | 5432 | 5432 |

---

# Common commands

### Dev mode

| Command | Purpose |
|---------|---------|
| `docker compose up -d db` | Start Postgres only |
| `npm run dev:api` | Start API with hot reload |
| `npm run dev:web` | Start web with hot reload |
| `npm run db:seed` | Reload demo data |
| `npm run build` | Production build of all packages |

### Docker mode

| Command | Purpose |
|---------|---------|
| `docker compose up --build` | Build and start everything |
| `docker compose up --build -d` | Same, in background |
| `docker compose ps` | Show service status |
| `docker compose logs -f api` | Follow API logs |
| `docker compose exec api npm run prisma:seed` | Seed demo data |
| `docker compose down` | Stop all services |
| `docker compose down -v` | Stop and wipe DB volume |

---

# Troubleshooting

### Docker Desktop is not running

Start Docker Desktop, wait until it is ready, then retry.

### Dev mode: `Cannot find module '.../dist/main'`

Rebuild the API, then start again:

```bash
cd apps/api
npx nest build
cd ../..
npm run dev:api
```

### Cannot connect to the database

1. Confirm Postgres is running: `docker compose ps`  
2. For Dev mode, check `apps/api/.env` uses `localhost:5432`  
3. Restart DB: `docker compose up -d db`

### Port already in use

Free the port, or stop the other app using:

- `3000` (API)  
- `5173` (Dev web)  
- `8080` (Docker web)  
- `5432` (Postgres)

### Docker build fails mid-way

Retry:

```bash
docker compose build --no-cache
docker compose up
```

### Seed said success but login fails

Run seed again for your mode:

- Dev: `npm run db:seed`  
- Docker: `docker compose exec api npm run prisma:seed`

---

# Quick start checklists

### Dev mode

- [ ] Docker Desktop running  
- [ ] `docker compose up -d db`  
- [ ] `npm install`  
- [ ] `npm run build -w @levelup/shared`  
- [ ] `apps/api/.env` created from `.env.example`  
- [ ] Prisma migrate + seed  
- [ ] Terminal 1: `npm run dev:api`  
- [ ] Terminal 2: `npm run dev:web`  
- [ ] Open http://localhost:5173  

### Docker mode

- [ ] Docker Desktop running  
- [ ] `docker compose up --build`  
- [ ] http://localhost:3000/health works  
- [ ] Seed demo data once  
- [ ] Open http://localhost:8080  
