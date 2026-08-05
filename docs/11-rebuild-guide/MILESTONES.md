# Milestones

Exit criteria for LevelUP-2 rebuild phases. Map to [DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md) and [IMPLEMENTATION_ORDER.md](./IMPLEMENTATION_ORDER.md).

---

## M0 — Blueprint ready

| Criterion | Done when |
|-----------|-----------|
| Docs suite indexed | [../README.md](../README.md) usable |
| Non-negotiable attempt rules recorded | Root `README.md` + business rules |
| Archive demoted | `_archive/` not treated as runtime truth |

---

## M1 — Data & API skeleton

| Criterion | Done when |
|-----------|-----------|
| Postgres via Compose | `docker compose up -d db` healthy |
| Schema migrated | `prisma migrate` applies cleanly |
| Seed loads | Admin + REG5001… login credentials exist |
| Health | `GET /health` OK |
| Env validation | Missing `DATABASE_URL` / `JWT_SECRET` fails fast |

---

## M2 — Auth & school catalog

| Criterion | Done when |
|-----------|-----------|
| Student + admin login | APIs + cookies as documented |
| Force-login / session kick | 409 then force works |
| TOTP + trusted devices | Optional MFA path |
| Grades/subjects | Admin settings APIs |
| Students CRUD + import | Upsert by registration ID |

**QA:** Checklist section C + roster items.

---

## M3 — Content & assessments

| Criterion | Done when |
|-----------|-----------|
| Questions CRUD/import/images | Local `UPLOAD_DIR` |
| Assessment draft→publish↔close | Notifications to acting admin |
| Student access window | `NO_ASSESSMENT` / not started / ended codes |

---

## M4 — Attempt engine (gate)

| Criterion | Done when |
|-----------|-----------|
| Multi-assessment dashboard | Student APIs |
| Sequential subjects | Locks enforced |
| Discard on leave/reload | No resume |
| Auto-submit on deadline | On-request + ~15s sweeper |
| Forward-only answers | Duplicate answer rejected |
| Single-process note documented | Deploy assumes one API |

**Must pass:** CP-3, CP-4, CP-5 in [../09-testing/CRITICAL_PATHS.md](../09-testing/CRITICAL_PATHS.md).

---

## M5 — Scoring & reports

| Criterion | Done when |
|-----------|-----------|
| Objective + subjective pipeline | Heuristic / AI / review gates |
| `npm test` in api | Scoring suite green |
| Review queue + manual score | Admin |
| Reports list/dashboard/export/prune | Export streams XLSX |
| Score finalize priority | manual → ai → isCorrect |

**Must pass:** CP-6, CP-7.

---

## M6 — Users, notifications, full API surface

| Criterion | Done when |
|-----------|-----------|
| Admin users + avatar + passwords | Session bump on reset |
| Notifications API + bell data | Last 50 + unread |
| All routes in API reference | [../04-backend/API_REFERENCE.md](../04-backend/API_REFERENCE.md) parity |

---

## M7 — Frontend parity

| Criterion | Done when |
|-----------|-----------|
| Route table matches | [../03-frontend/ROUTING.md](../03-frontend/ROUTING.md) |
| Student journeys | Login → quiz → complete |
| Admin journeys | Students, assessments, nested questions, reports, settings, users |
| Theme + layout chrome | localStorage theme |
| No invented resume/heartbeat UI | Against archive |

**Must pass:** QA checklist D–I via UI.

---

## M8 — Production deploy

| Criterion | Done when |
|-----------|-----------|
| systemd API | Restarts; binds `127.0.0.1` |
| nginx SPA + API | TLS; export 600s location |
| CORS + secure cookies | Production login refresh works |
| Uploads survive restart | Disk ownership OK |
| Backup procedure known | DB + uploads |

**Must pass:** CP-9.

---

## M9 — Clone accepted

| Criterion | Done when |
|-----------|-----------|
| [CLONE_VERIFICATION.md](./CLONE_VERIFICATION.md) | All major features signed |
| [REBUILD_CHECKLIST.md](./REBUILD_CHECKLIST.md) | Complete |
| Absences documented | Analytics/email/CI/etc. not falsely claimed |

---

## Milestone dependency graph

```text
M0 → M1 → M2 → M3 → M4 → M5 → M6 → M7 → M8 → M9
                 └────────────┘
              (M6 users/notif can start after M2;
               must finish before M7 admin bell/users)
```

---

## Definition of done (global)

A rebuild milestone is done only if:

1. Behaviour matches current source docs (not `_archive/` timer/heartbeat designs).  
2. Absent capabilities are labeled **Not implemented in current project.** where still absent.  
3. No silent multi-instance sweeper deployment without redesign.
