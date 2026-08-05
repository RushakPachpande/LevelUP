# Relationships

Foreign keys and relation semantics from `api/prisma/schema.prisma` and applied SQL in `api/prisma/migrations`.

Related: [ER_DIAGRAM.md](./ER_DIAGRAM.md) · [TABLE_DOCUMENTATION.md](./TABLE_DOCUMENTATION.md)

---

## 1. Prisma relation map

| Parent | Child | Prisma fields | onDelete (schema or migration) |
|--------|-------|---------------|--------------------------------|
| School | Grade | `grades` / `school` | RESTRICT (init) |
| School | Subject | `subjects` / `school` | RESTRICT |
| School | User | `users` / `school` | SET NULL (init users FK) |
| School | Student | `students` / `school` | RESTRICT |
| School | Question | `questions` / `school` | RESTRICT |
| School | Assessment | `assessments` / `school` | RESTRICT |
| School | Notification | `notifications` / `school` | RESTRICT |
| School | AuditLog | `auditLogs` / `school` | SET NULL |
| Grade | Student | `students` / `grade` | RESTRICT |
| Grade | Question | `questions` / `grade` | RESTRICT |
| Grade | Assessment | `assessments` / `grade` | RESTRICT |
| Subject | Question | `questions` / `subject` | RESTRICT |
| Subject | AssessmentSubject | `assessmentSubjects` / `subject` | RESTRICT |
| Subject | SubjectAttempt | `attempts` / `subject` | RESTRICT |
| Assessment | AssessmentSubject | `subjects` / `assessment` | **Cascade** (schema) |
| Assessment | SubjectAttempt | `attempts` / `assessment` | RESTRICT |
| Student | SubjectAttempt | `attempts` / `student` | RESTRICT |
| Student | AuthSession | `authSessions` / `student` | **Cascade** (schema) |
| User | AuthSession | `authSessions` / `user` | **Cascade** |
| User | TrustedDevice | `trustedDevices` / `user` | **Cascade** |
| User | AuditLog | `auditLogs` / `user` | SET NULL |
| SubjectAttempt | AttemptResponse | `responses` / `attempt` | **Cascade** |
| Question | AttemptResponse | `responses` / `question` | RESTRICT |

---

## 2. Cardinality notes

| Relationship | Cardinality | Enforced by |
|--------------|-------------|-------------|
| School → code | 1:1 unique | `@@unique` / unique index |
| Assessment ↔ Subject | M:N via AssessmentSubject | unique `(assessmentId, subjectId)` |
| Student × Assessment × Subject | at most one SubjectAttempt | unique `(studentId, assessmentId, subjectId)` |
| Attempt × Question | at most one AttemptResponse | unique `(attemptId, questionId)` |
| AuthSession ↔ User/Student | many sessions over time; login revokes prior | application logic |

---

## 3. Application-level relationships (no FK)

| Link | How used |
|------|----------|
| `Notification.targetId` → User.id or Student.id | Filtered by `targetType` in routes |
| `Question.createdById` | Stored optionally; no join in schema |
| `AttemptResponse.scoredById` | Set on manual review path |
| `SubjectAttempt.schoolId` | Copied at create for school-scoped queries/indexes |
| `AuthSession.replacedById` | Points at next session id; **not** a Prisma `@relation` |

---

## 4. Cascading delete behaviors that matter at runtime

| Action | Effect |
|--------|--------|
| Delete `SubjectAttempt` (discard incomplete) | Cascades to `AttemptResponse` |
| Delete assessment subjects on assessment patch | `assessmentSubject.deleteMany` then recreate |
| Delete User / Student | Cascades auth sessions (and trusted devices for user) |
| `POST /api/reports/prune` | Explicit `deleteMany` responses then attempts; resets student status |

Deleting a `Question` that still has responses: FK RESTRICT — delete will fail at DB unless responses removed first. Admin question delete in `questions/routes.ts` calls `prisma.question.delete` without cascading responses in app code.

---

## 5. Integrity rules enforced in application code

| Rule | Where |
|------|-------|
| Previous subject must be submitted before next start | `attempts/routes.ts` `POST /start` |
| Assessment must be published + in window for student access | `assessment-access.ts` |
| Student grade must match assessment grade | checked on start |
| Admin cannot deactivate self | `users/routes.ts` |
| Refresh reuse revokes family | `auth-sessions.ts` |
