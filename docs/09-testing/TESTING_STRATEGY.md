# Testing Strategy

Sources: `api/package.json`, `web/package.json`, `api/src/lib/scoring/**/*.test.ts`, repository search for test runners / CI.

Related: [TEST_CASES.md](./TEST_CASES.md) · [CRITICAL_PATHS.md](./CRITICAL_PATHS.md) · [QA_CHECKLIST.md](./QA_CHECKLIST.md) · [../10-devops/CI_CD.md](../10-devops/CI_CD.md)

---

## 1. Current state (as implemented)

| Layer | Status |
|-------|--------|
| Automated unit tests (API) | **Partial** — Node.js built-in test runner on scoring modules only |
| Automated unit/integration tests (Web) | **Not implemented in current project.** |
| E2E (Playwright/Cypress/etc.) | **Not implemented in current project.** |
| API route / HTTP integration tests | **Not implemented in current project.** |
| CI pipeline running tests | **Not implemented in current project.** (no `.github/workflows`) |
| Coverage tooling | **Not implemented in current project.** |

There is no Vitest, Jest, Mocha, Testing Library, Playwright, Cypress, or Supertest dependency in `api/package.json` or `web/package.json`.

---

## 2. What is automated today

### Command

From `api/`:

```bash
npm test
```

Expands to (`api/package.json`):

```text
node --import tsx --test src/lib/scoring/**/*.test.ts
```

- Runner: Node.js native `node:test` + `node:assert/strict`
- Loader: `tsx` (TypeScript)
- Scope: files matching `api/src/lib/scoring/**/*.test.ts` only

### Files under test

| File | Module under test | Focus |
|------|-------------------|-------|
| `text-normalize.test.ts` | `text-normalize.ts` | `normalizeText`, `normalizeTextCompact` |
| `text-heuristic.test.ts` | `text-heuristic.ts` | `scoreTextHeuristic` short-circuit vs defer |
| `subjective-pipeline.test.ts` | `subjective-pipeline.ts` | `gradeSubjectiveAnswer` heuristic / AI / review gates |

### Explicitly not covered by `npm test`

- Express routes (`api/src/modules/**/routes.ts`)
- Middleware, JWT, sessions, rate limits
- Attempt lifecycle / sweeper
- Objective scoring (`objective.ts`) — no dedicated `*.test.ts` found
- OpenRouter HTTP client (mocked only inside pipeline tests via injected `gradeWithAi`)
- Prisma / DB
- Entire `web/` SPA

---

## 3. Recommended strategy for LevelUP-2 (parity + expansion)

This section is a rebuild blueprint. It does **not** claim these suites exist today.

### Pyramid

1. **Unit (fast, no DB)** — scoring, registration-id, text normalize, pure helpers, Zod schemas where extracted.
2. **Integration (API + Postgres test DB)** — auth sessions, attempt start/discard/answer/submit, publish window, reports prune, import upserts.
3. **UI / component** — login guards, quiz discard-on-reload, admin forms validation (optional; not present today).
4. **Manual / exploratory QA** — use [QA_CHECKLIST.md](./QA_CHECKLIST.md) and [CRITICAL_PATHS.md](./CRITICAL_PATHS.md); primary quality gate in current project.
5. **E2E smoke** — optional later; **Not implemented in current project.**

### Critical automated targets (rebuild)

| Priority | Area | Why |
|----------|------|-----|
| P0 | Subjective pipeline + heuristics | Already the only suite; keep and extend |
| P0 | Attempt discard vs auto-submit on expiry | Core product rule (README + attempts) |
| P0 | Single-session force-login | Auth correctness |
| P1 | Assessment window + sequential subjects | Student access |
| P1 | Objective scoring | Parity with subjective coverage |
| P1 | Reports export / review score | Admin trust path |
| P2 | Import CSV/XLSX | Data integrity |
| P2 | Rate limits / error codes | Security hygiene |

### Environments

| Env | Use |
|-----|-----|
| Local Docker Postgres | Dev + manual QA (`docker compose up -d db`) |
| Seeded demo data | `npm run prisma:seed` — admin + REG5001… |
| Production | Manual smoke after deploy ([../10-devops/DEPLOYMENT.md](../10-devops/DEPLOYMENT.md)) |

OpenRouter: optional for AI grading QA; without key, heuristic + review-queue behavior must still be verified ([HOW-TO-RUN.md](../../HOW-TO-RUN.md)).

---

## 4. Manual testing role

Until integration/E2E exist, **manual QA is the authoritative gate** for features outside scoring. Follow:

1. [CRITICAL_PATHS.md](./CRITICAL_PATHS.md) — must-pass flows before release
2. [QA_CHECKLIST.md](./QA_CHECKLIST.md) — broader regression
3. [../11-rebuild-guide/CLONE_VERIFICATION.md](../11-rebuild-guide/CLONE_VERIFICATION.md) — feature-by-feature parity

---

## 5. Test data

| Source | Purpose |
|--------|---------|
| `api/prisma/seed.ts` | Demo school, grades 5–8, admin, students REG5001+, assessments, questions |
| Sample CSV/XLSX endpoints | Student/question import templates (`/api/students/samples/*`, `/api/questions/samples/*`) |
| Factory fixtures in test files | Hard-coded expected answers (e.g. `"Photosynthesis"`) in scoring tests |

Dedicated test database orchestration scripts: **Not implemented in current project.**

---

## 6. Non-goals (current codebase)

- Mutation testing, contract testing (Pact), visual regression, load/performance suites: **Not implemented in current project.**
- Frontend `npm test` script: **Not implemented in current project.** (`web` scripts: `dev`, `build`, `preview` only)

---

## 7. How to run what exists

```bash
# Prerequisites: Node 24+, dependencies installed in api/
cd api
npm test
```

No watch mode or coverage flags are defined in `package.json`.
