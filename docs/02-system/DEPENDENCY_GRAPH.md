# Dependency Graph

Import and runtime dependency relationships derived from `api/src` and `web/src` module layout. Edges are “depends on / imports”.

Related: [DIRECTORY_STRUCTURE.md](./DIRECTORY_STRUCTURE.md) · [TECH_STACK.md](./TECH_STACK.md)

---

## 1. Process-level dependencies

```mermaid
flowchart TB
  web[web SPA]
  api[api Express]
  pg[(PostgreSQL)]
  fs[Local filesystem uploads]
  or[OpenRouter API]

  web -->|HTTP JSON + cookies| api
  api --> pg
  api --> fs
  api -.->|optional| or
```

Root `package.json` does not depend on `api` or `web` packages (no workspaces).

---

## 2. API internal dependency layers

```mermaid
flowchart TB
  index[index.ts]
  app[app.ts]
  env[config/env.ts]
  mw_auth[middleware/auth.ts]
  mw_val[middleware/validate.ts]
  modules[modules/*/routes.ts]
  reports_svc[modules/reports/service.ts]
  lib_core[lib: prisma jwt errors auth-sessions]
  lib_domain[lib: attempt-* assessment-access notifications scoring storage]
  prisma_client["@prisma/client"]
  npm[express helmet cors zod bcrypt jwt otplib multer exceljs ...]

  index --> app
  index --> env
  index --> lib_domain
  app --> env
  app --> modules
  app --> mw_auth
  modules --> mw_auth
  modules --> mw_val
  modules --> lib_core
  modules --> lib_domain
  modules --> reports_svc
  reports_svc --> lib_core
  mw_auth --> lib_core
  lib_core --> prisma_client
  lib_domain --> lib_core
  lib_domain --> env
  app --> npm
  modules --> npm
```

### Module → shared lib (summary)

| Module | Notable `lib/` / local deps |
|--------|-----------------------------|
| `auth` | `jwt`, `auth-sessions`, `notifications`, `default-school`, `assessment-access`, `attempt-lifecycle`, bcrypt, otplib, qrcode |
| `attempts` | `assessment-access`, `attempt-lifecycle`, `scoring`, `notifications` |
| `questions` | `storage`, `upload-limits`, `default-school` / school from auth |
| `students` | `registration-id`, exceljs/csv |
| `assessments` | prisma + zod schemas in route |
| `settings` | prisma grades/subjects |
| `notifications` | prisma |
| `reports` | `service.ts`, bcrypt for prune |
| `users` | `storage`, bcrypt, multer |

`AuditLog`: no module depends on writing it — **no writers in `api/src/`**.

---

## 3. Scoring subgraph

```mermaid
flowchart LR
  attempts[attempts/routes.ts]
  idx[scoring/index.ts]
  obj[objective.ts]
  pipe[subjective-pipeline.ts]
  heur[text-heuristic.ts]
  norm[text-normalize.ts]
  sim[text-similarity.ts]
  or[openrouter-grader.ts]
  types[types.ts]
  env[config/env.ts]

  attempts --> idx
  idx --> obj
  idx --> pipe
  pipe --> heur
  pipe --> or
  heur --> norm
  heur --> sim
  heur --> types
  or --> env
  pipe --> types
```

Unit tests: `*.test.ts` under `scoring/` import the same modules (`api/package.json` test script).

---

## 4. Web internal dependency layers

```mermaid
flowchart TB
  main[main.tsx]
  app[App.tsx]
  pages[pages/*]
  auth[lib/auth.tsx]
  api[lib/api.ts]
  qc[lib/query-client.ts]
  theme[lib/theme.tsx]
  comps[components/*]
  ui[components/ui/*]
  hooks[hooks/use-debounce.ts]

  main --> app
  app --> auth
  app --> qc
  app --> theme
  app --> pages
  pages --> auth
  pages --> api
  pages --> comps
  pages --> hooks
  auth --> api
  auth --> qc
  comps --> ui
  comps --> api
```

`VITE_API_URL` is read only in `lib/api.ts` (and media helpers that compose upload URLs as applicable in `lib/media.ts`).

---

## 5. Database schema dependency (FK parent → child)

High-level parenthood (full detail in [../05-database/RELATIONSHIPS.md](../05-database/RELATIONSHIPS.md)):

```mermaid
flowchart TD
  School --> Grade
  School --> Subject
  School --> User
  School --> Student
  School --> Question
  School --> Assessment
  School --> Notification
  School --> AuditLog
  Grade --> Student
  Grade --> Question
  Grade --> Assessment
  Subject --> Question
  Subject --> AssessmentSubject
  Subject --> SubjectAttempt
  Assessment --> AssessmentSubject
  Assessment --> SubjectAttempt
  Student --> SubjectAttempt
  Student --> AuthSession
  User --> AuthSession
  User --> TrustedDevice
  User --> AuditLog
  SubjectAttempt --> AttemptResponse
  Question --> AttemptResponse
```

---

## 6. npm package graphs (declared)

### API production (`api/package.json` dependencies)

`@prisma/client`, `bcryptjs`, `cookie-parser`, `cors`, `csv-parse`, `csv-stringify`, `dotenv`, `exceljs`, `express`, `express-rate-limit`, `helmet`, `jsonwebtoken`, `multer`, `otplib`, `qrcode`, `uuid`, `zod`.

### Web production (`web/package.json` dependencies)

React 19 stack, React Router 7, TanStack Query, Radix/shadcn-related packages, `framer-motion`, `lucide-react`, `sonner`, `date-fns`, `react-day-picker`, `class-variance-authority`, `clsx`, `tailwind-merge`.

---

## 7. Circular dependencies

No intentional circular import graph is documented in code. Routers import `lib/*`; `lib` modules do not import `modules/*` (verified by layout: domain libs are under `lib/`, routes under `modules/`). Exception pattern: none found for `lib` → `modules`.
