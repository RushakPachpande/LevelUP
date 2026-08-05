# Directory Structure

Trees reflect the repository as inspected. Runtime apps are `api/` and `web/` only. `reference-apps/` is legacy reference (`README.md`, `HOW-TO-RUN.md`).

Related: [TECH_STACK.md](./TECH_STACK.md) · [DEPENDENCY_GRAPH.md](./DEPENDENCY_GRAPH.md)

---

## 1. Repository root

```
LevelUP/
├── api/                    # Express + Prisma API
├── web/                    # Vite + React SPA
├── deploy/                 # nginx + systemd examples
├── docs/                   # Rebuild blueprint + archived docs
├── .cursor/                # Editor plans/rules (not runtime)
├── docker-compose.yml      # Postgres only
├── package.json            # db:up / db:down helpers
├── HOW-TO-RUN.md
├── README.md
├── DESIGN.md
├── EXAMPLE-DESIGN.md
├── STITCH-DESIGN-BRIEF.md
├── Fureinc.png
└── .env.example            # present at root (see SECRETS docs)
```

`reference-apps/`: present in repo; **not part of runtime** (`README.md`).

---

## 2. `api/`

```
api/
├── package.json
├── package-lock.json
├── tsconfig.json
├── .env.example
├── .env                    # local secrets (not committed for rebuild docs)
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   ├── tsconfig.json
│   └── migrations/
│       ├── migration_lock.toml
│       └── <timestamp>_<name>/migration.sql
├── samples/                # sample assets if present
├── uploads/                # default UPLOAD_DIR (runtime)
└── src/
    ├── index.ts            # listen + sweeper
    ├── app.ts              # Express app factory
    ├── config/
    │   └── env.ts
    ├── middleware/
    │   ├── auth.ts
    │   └── validate.ts
    ├── lib/
    │   ├── prisma.ts
    │   ├── prisma-errors.ts
    │   ├── jwt.ts
    │   ├── auth-sessions.ts
    │   ├── errors.ts
    │   ├── storage.ts
    │   ├── upload-limits.ts
    │   ├── notifications.ts
    │   ├── default-school.ts
    │   ├── registration-id.ts
    │   ├── assessment-access.ts
    │   ├── attempt-lifecycle.ts
    │   ├── attempt-sweeper.ts
    │   ├── scoring.ts
    │   └── scoring/
    │       ├── index.ts
    │       ├── types.ts
    │       ├── objective.ts
    │       ├── text-normalize.ts
    │       ├── text-similarity.ts
    │       ├── text-heuristic.ts
    │       ├── openrouter-grader.ts
    │       ├── subjective-pipeline.ts
    │       └── *.test.ts
    └── modules/
        ├── auth/routes.ts
        ├── students/routes.ts
        ├── questions/routes.ts
        ├── assessments/routes.ts
        ├── settings/routes.ts
        ├── notifications/routes.ts
        ├── attempts/routes.ts
        ├── reports/
        │   ├── routes.ts
        │   └── service.ts
        └── users/routes.ts
```

---

## 3. `web/src/`

```
web/
├── package.json
├── vite.config.ts
├── components.json         # shadcn
├── index.html
├── .env.example
├── public/
│   ├── favicon.svg
│   └── icons.svg
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── App.css
    ├── index.css
    ├── hooks/
    │   └── use-debounce.ts
    ├── lib/
    │   ├── api.ts
    │   ├── auth.tsx
    │   ├── query-client.ts
    │   ├── theme.tsx
    │   ├── utils.ts
    │   ├── format.ts
    │   ├── labels.ts
    │   ├── media.ts
    │   ├── question-types.ts
    │   ├── quiz-session.ts
    │   ├── registration-id.ts
    │   └── upload-limits.ts
    ├── components/
    │   ├── confirm-dialog.tsx
    │   ├── notification-bell.tsx
    │   ├── theme-toggle.tsx
    │   ├── admin/
    │   │   ├── data-table.tsx
    │   │   ├── page-header.tsx
    │   │   ├── pagination.tsx
    │   │   └── query-state.tsx
    │   └── ui/             # shadcn primitives
    └── pages/
        ├── student-login.tsx
        ├── admin-login.tsx
        ├── student-dashboard.tsx
        ├── student-assessment-detail.tsx
        ├── assessment.tsx
        ├── complete.tsx
        └── admin/
            ├── layout.tsx
            ├── dashboard.tsx
            ├── students.tsx
            ├── questions.tsx
            ├── assessments.tsx
            ├── assessment-detail.tsx
            ├── reports.tsx
            ├── settings.tsx
            └── users.tsx
```

---

## 4. `docs/` (blueprint suite)

```
docs/
├── README.md
├── 01-product/
├── 02-system/          # this section
├── 03-frontend/
├── 04-backend/
├── 05-database/
├── 06-business-logic/
├── 07-integrations/
├── 08-security/
├── 09-testing/
├── 10-devops/
├── 11-rebuild-guide/
├── diagrams/
├── assets/
└── _archive/           # non-authoritative historical docs
```

Also contains legacy top-level markdown files (`PRD.md`, `PRODUCTION-HOSTING.md`, etc.) that predate or sit beside the numbered suite; prefer suite index in `docs/README.md`.

---

## 5. `deploy/`

```
deploy/
├── levelup-api.service.example
└── nginx/
    ├── api.levelup.conf.example
    └── levelup.conf.example
```

---

## 6. Naming conventions observed

| Area | Convention |
|------|------------|
| API modules | One `routes.ts` per domain under `modules/<name>/` |
| Shared API logic | `lib/` (not a DI container) |
| Prisma tables | snake_case via `@@map` / `@map` |
| Prisma models | PascalCase |
| Web aliases | `@/` → `web/src` (`vite.config.ts`) |
| Env | `api/src/config/env.ts` Zod schema; web `VITE_*` only |
