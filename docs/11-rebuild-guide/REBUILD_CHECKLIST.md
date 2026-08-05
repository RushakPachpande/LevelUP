# Rebuild Checklist

Track LevelUP-2 implementation against the current project. Check when parity is verified in the new codebase. Cross-link: [CLONE_VERIFICATION.md](./CLONE_VERIFICATION.md) · [IMPLEMENTATION_ORDER.md](./IMPLEMENTATION_ORDER.md) · [../01-product/FEATURE_CATALOG.md](../01-product/FEATURE_CATALOG.md).

---

## 0. Process

- [ ] Read [../README.md](../README.md) non-negotiable rules
- [ ] Ignore heartbeat/resume/quota from `docs/_archive/**` for runtime parity
- [ ] Immutable migrations: append-only under `api/prisma/migrations/`
- [ ] Two apps: `api/` + `web/` (not monorepo workspaces)

---

## 1. Database

- [ ] Prisma models match [../05-database/DATABASE_SCHEMA.md](../05-database/DATABASE_SCHEMA.md)
- [ ] Unique `(studentId, assessmentId, subjectId)` on subject attempts
- [ ] Auth sessions + trusted devices + sessionVersion fields
- [ ] Seed produces demo admin/students/assessments
- [ ] Compose Postgres 16 (or equivalent `DATABASE_URL`)

---

## 2. Auth

- [ ] F01 Student REG login + `NO_ASSESSMENT` gate
- [ ] F02 Admin login + TOTP + trusted devices 24h
- [ ] F03 Force-login, refresh rotation, reuse revoke, logout keeps TD
- [ ] Rate limits: auth 20/min, API 120/min
- [ ] Access JWT in sessionStorage (`levelup.auth`) on web

---

## 3. Settings & roster

- [ ] F11 Grades/subjects GET/POST/PATCH (no DELETE)
- [ ] Level/code immutable on patch
- [ ] F08 Students CRUD + import + samples
- [ ] REG pattern on admin writes (not on student login)

---

## 4. Questions & assessments

- [ ] F10 Questions CRUD/import/upload-image + nested admin UI
- [ ] Local storage provider; S3 stub behaviour documented
- [ ] F09 Assessments create/patch/publish/close (no delete)
- [ ] Window + grade scoping for students

---

## 5. Attempts & scoring

- [ ] F04 Dashboard multi-assessment
- [ ] F05 Start/discard/current/answer/submit
- [ ] F06 Sweeper ~15s; wall-clock deadline; display-only client timer
- [ ] Discard on leave/reload; auto-submit on expiry
- [ ] Forward-only; no pause API
- [ ] F07 Objective + subjective pipeline + review + manual score
- [ ] `cd api && npm test` (or equivalent) for scoring

---

## 6. Reports, users, notifications

- [ ] F13 Dashboard/list/student/export/prune/review
- [ ] Export timeout headroom (API + nginx 600s location)
- [ ] F12 Users + avatar + password/reset
- [ ] F14 Notifications API + admin bell; no student bell (expected)
- [ ] AuditLog admin UI: **Not implemented in current project.** (optional later)

---

## 7. Frontend

- [ ] F15 Theme + admin shell
- [ ] Routes per [../03-frontend/ROUTING.md](../03-frontend/ROUTING.md)
- [ ] Lazy pages + Suspense fallback
- [ ] Client auth redirects (no central guard object)
- [ ] Quiz session discard helpers parity

---

## 8. Integrations (parity = know absences)

- [ ] OpenRouter optional for subjective AI
- [ ] Analytics SDK: absent
- [ ] Email/SMS/push: absent
- [ ] Payments: absent
- [ ] Working S3: absent (local only)

---

## 9. DevOps

- [ ] Local setup docs work ([../10-devops/LOCAL_SETUP.md](../10-devops/LOCAL_SETUP.md))
- [ ] Build process ([../10-devops/BUILD_PROCESS.md](../10-devops/BUILD_PROCESS.md))
- [ ] Production nginx + systemd ([../10-devops/DEPLOYMENT.md](../10-devops/DEPLOYMENT.md))
- [ ] CI: **Not implemented in current project.** — add only as net-new
- [ ] Single API process for sweeper

---

## 10. Verification sign-off

- [ ] [../09-testing/CRITICAL_PATHS.md](../09-testing/CRITICAL_PATHS.md) CP-1…CP-9
- [ ] [../09-testing/QA_CHECKLIST.md](../09-testing/QA_CHECKLIST.md)
- [ ] [CLONE_VERIFICATION.md](./CLONE_VERIFICATION.md) all features
- [ ] Root README assessment behaviour still accurate

| Field | Value |
|-------|-------|
| Rebuild repo / branch | |
| Verified by | |
| Date | |
| Notes | |
