# Tech Stack

Versions and libraries as declared in package manifests and config. Sources: root/`api/`/`web/` `package.json`, `docker-compose.yml`, `api/tsconfig.json`, `web/vite.config.ts`, `web/components.json`.

Related: [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) · [DIRECTORY_STRUCTURE.md](./DIRECTORY_STRUCTURE.md) · [../10-devops/INSTALLATION.md](../10-devops/INSTALLATION.md)

---

## 1. Runtime platforms

| Component | Requirement | Source |
|-----------|-------------|--------|
| Node.js | `>=24` (`engines`) | root, `api/package.json`, `web/package.json` |
| PostgreSQL | image `postgres:16-alpine` | `docker-compose.yml` |
| Browser | modern Chrome/Firefox/Edge/Safari | `HOW-TO-RUN.md` |
| Docker Desktop | for local Postgres | `HOW-TO-RUN.md` |

---

## 2. API (`levelup-api` 0.1.0)

| Category | Package | Version (package.json) | Used for |
|----------|---------|------------------------|----------|
| Framework | `express` | ^4.21.2 | HTTP server |
| ORM | `@prisma/client` / `prisma` | ^6.5.0 | DB access / migrations |
| Validation | `zod` | ^3.24.2 | Env + request bodies |
| Auth crypto | `bcryptjs` | ^3.0.2 | Password hashes |
| Auth tokens | `jsonwebtoken` | ^9.0.2 | Access JWT |
| MFA | `otplib` | ^12.0.1 | TOTP |
| MFA QR | `qrcode` | ^1.5.4 | Setup QR data URL |
| Security | `helmet` | ^8.1.0 | Headers |
| CORS | `cors` | ^2.8.5 | Cross-origin |
| Cookies | `cookie-parser` | ^1.4.7 | Refresh / trusted device |
| Rate limit | `express-rate-limit` | ^7.5.0 | `/api`, `/api/auth` |
| Uploads | `multer` | ^1.4.5-lts.2 | Multipart |
| Excel | `exceljs` | ^4.4.0 | Import/export/samples |
| CSV | `csv-parse` / `csv-stringify` | ^5.6.0 / ^6.5.2 | Import/samples |
| IDs | `uuid` | ^11.1.0 | Dependency present |
| Env load | `dotenv` | ^17.4.2 | Loaded in `config/env.ts` |
| Dev runner | `tsx` | ^4.19.3 | `dev`, seed, tests |
| Language | `typescript` | ^5.8.2 | Compile to `dist/` |

### API scripts (`api/package.json`)

| Script | Command |
|--------|---------|
| `dev` | `npx tsx watch src/index.ts` |
| `build` | `tsc` |
| `start` | `node dist/index.js` |
| `test` | `node --import tsx --test src/lib/scoring/**/*.test.ts` |
| `prisma:migrate` | `prisma migrate dev` |
| `prisma:deploy` | `prisma migrate deploy` |
| `prisma:seed` | `npx tsx prisma/seed.ts` |
| `db:reset` | `prisma migrate reset --force` |
| `postinstall` | `prisma generate` |

### API TypeScript

`api/tsconfig.json`: `module`/`moduleResolution` `NodeNext`, `target` `ES2022`, `strict`, `outDir` `dist`, `rootDir` `src`, tests excluded from compile.

---

## 3. Web (`levelup-web` 0.1.0)

| Category | Package | Version | Used for |
|----------|---------|---------|----------|
| UI | `react` / `react-dom` | ^19.2.8 | SPA |
| Routing | `react-router-dom` | ^7.18.2 | Client routes |
| Data | `@tanstack/react-query` | ^5.101.4 | Server state |
| Build | `vite` | ^8.2.0 | Dev/build |
| React plugin | `@vitejs/plugin-react` | ^6.0.4 | JSX |
| CSS | `tailwindcss` / `@tailwindcss/vite` | ^4.3.3 | Styling |
| Primitives | `@radix-ui/*`, `radix-ui` | various | shadcn base |
| Variants | `class-variance-authority`, `clsx`, `tailwind-merge` | — | `cn()` / button variants |
| Icons | `lucide-react` | ^1.28.0 | Icons |
| Motion | `framer-motion` | ^12.43.0 | Animation |
| Dates | `date-fns`, `react-day-picker` | ^4.4.0 / ^10.0.1 | Pickers |
| Toasts | `sonner` | ^2.0.7 | Notifications |
| Lint (dev) | `oxlint` | ^1.75.0 | Declared; CI usage: see devops docs |
| Language | `typescript` | ~6.0.2 | `tsc -b` in build |

### Web scripts

| Script | Command |
|--------|---------|
| `dev` | `vite` |
| `build` | `tsc -b && vite build` |
| `preview` | `vite preview` |

### shadcn config

`web/components.json`: style `new-york`, `rsc: false`, baseColor `neutral`, cssVariables, aliases `@/components`, `@/lib/utils`, iconLibrary `lucide`.

---

## 4. Root helpers

| Script | Command |
|--------|---------|
| `db:up` | `docker compose up -d db` |
| `db:down` | `docker compose down` |

No workspaces; no shared dependencies at root.

---

## 5. External services

| Service | Integration point | Required? |
|---------|-------------------|-----------|
| PostgreSQL | `DATABASE_URL` | Yes |
| OpenRouter | `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Optional (subjective AI) |
| S3/R2 | `STORAGE_PROVIDER=s3` | Stub only — throws (`lib/storage.ts`) |
| Email / OAuth / SMS / analytics SaaS | — | Not implemented in current project |

---

## 6. Infrastructure artifacts in repo

| Artifact | Purpose |
|----------|---------|
| `docker-compose.yml` | Postgres 16 + volume `pgdata` + healthcheck |
| `deploy/nginx/*.conf.example` | nginx site examples |
| `deploy/levelup-api.service.example` | systemd unit |

---

## 7. Test tooling

API: Node built-in test runner on scoring unit tests only (`api/package.json` `test` script). E2E / Playwright / Jest for web: **Not implemented in current project.**
