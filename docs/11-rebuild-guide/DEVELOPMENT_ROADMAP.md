# Development Roadmap

Phased rebuild plan with dependencies, critical path, complexity, and risk. Aligns with [IMPLEMENTATION_ORDER.md](./IMPLEMENTATION_ORDER.md). Behaviour contracts: [../01-product/BUSINESS_RULES.md](../01-product/BUSINESS_RULES.md), root `README.md` assessment rules.

---

## Critical path (longest dependency chain)

```text
DB → Auth → Settings → Students → Questions → Assessments
  → Attempts → Scoring → Reports → (Admin UI) → Deploy smoke
```

Student UI joins after Attempts; Frontend shell after Auth. Notifications and Users can lag slightly but must finish before full Admin UI parity.

Anything that blocks **Attempts + discard/auto-submit** blocks product parity.

---

## Phase roadmap

### Phase A — Foundation

| Item | Detail |
|------|--------|
| **Scope** | Repo layout (`api/`, `web/`), Compose Postgres, Prisma schema/migrations, env Zod, Express app shell (`helmet`, CORS, rate limits), health, seed |
| **Depends on** | Node 24, Docker |
| **Complexity** | Medium (schema breadth) |
| **Risk** | Medium — wrong uniqueness/FKs cascade everywhere |
| **Exit** | Migrate + seed; `/health` |

### Phase B — Identity & catalog

| Item | Detail |
|------|--------|
| **Scope** | Auth (student/admin/TOTP/TD/sessions), Settings grades/subjects, Students CRUD/import |
| **Depends on** | Phase A |
| **Complexity** | High (session rotation, force-login, TOTP) |
| **Risk** | High — session bugs = security/UX failures |
| **Exit** | Seed admin/student login; roster import |

### Phase C — Exam content

| Item | Detail |
|------|--------|
| **Scope** | Questions bank + images + import; Assessments lifecycle publish/close; assessment-access window rules |
| **Depends on** | Phase B |
| **Complexity** | Medium–High (import edge cases, storage) |
| **Risk** | Medium — empty bank breaks attempts |
| **Exit** | Published assessment with questions |

### Phase D — Attempt engine (parity core)

| Item | Detail |
|------|--------|
| **Scope** | Start/discard/current/answer/submit; sequential subjects; sweeper; finalize; notifications hooks for submit |
| **Depends on** | Phase C |
| **Complexity** | **Very high** |
| **Risk** | **Critical** — discard vs auto-submit, single-process sweeper, forward-only |
| **Exit** | [../09-testing/CRITICAL_PATHS.md](../09-testing/CRITICAL_PATHS.md) CP-3, CP-4, CP-5 |

### Phase E — Scoring & reporting

| Item | Detail |
|------|--------|
| **Scope** | Objective + subjective pipeline + OpenRouter optional; review queue; reports dashboard/list/export/prune; keep `npm test` scoring |
| **Depends on** | Phase D |
| **Complexity** | High (AI gates, Excel stream, prune safety) |
| **Risk** | High — wrong score priority; export timeouts in prod |
| **Exit** | CP-6, CP-7; `cd api && npm test` |

### Phase F — Admin users & notifications

| Item | Detail |
|------|--------|
| **Scope** | Users CRUD/password/avatar; notification API + creators complete; AuditLog UI still optional (absent today) |
| **Depends on** | Phase B (+ storage); event producers from C–E |
| **Complexity** | Medium |
| **Risk** | Low–Medium |
| **Exit** | Multi-admin; bell unread counts |

### Phase G — Frontend

| Item | Detail |
|------|--------|
| **Scope** | Shell (router, auth, theme, api client) → Student UI → Admin UI (nested questions, reports, settings security) |
| **Depends on** | Matching APIs from B–F |
| **Complexity** | High (quiz discard UX, lazy routes) |
| **Risk** | Medium — UI must not invent resume/heartbeat |
| **Exit** | Full SPA journeys; QA checklist sections C–I |

### Phase H — Deploy & hardening

| Item | Detail |
|------|--------|
| **Scope** | nginx/systemd samples, production env, migrate deploy, upload permissions, export timeouts, backups |
| **Depends on** | Phase G builds |
| **Complexity** | Medium |
| **Risk** | Medium (CORS/cookies/TLS) |
| **Exit** | CP-9; [../10-devops/DEPLOYMENT.md](../10-devops/DEPLOYMENT.md) verify list |

### Phase I — Quality tooling (net-new)

| Item | Detail |
|------|--------|
| **Scope** | Expand beyond scoring unit tests; optional CI ([../10-devops/CI_CD.md](../10-devops/CI_CD.md)); integration tests for attempts |
| **Depends on** | Stable APIs |
| **Complexity** | Medium |
| **Risk** | Low for parity (absent in current project) |
| **Exit** | CI runs test+build — **Not implemented in current project** baseline |

---

## Complexity & risk matrix

| Area | Complexity | Risk if wrong | Notes |
|------|------------|---------------|-------|
| Prisma schema / migrations | Med | High | Immutable migrations rule |
| Auth sessions / TOTP | High | Critical | Refresh reuse, force-login |
| Attempt lifecycle | Very high | Critical | Product differentiator vs archive docs |
| Subjective scoring | High | High | Cost + review queue |
| Reports export | Med | Med | nginx 600s; server timeouts |
| Student/question import | Med | Med | Upsert correctness |
| Frontend quiz UX | High | High | Must match discard semantics |
| Theme / chrome | Low | Low | |
| Analytics / email / payments | — | — | **Not implemented** — skip for parity |
| Multi-instance API | — | Critical if attempted | Sweeper not multi-instance safe |

---

## Suggested calendar (indicative)

Not a commitment from the current repo — planning aid only.

| Week band | Focus |
|-----------|--------|
| 1 | Phase A–B |
| 2 | Phase C |
| 3–4 | Phase D (buffer for edge cases) |
| 5 | Phase E |
| 6 | Phase F + G shell + student UI |
| 7 | Admin UI |
| 8 | Phase H + clone verification |

---

## Out of scope for behavioural parity

Do **not** require for clone acceptance (absent today):

- Product analytics SDKs ([../07-integrations/ANALYTICS.md](../07-integrations/ANALYTICS.md))
- Email / SMS / push ([../07-integrations/EMAILS.md](../07-integrations/EMAILS.md))
- Payments
- Working S3 provider (stub only)
- GitHub Actions CI
- Heartbeat / pause / tab tracking / restart quotas (archive only)
- Multi-school tenancy UI
- Assessment DELETE
- Student notification bell UI

---

## Tracking

Use [MILESTONES.md](./MILESTONES.md) for exit criteria and [REBUILD_CHECKLIST.md](./REBUILD_CHECKLIST.md) / [CLONE_VERIFICATION.md](./CLONE_VERIFICATION.md) for sign-off.
