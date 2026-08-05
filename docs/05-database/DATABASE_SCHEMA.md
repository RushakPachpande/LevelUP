# Database Schema

Authoritative schema source: `api/prisma/schema.prisma` (provider PostgreSQL, `DATABASE_URL`). This document summarizes enums, models, constraints, and runtime read/write ownership from `api/src` + `prisma/seed.ts`.

Related: [ER_DIAGRAM.md](./ER_DIAGRAM.md) · [TABLE_DOCUMENTATION.md](./TABLE_DOCUMENTATION.md) · [RELATIONSHIPS.md](./RELATIONSHIPS.md) · [MIGRATIONS.md](./MIGRATIONS.md) · [INDEXES.md](./INDEXES.md)

---

## 1. Datasource & generator

```prisma
generator client { provider = "prisma-client-js" }
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

---

## 2. Enums

| Enum | Values | Notes |
|------|--------|-------|
| `Role` | `admin` | Only DB role for `User`. Students are not `User` rows. |
| `QuestionType` | `single_mcq`, `multiple_mcq`, `true_false`, `numerical`, `short_text`, `long_text`, `image_mcq`, `image_selection` | |
| `QuestionStatus` | `active`, `inactive` | Default `active` |
| `AssessmentStatus` | `draft`, `published`, `closed` | Default `draft` |
| `AttemptStatus` | `not_started`, `in_progress`, `paused`, `voided`, `submitted`, `auto_submitted` | Default on model: `in_progress`. See usage note below. |
| `StudentAssessmentStatus` | `not_started`, `in_progress`, `completed` | On `Student.status` |
| `NotificationTargetType` | `user`, `student` | |

### AttemptStatus usage (verified in `api/src`)

| Value | Created/updated in src? |
|-------|-------------------------|
| `in_progress` | Yes — attempt start |
| `submitted` / `auto_submitted` | Yes — `finalizeAttempt` |
| `paused` | No writes; still checked in guards (`attempt-lifecycle.ts`, `attempts/routes.ts`) |
| `voided` | No references in `api/src` |
| `not_started` | Not used for `SubjectAttempt` writes; `Student.status` reset uses `not_started` in `reports/routes.ts` prune |

---

## 3. Models (summary)

| Model | Table | Purpose |
|-------|-------|---------|
| `School` | `schools` | Tenant root |
| `Grade` | `grades` | Per-school grade levels |
| `Subject` | `subjects` | Per-school subjects |
| `User` | `users` | Admin accounts |
| `AuthSession` | `auth_sessions` | Refresh sessions (admin or student) |
| `TrustedDevice` | `trusted_devices` | Admin MFA remember-device |
| `Student` | `students` | Student roster / login identity |
| `Question` | `questions` | Question bank |
| `Assessment` | `assessments` | Assessment definitions |
| `AssessmentSubject` | `assessment_subjects` | Assessment ↔ subject join + order/timer |
| `SubjectAttempt` | `subject_attempts` | One attempt per student/assessment/subject |
| `AttemptResponse` | `attempt_responses` | Per-question answers/scores |
| `Notification` | `notifications` | In-app notifications |
| `AuditLog` | `audit_logs` | Schema only — **no writers in `api/src/`** |

---

## 4. Column reference (compact)

Full column docs: [TABLE_DOCUMENTATION.md](./TABLE_DOCUMENTATION.md). Key uniqueness:

| Model | Unique constraints |
|-------|-------------------|
| School | `code` |
| Grade | `(schoolId, level)`, `(schoolId, label)` |
| Subject | `(schoolId, code)`, `(schoolId, name)` |
| User | `email` |
| AuthSession | `refreshTokenHash` |
| TrustedDevice | `tokenHash` |
| Student | `(schoolId, registrationId)` |
| AssessmentSubject | `(assessmentId, subjectId)` |
| SubjectAttempt | `(studentId, assessmentId, subjectId)` |
| AttemptResponse | `(attemptId, questionId)` |

---

## 5. JSON / array fields

| Field | Type | Typical content (as used in code) |
|-------|------|-----------------------------------|
| `Question.content` | `Json` | Stem, options, images metadata |
| `Question.correctAnswer` | `Json?` | Expected answer payload |
| `Question.tags` | `String[]` | Default `[]` |
| `SubjectAttempt.questionOrder` | `String[]` | Question IDs |
| `SubjectAttempt.optionOrders` | `Json?` | Map questionId → option order |
| `AttemptResponse.answer` | `Json?` | Student answer |
| `Notification.payload` | `Json?` | Extra context |
| `AuditLog.meta` | `Json?` | Unused by writers |

---

## 6. Notable column naming quirks

| Prisma field | DB column | Source |
|--------------|-----------|--------|
| Most fields | snake_case via `@map` | schema |
| `SubjectAttempt.maxScore` | **`maxScore`** (no `@map`) | init migration + schema |

---

## 7. Seed data (`prisma/seed.ts`)

Creates: one school, grades 5–8, subjects, admin `admin@levelup.local`, students `REG{grade}00{n}`, questions, published assessments. Demo credentials documented in `HOW-TO-RUN.md`.

---

## 8. Absent database features

| Feature | Status |
|---------|--------|
| Soft deletes (deletedAt) | Not implemented in current project (hard delete on some entities) |
| Row-level security | Not implemented in current project |
| Full-text search indexes | Not implemented in current project |
| Partitioning | Not implemented in current project |
| Writers for `AuditLog` | Not implemented in current project |
