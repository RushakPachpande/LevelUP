# Table Documentation

Per-model documentation from `api/prisma/schema.prisma`. Read/write ownership from `api/src` and `api/prisma/seed.ts`. FK delete rules from schema / applied migrations.

Related: [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) · [RELATIONSHIPS.md](./RELATIONSHIPS.md) · [INDEXES.md](./INDEXES.md)

---

## Conventions

- **PK**: UUID string `@default(uuid())` unless noted.
- **Timestamps**: `createdAt` `@default(now())`; `updatedAt` `@updatedAt` where present.
- **Writers: none in src** means no `prisma.<model>.create/update/delete*` under `api/src/` (seed may still write).

---

## 1. `schools` ← model `School`

**Purpose:** Tenant root for grades, subjects, users, students, questions, assessments, notifications, audit logs.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| name | name | String | NO | — | |
| code | code | String | NO | — | UNIQUE |
| is_active | isActive | Boolean | NO | true | |
| created_at | createdAt | DateTime | NO | now() | |
| updated_at | updatedAt | DateTime | NO | @updatedAt | |

**Indexes:** unique on `code`.

**Reads:** `default-school.ts`, seed, auth (include school on student), many school-scoped queries.

**Writes:** `prisma/seed.ts`. No school CRUD routes in `api/src`.

---

## 2. `grades` ← model `Grade`

**Purpose:** Ordered grade levels per school.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| school_id | schoolId | String | NO | — | FK → schools |
| label | label | String | NO | — | UNIQUE(school_id, label) |
| level | level | Int | NO | — | UNIQUE(school_id, level) |
| sort_order | sortOrder | Int | NO | — | |
| is_active | isActive | Boolean | NO | true | |
| created_at / updated_at | … | DateTime | NO | now / updatedAt | |

**Indexes:** `(school_id, sort_order)`; uniques above.

**FK:** `school` RESTRICT (init migration).

**Reads/Writes:** `modules/settings/routes.ts`; seed; referenced by students/questions/assessments.

---

## 3. `subjects` ← model `Subject`

**Purpose:** Subject catalog per school.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| school_id | schoolId | String | NO | — | FK → schools |
| code | code | String | NO | — | UNIQUE(school_id, code) |
| name | name | String | NO | — | UNIQUE(school_id, name) |
| sort_order | sortOrder | Int | NO | — | |
| is_active | isActive | Boolean | NO | true | |
| created_at / updated_at | … | DateTime | NO | | |

**Indexes:** `(school_id, sort_order)`; uniques above.

**Reads/Writes:** `settings/routes.ts`; seed; assessment subjects; attempts; questions; reports.

---

## 4. `users` ← model `User`

**Purpose:** Admin accounts (Prisma `Role.admin` only).

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| email | email | String | NO | — | UNIQUE |
| password_hash | passwordHash | String | NO | — | |
| name | name | String | NO | — | |
| role | role | Role | NO | admin | enum `admin` only |
| school_id | schoolId | String | YES | — | FK → schools, indexed |
| avatar_url | avatarUrl | String | YES | — | |
| is_active | isActive | Boolean | NO | true | |
| session_version | sessionVersion | Int | NO | 0 | single-session kick |
| last_login_at | lastLoginAt | DateTime | YES | — | |
| totp_secret | totpSecret | String | YES | — | |
| totp_pending_secret | totpPendingSecret | String | YES | — | |
| totp_enabled | totpEnabled | Boolean | NO | false | |
| created_at / updated_at | … | DateTime | NO | | |

**Reads:** auth, middleware, users, notifications fan-out, reports prune.

**Writes:** `auth/routes.ts` (login, TOTP, sessionVersion), `users/routes.ts` (CRUD, password, avatar), seed.

---

## 5. `auth_sessions` ← model `AuthSession`

**Purpose:** Refresh-token sessions for admin or student.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK; also JWT `sid` |
| user_id | userId | String | YES | — | FK → users CASCADE |
| student_id | studentId | String | YES | — | FK → students CASCADE |
| family_id | familyId | String | NO | — | indexed; rotation family |
| refresh_token_hash | refreshTokenHash | String | NO | — | UNIQUE |
| replaced_by_id | replacedById | String | YES | — | next session id |
| expires_at | expiresAt | DateTime | NO | — | idle expiry |
| revoked_at | revokedAt | DateTime | YES | — | |
| absolute_expires_at | absoluteExpiresAt | DateTime | NO | — | hard cap |
| last_used_at | lastUsedAt | DateTime | YES | — | |
| ip_address | ipAddress | String | YES | — | |
| user_agent | userAgent | String | YES | — | |
| label | label | String | YES | — | device label |
| created_at | createdAt | DateTime | NO | now() | |

**Reads/Writes:** `lib/auth-sessions.ts`, `middleware/auth.ts`, `auth/routes.ts`.

---

## 6. `trusted_devices` ← model `TrustedDevice`

**Purpose:** Skip TOTP for 24h when cookie matches.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| user_id | userId | String | NO | — | FK → users CASCADE |
| token_hash | tokenHash | String | NO | — | UNIQUE |
| label | label | String | NO | — | |
| user_agent | userAgent | String | YES | — | |
| ip_address | ipAddress | String | YES | — | |
| expires_at | expiresAt | DateTime | NO | — | |
| last_used_at | lastUsedAt | DateTime | YES | — | |
| revoked_at | revokedAt | DateTime | YES | — | |
| created_at | createdAt | DateTime | NO | now() | |

**Reads/Writes:** `auth-sessions.ts`, `auth/routes.ts` (login remember, list/revoke, disable TOTP).

---

## 7. `students` ← model `Student`

**Purpose:** Student identity (registration ID login); assessment rollup status.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| school_id | schoolId | String | NO | — | FK → schools |
| registration_id | registrationId | String | NO | — | UNIQUE(school_id, registration_id) |
| name | name | String | NO | — | |
| email | email | String | YES | — | |
| phone | phone | String | YES | — | |
| school_name | schoolName | String | YES | — | student’s school name label |
| grade_id | gradeId | String | NO | — | FK → grades |
| is_active | isActive | Boolean | NO | true | |
| status | status | StudentAssessmentStatus | NO | not_started | |
| session_version | sessionVersion | Int | NO | 0 | |
| last_login_at | lastLoginAt | DateTime | YES | — | |
| last_activity_at | lastActivityAt | DateTime | YES | — | |
| created_at / updated_at | … | DateTime | NO | | |

**Indexes:** `(school_id, grade_id)`, `(school_id, name)`, `(school_id, school_name)`.

**Reads/Writes:** auth login, students CRUD/import, attempts, reports, attempt-lifecycle completion, middleware.

---

## 8. `questions` ← model `Question`

**Purpose:** Question bank items.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| school_id | schoolId | String | NO | — | FK → schools |
| grade_id | gradeId | String | NO | — | FK → grades |
| subject_id | subjectId | String | NO | — | FK → subjects |
| type | type | QuestionType | NO | — | |
| content | content | Json | NO | — | |
| correct_answer | correctAnswer | Json | YES | — | |
| explanation | explanation | String | YES | — | |
| tags | tags | String[] | NO | [] | |
| status | status | QuestionStatus | NO | active | |
| created_by_id | createdById | String | YES | — | **no FK** in schema |
| created_at / updated_at | … | DateTime | NO | | |

**Indexes:** `(school_id, grade_id, subject_id, status)`.

**Reads/Writes:** `questions/routes.ts`, attempt start (active pool), scoring, reports export/review, seed.

---

## 9. `assessments` ← model `Assessment`

**Purpose:** Assessment configuration and lifecycle.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| school_id | schoolId | String | NO | — | FK → schools |
| name | name | String | NO | — | |
| grade_id | gradeId | String | NO | — | FK → grades |
| questions_per_subject | questionsPerSubject | Int | NO | 10 | |
| timer_minutes | timerMinutes | Int | NO | 60 | |
| warning_minutes | warningMinutes | Int | NO | 5 | |
| shuffle_questions | shuffleQuestions | Boolean | NO | true | |
| shuffle_options | shuffleOptions | Boolean | NO | true | |
| passing_score | passingScore | Float | NO | 40 | |
| show_scores_to_student | showScoresToStudent | Boolean | NO | false | |
| instructions | instructions | String | YES | — | |
| status | status | AssessmentStatus | NO | draft | |
| starts_at | startsAt | DateTime | YES | — | window |
| ends_at | endsAt | DateTime | YES | — | window |
| created_at / updated_at | … | DateTime | NO | | |

**Indexes:** `(school_id, grade_id, status)`.

**Reads/Writes:** `assessments/routes.ts` (CRUD, publish, close), `assessment-access.ts`, attempts, reports, seed.

---

## 10. `assessment_subjects` ← model `AssessmentSubject`

**Purpose:** Ordered subjects on an assessment; optional per-subject timer override.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| assessment_id | assessmentId | String | NO | — | FK → assessments **onDelete: Cascade** |
| subject_id | subjectId | String | NO | — | FK → subjects |
| sort_order | sortOrder | Int | NO | — | |
| timer_minutes | timerMinutes | Int | YES | — | override |
| created_at | createdAt | DateTime | NO | now() | |

**Unique:** `(assessment_id, subject_id)`.

**Reads/Writes:** assessments create/patch (deleteMany + createMany), attempt start/order, lifecycle completion check, reports.

---

## 11. `subject_attempts` ← model `SubjectAttempt`

**Purpose:** One running/completed attempt for a student on one subject of an assessment.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| school_id | schoolId | String | NO | — | **no FK** in schema (denormalized) |
| assessment_id | assessmentId | String | NO | — | FK → assessments |
| student_id | studentId | String | NO | — | FK → students |
| subject_id | subjectId | String | NO | — | FK → subjects |
| status | status | AttemptStatus | NO | in_progress | see enum usage |
| question_order | questionOrder | String[] | NO | — | |
| option_orders | optionOrders | Json | YES | — | |
| current_index | currentIndex | Int | NO | 0 | |
| started_at | startedAt | DateTime | NO | now() | |
| deadline_at | deadlineAt | DateTime | NO | — | wall clock |
| submitted_at | submittedAt | DateTime | YES | — | |
| score | score | Float | YES | — | |
| maxScore | maxScore | Float | YES | — | DB column name `maxScore` |
| auto_submitted | autoSubmitted | Boolean | NO | false | |
| unanswered_count | unansweredCount | Int | NO | 0 | |
| created_at / updated_at | … | DateTime | NO | | |

**Unique:** `(student_id, assessment_id, subject_id)`.

**Indexes:** `(school_id, status)`, `(assessment_id, subject_id)`.

**Reads/Writes:** `attempts/routes.ts`, `attempt-lifecycle.ts`, `attempt-sweeper.ts`, reports (+ prune deletes), review score update.

---

## 12. `attempt_responses` ← model `AttemptResponse`

**Purpose:** Per-question answer and scoring fields.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| attempt_id | attemptId | String | NO | — | FK → subject_attempts **Cascade** |
| question_id | questionId | String | NO | — | FK → questions |
| answer | answer | Json | YES | — | |
| is_correct | isCorrect | Boolean | YES | — | |
| needs_review | needsReview | Boolean | NO | false | |
| ai_score | aiScore | Float | YES | — | |
| ai_feedback | aiFeedback | String | YES | — | |
| manual_score | manualScore | Float | YES | — | |
| scored_by_id | scoredById | String | YES | — | **no FK** |
| time_spent_ms | timeSpentMs | Int | NO | 0 | |
| answered_at | answeredAt | DateTime | NO | now() | |
| browser | browser | String | YES | — | client meta |
| device | device | String | YES | — | |
| network_state | networkState | String | YES | — | |
| ip_address | ipAddress | String | YES | — | |
| created_at | createdAt | DateTime | NO | now() | |

**Unique:** `(attempt_id, question_id)`. **Index:** `question_id`.

**Reads/Writes:** attempts answer path; finalize scoring; reports review queue + manual score; prune deleteMany; cascade on attempt discard/delete.

---

## 13. `notifications` ← model `Notification`

**Purpose:** In-app notifications for users or students.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| school_id | schoolId | String | NO | — | FK → schools |
| target_type | targetType | NotificationTargetType | NO | — | user \| student |
| target_id | targetId | String | NO | — | polymorphic id |
| type | type | String | NO | — | e.g. assessment_*, security |
| title | title | String | NO | — | |
| body | body | String | YES | — | |
| payload | payload | Json | YES | — | |
| read_at | readAt | DateTime | YES | — | |
| created_at | createdAt | DateTime | NO | now() | |

**Indexes:** `(target_type, target_id, read_at)`, `(school_id, created_at)`.

**Writes:** `lib/notifications.ts`, auth TOTP enable, attempt start/finalize.

**Reads/Updates:** `notifications/routes.ts` (list, mark read).

---

## 14. `audit_logs` ← model `AuditLog`

**Purpose:** Intended audit trail.

| Column | Prisma | Type | Null | Default | Constraints |
|--------|--------|------|------|---------|-------------|
| id | id | String | NO | uuid() | PK |
| school_id | schoolId | String | YES | — | FK → schools SET NULL |
| user_id | userId | String | YES | — | FK → users SET NULL |
| action | action | String | NO | — | |
| entity_type | entityType | String | YES | — | |
| entity_id | entityId | String | YES | — | |
| meta | meta | Json | YES | — | |
| ip_address | ipAddress | String | YES | — | |
| created_at | createdAt | DateTime | NO | now() | |

**Indexes:** `(school_id, created_at)`.

**Reads in `api/src`:** none found.

**Writes in `api/src`:** **none found.** Seed does not create audit logs.

**Status:** Schema present; application writers **Not implemented in current project.**

---

## 15. Polymorphic / denormalized notes

| Pattern | Where |
|---------|-------|
| Notification target | `targetType` + `targetId` (no FK) |
| `Question.createdById` | optional string, no FK |
| `AttemptResponse.scoredById` | optional string, no FK |
| `SubjectAttempt.schoolId` | denormalized, no FK |
| `AuthSession` actor | `userId` XOR `studentId` by convention |
