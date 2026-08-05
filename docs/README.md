# LevelUP Rebuild Blueprint

This documentation suite is the **source of truth** for rebuilding LevelUP (LevelUP-2) with behavioral parity to the current application.

It was reverse-engineered from the live codebase under `api/` and `web/`. Claims are based on source inspection. Where a capability does not exist in code, documents state: **Not implemented in current project.**

## How to use this suite

1. Start with [01-product/PRODUCT_OVERVIEW.md](01-product/PRODUCT_OVERVIEW.md) for product context.
2. Read [11-rebuild-guide/IMPLEMENTATION_ORDER.md](11-rebuild-guide/IMPLEMENTATION_ORDER.md) before writing code.
3. Use [04-backend/API_REFERENCE.md](04-backend/API_REFERENCE.md) and [05-database/DATABASE_SCHEMA.md](05-database/DATABASE_SCHEMA.md) as contracts.
4. Use [06-business-logic/COMPLETE_BUSINESS_LOGIC.md](06-business-logic/COMPLETE_BUSINESS_LOGIC.md) for attempt/timer/auth rules.
5. Verify the clone with [11-rebuild-guide/CLONE_VERIFICATION.md](11-rebuild-guide/CLONE_VERIFICATION.md).

## Non-negotiable behavioral rules

These override any archived historical PRD:

- Wall-clock attempt `deadlineAt`; client countdown is display-only.
- Leave or reload before deadline **discards** the incomplete attempt; a new start is fresh.
- Deadline expiry **auto-submits** answers so far (API path or ~15s in-process sweeper).
- No heartbeat, pause/resume, tab-switch counting, or restart quota.
- MVP assumes a single API process (or sticky routing) for the sweeper.
- Questions are forward-only (no return to previous questions).
- One `SubjectAttempt` per `(studentId, assessmentId, subjectId)`; discard clears and recreates.

## Index

| Section | Contents |
|---------|----------|
| [01-product](01-product/) | Overview, PRD, personas, journeys, feature catalog, business rules, glossary |
| [02-system](02-system/) | Architecture, tech stack, directory structure, patterns, dependency graph |
| [03-frontend](03-frontend/) | SPA architecture, pages, routing, state, UI behavior, forms, theming |
| [04-backend](04-backend/) | API architecture, endpoints, auth, services, middleware, jobs, errors |
| [05-database](05-database/) | Schema, ER, tables, relationships, migrations, indexes |
| [06-business-logic](06-business-logic/) | Workflows, state transitions, validation, edge cases, failures |
| [07-integrations](07-integrations/) | Third parties, email, storage, payments, analytics, external APIs |
| [08-security](08-security/) | Security model, permissions, roles, secrets, rate limiting |
| [09-testing](09-testing/) | Strategy, test cases, critical paths, QA checklist |
| [10-devops](10-devops/) | Install, local setup, build, deploy, CI/CD, environment variables |
| [11-rebuild-guide](11-rebuild-guide/) | Implementation order, roadmap, milestones, checklist, clone verification |
| [diagrams](diagrams/) | Mermaid architecture, ER, sequence, flowcharts — see [diagrams/README.md](diagrams/README.md) |
| [assets](assets/) | Asset notes (brand artwork lives at repo root `Fureinc.png`) |

## Archive

Pre-suite documents live in [`_archive/`](_archive/). They include an older PRD and session/timer designs that **do not match** current runtime behavior. Do not treat archive content as authoritative for LevelUP-2.

Useful archival inputs absorbed into this suite:

- `_archive/PRODUCTION-HOSTING.md` → [10-devops/DEPLOYMENT.md](10-devops/DEPLOYMENT.md)
- Root `HOW-TO-RUN.md` → [10-devops/LOCAL_SETUP.md](10-devops/LOCAL_SETUP.md)
- Root `DESIGN.md` → [03-frontend/THEMING.md](03-frontend/THEMING.md)

## Repository layout (runtime)

```
LevelUP/
  api/              Express + Prisma API (port 3000)
  levelup-client/   Vite + React student SPA (port 5173)
  levelup-admin/    Vite + React admin SPA (port 5174)
  deploy/           nginx + systemd examples
  docker-compose.yml   Postgres 16 only
  reference-apps/      Legacy reference only — not runtime
```

The frontend was split out of the former single `web/` SPA. Documents in this suite that still say `web/` describe the same code, now living in `levelup-client/` (student pages) or `levelup-admin/` (admin pages).

## Document quality rules

- Exhaustive and implementation-oriented.
- No invented behavior.
- Cross-reference feature ↔ API ↔ DB ↔ UI ↔ verification checklist.
- Analytics events: **Not implemented in current project** unless a specific file emits them (none found).
