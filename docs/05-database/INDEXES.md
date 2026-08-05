# Indexes

All indexes declared in current `api/prisma/schema.prisma` (and created by migrations). Primary keys are listed; unique constraints create unique indexes in PostgreSQL.

Related: [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) · [MIGRATIONS.md](./MIGRATIONS.md)

---

## 1. Primary keys

Every mapped table has `id` TEXT PK (`*_pkey`).

---

## 2. Unique indexes / constraints

| Table | Columns | Prisma |
|-------|---------|--------|
| schools | code | `@unique` |
| grades | school_id, level | `@@unique([schoolId, level])` |
| grades | school_id, label | `@@unique([schoolId, label])` |
| subjects | school_id, code | `@@unique([schoolId, code])` |
| subjects | school_id, name | `@@unique([schoolId, name])` |
| users | email | `@unique` |
| auth_sessions | refresh_token_hash | `@unique` |
| trusted_devices | token_hash | `@unique` |
| students | school_id, registration_id | `@@unique` |
| assessment_subjects | assessment_id, subject_id | `@@unique` |
| subject_attempts | student_id, assessment_id, subject_id | `@@unique` |
| attempt_responses | attempt_id, question_id | `@@unique` |

---

## 3. Non-unique indexes

| Table | Columns | Prisma |
|-------|---------|--------|
| grades | school_id, sort_order | `@@index` |
| subjects | school_id, sort_order | `@@index` |
| users | school_id | `@@index` |
| auth_sessions | user_id | `@@index` |
| auth_sessions | student_id | `@@index` |
| auth_sessions | family_id | `@@index` |
| trusted_devices | user_id | `@@index` |
| students | school_id, grade_id | `@@index` |
| students | school_id, name | `@@index` |
| students | school_id, school_name | `@@index` |
| questions | school_id, grade_id, subject_id, status | `@@index` |
| assessments | school_id, grade_id, status | `@@index` |
| subject_attempts | school_id, status | `@@index` |
| subject_attempts | assessment_id, subject_id | `@@index` |
| attempt_responses | question_id | `@@index` |
| notifications | target_type, target_id, read_at | `@@index` |
| notifications | school_id, created_at | `@@index` |
| audit_logs | school_id, created_at | `@@index` |

---

## 4. Indexes removed by later migrations

| Index / table | Removed when |
|---------------|--------------|
| Indexes on `subject_attempt_restarts` | table dropped in `20260805020000_simplify_attempt_session` |

---

## 5. Query patterns these indexes support (from code)

| Index | Call sites |
|-------|------------|
| students (school, registration) unique | student login lookup / import upsert |
| questions (school, grade, subject, status) | attempt start question pool |
| subject_attempts (school, status) | sweeper / reports counts |
| auth_sessions refresh_token_hash unique | refresh rotation |
| auth_sessions family_id | reuse revoke |
| notifications (target_*, read_at) | inbox list |
| assessments (school, grade, status) | admin lists / student active window filters |

---

## 6. Not implemented

| Feature | Status |
|---------|--------|
| GIN/GiST / full-text indexes | Not implemented in current project |
| Partial indexes | Not implemented in current project |
| Explicit covering indexes beyond Prisma `@@index` | Not implemented in current project |
