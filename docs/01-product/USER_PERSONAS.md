# User Personas — LevelUP

> Derived from runtime roles and UX in `api/prisma/schema.prisma`, `api/src/middleware/auth.ts`, `web/src/**`.  
> Personas not represented in code are **Not implemented in current project.**

---

## Persona matrix

| Persona | Model | Auth | Primary surfaces |
|---------|-------|------|------------------|
| Student | `Student` | Registration ID → JWT `student` | `/login`, `/student/**` |
| School Admin | `User` (`role: admin`) | Email + password (+ TOTP / trusted device) → JWT `admin` | `/admin/**` |

**Not implemented in current project:** Teacher, Parent, Super-admin distinct from admin, multi-tenant portal user, anonymous public catalog browser.

---

## 1. Student

### Identity
- Row in `students` with unique `(schoolId, registrationId)`.
- Linked to `Grade` and `School`.
- Optional `email`, `phone`, `schoolName` (roster metadata; not used for login).
- Flags: `isActive`, aggregate `status` (`not_started` \| `in_progress` \| `completed`), `sessionVersion`.

### Goals (from implemented flows)
1. Sign in quickly on exam day.
2. See all assessments available for their grade.
3. Complete each subject round in order under a timer.
4. Know when a subject/assessment is done (completion pages + notifications API).

### Pain points addressed by product
- No password to remember (registration ID only).
- Clear sequential subject locking.
- Early leave does not leave a half-resume state — restart is fresh (discard).

### Constraints / behaviours
- Cannot access admin APIs (`requireStudent` / `requireAdmin`).
- Cannot start if no published in-window assessment (`NO_ASSESSMENT`).
- Single active auth session; force-login may discard incomplete attempts.
- Forward-only questions; no edit of prior answers.
- Score visibility gated by `Assessment.showScoresToStudent`.

### Seed examples (`api/prisma/seed.ts`)
- IDs like `REG5001`, `REG6001`, … across grades 5–8.
- Names such as Asha Verma, Rohan Patel, etc.

### Notifications
API can target `targetType: student` (start/submit/complete). **Student notification bell UI:** Not implemented in current project.

---

## 2. School Admin

### Identity
- Row in `users` with `role: admin` (only value in Prisma `Role` enum).
- `email` unique; `passwordHash`; optional `schoolId`, `avatarUrl`.
- MFA fields: `totpSecret`, `totpPendingSecret`, `totpEnabled`.
- `sessionVersion`, `isActive`, `lastLoginAt`.

### Goals (from implemented flows)
1. Secure login (password + optional TOTP).
2. Maintain roster (CRUD + import).
3. Configure grades/subjects.
4. Build question banks and assessments; publish/close.
5. Monitor progress via dashboard/reports; export Excel; manually score review items.
6. Manage other admin users and own security (sessions, trusted devices, password, avatar).

### Pain points addressed
- Bulk import for students/questions.
- Review queue for uncertain AI/heuristic grading.
- Session list/revoke and trusted devices for shared machines.
- Destructive prune for resetting attempt data in non-prod-like workflows (marked temporary in API).

### Constraints / behaviours
- All mutating admin routers use `requireAuth` + `requireAdmin`.
- User list endpoint returns all users (not school-filtered) — important for multi-admin demos.
- Cannot deactivate self.
- Password reset of another user bumps their `sessionVersion` (kick).
- Publish/close notifications go to the acting admin; attempt submit/complete notify all school admins via `notifySchoolAdmins`.

### Seed example
- `admin@levelup.local` / `Admin@123`, name Demo Admin, school DEMO.

---

## 3. System / operator (implicit)

Not a login persona. Operational assumptions from source:

- Single API process for attempt sweeper (`README.md`, `attempt-sweeper.ts`).
- Env configuration: `DATABASE_URL`, `JWT_SECRET`, `OPENROUTER_*`, `STORAGE_PROVIDER`, `UPLOAD_DIR`, `CORS_ORIGIN` (`api/src/config/env.ts`).
- Local disk for uploads; S3 stub throws.

---

## Permission summary

| Capability | Student | Admin |
|------------|---------|-------|
| Registration ID login | Yes | — |
| Email/password + TOTP | — | Yes |
| Attempt start/answer | Yes | — |
| Students/questions/assessments CRUD | — | Yes |
| Reports / export / prune / review | — | Yes |
| Settings grades/subjects | — | Yes |
| Users / avatars | — | Yes |
| Notifications API | Yes (target) | Yes (bell UI) |
| Theme toggle | Via app providers (student pages also wrapped in `ThemeProvider`) | Yes (toggle in shell) |

Source: `web/src/App.tsx`, `web/src/lib/theme.tsx`, middleware role gates.
