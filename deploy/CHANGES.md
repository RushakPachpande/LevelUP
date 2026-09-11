## 2026-09-11 — Admin delete subject attempt (re-attempt)

**Apps affected:** api, levelup-admin

### Steps
1. Pull latest code on VPS: `git pull`
2. In `api/`: `npm ci` (if deps changed) then restart API: `pm2 restart api` (or `systemctl restart pgdm-api`)
3. In `levelup-admin/`: `npm ci && npm run build` → re-serve admin build

### Notes
- No Prisma migration.
- New endpoints: `GET /api/reports/assessment-attempts`, `DELETE /api/reports/attempts/:attemptId` (admin + password).
- Admin UI: Assessment detail → Responses; Reports student detail → Delete per subject attempt.

---

## 2026-09-01 — Admin & assessment improvements (scoped questions, quiz navigation, password deletes)

**Apps affected:** api, levelup-admin, levelup-client

### Steps
1. Pull latest code on VPS: `git pull`
2. In `api/`: `npm ci`
3. Run migration: `npx prisma migrate deploy`
4. Restart API service: `pm2 restart api` (or `systemctl restart pgdm-api`)
5. In `levelup-admin/`: `npm ci && npm run build` → re-serve admin build
6. In `levelup-client/`: `npm ci && npm run build` → re-serve student build

### Notes
- Migration `20260901102152_add_assessment_scoping_and_allow_previous` adds `questions.assessment_id`, `passages.assessment_id`, and `assessments.allow_previous`.
- Legacy questions with `assessment_id = NULL` remain shared across assessments until re-imported per assessment.
- Destructive admin actions now require the acting admin's password (delete/deactivate endpoints).

---
