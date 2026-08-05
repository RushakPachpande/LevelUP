# Migrations

Append-only history under `api/prisma/migrations/`. Policy: never edit applied migrations (`.cursor/rules/immutable-migrations.mdc`, `HOW-TO-RUN.md`).

Related: [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) · [INDEXES.md](./INDEXES.md)

---

## 1. Tooling

| Command | Script / usage |
|---------|----------------|
| Create/apply (dev) | `npm run prisma:migrate` → `prisma migrate dev` (`api/`) |
| Apply (prod) | `npm run prisma:deploy` → `prisma migrate deploy` |
| Reset (dev) | `npm run db:reset` → `prisma migrate reset --force` |
| Lock | `migration_lock.toml` provider `postgresql` |

Seed after migrate: `npm run prisma:seed` / Prisma seed config in `api/package.json`.

---

## 2. Migration catalog (chronological)

| Folder | Purpose (from SQL) |
|--------|---------------------|
| `20260803174948_init` | Create all initial enums/tables/indexes/FKs. Role was `platform_admin` \| `school_admin`. AttemptStatus without paused/voided. Included `Difficulty` + `questions.difficulty`. |
| `20260804000000_user_last_login_at` | Add `users.last_login_at`. |
| `20260804010000_grade_subject_unique_names` | Unique `(school_id, label)` on grades; unique `(school_id, name)` on subjects. |
| `20260804020000_role_admin_avatar` | Collapse Role enum to `admin`; add `users.avatar_url`. |
| `20260804030000_totp_pending_secret` | Add `users.totp_pending_secret`. |
| `20260804040000_attempt_pause_tab_switch` | Add `paused_at`, `remaining_ms`, `tab_switch_count` on `subject_attempts`. |
| `20260804050000_auth_sessions_trusted_devices` | Create `auth_sessions` + `trusted_devices` + indexes/FKs. |
| `20260804060000_timer_restarts` | Add `assessments.max_restarts`; create `subject_attempt_restarts`. |
| `20260804070000_attempt_heartbeat_status` | Add AttemptStatus values `paused`, `voided`; add `last_heartbeat`. |
| `20260805010000_drop_question_difficulty` | Drop `questions.difficulty`; drop `Difficulty` enum. |
| `20260805020000_simplify_attempt_session` | Delete paused attempts/responses; drop `subject_attempt_restarts`; drop `max_restarts`; drop pause/heartbeat/tab columns. |
| `20260805120000_student_school_name` | Add `students.school_name` + index `(school_id, school_name)`. |

---

## 3. Detail notes

### init

Created tables: schools, grades, subjects, users, students, questions, assessments, assessment_subjects, subject_attempts, attempt_responses, notifications, audit_logs — with indexes/FKs matching early schema.

### role collapse

`USING` maps any old role text including `platform_admin` / `school_admin` / `admin` → `admin`.

### simplify_attempt_session

Explicitly removes incomplete `paused` rows before dropping pause-related columns. Enum values `paused` / `voided` / `not_started` remain on `AttemptStatus` in current Prisma schema even though pause columns are gone.

### Historical tables no longer in schema

- `subject_attempt_restarts` — dropped
- Columns on attempts: `paused_at`, `remaining_ms`, `tab_switch_count`, `last_heartbeat` — dropped
- `assessments.max_restarts` — dropped
- `Difficulty` — dropped

---

## 4. How to add a schema change

From `api/`:

1. Edit `prisma/schema.prisma`.
2. `npx prisma migrate dev --name <descriptive_name>`.
3. Do **not** edit prior `migration.sql` files.

---

## 5. Not present

| Practice | Status |
|----------|--------|
| Squash/reset of production history | Not implemented in current project (forbidden by policy) |
| Hand-edited applied SQL | Forbidden |
| Separate expand/contract migration tooling | Not implemented in current project |
