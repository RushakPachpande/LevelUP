# Roles

Related: [PERMISSIONS.md](./PERMISSIONS.md) · [SECURITY_MODEL.md](./SECURITY_MODEL.md) · [../05-database/DATABASE_SCHEMA.md](../05-database/DATABASE_SCHEMA.md)

---

## 1. Prisma `Role` enum

Defined in `api/prisma/schema.prisma`:

```prisma
enum Role {
  admin
}
```

`User.role` defaults to `admin`. Historical values `platform_admin` / `school_admin` were collapsed in migration `20260804020000_role_admin_avatar`.

There is **no** Prisma role for students.

---

## 2. JWT roles

From `api/src/lib/jwt.ts`:

```ts
export type JwtRole = 'student' | 'admin';
```

| JWT `role` / `typ` | Backing row | Login path |
|--------------------|-------------|------------|
| `admin` | `User` | `POST /api/auth/admin/login` |
| `student` | `Student` | `POST /api/auth/student/login` |

---

## 3. Admin (`User`)

| Attribute | Behavior |
|-----------|----------|
| Credentials | email + password; optional TOTP |
| School | `User.schoolId` nullable; login may assign `getDefaultSchoolId()` |
| Capabilities | All admin routers: students, questions, assessments, settings, reports, users; session/TOTP management; notifications as `targetType=user` |
| Seed demo | `admin@levelup.local` / `Admin@123` (`HOW-TO-RUN.md`, `seed.ts`) |

Multiple admins supported via `users` CRUD (`modules/users/routes.ts`). Distinguishing platform vs school admin: **Not implemented in current project** (single `admin` role).

---

## 4. Student (`Student`)

| Attribute | Behavior |
|-----------|----------|
| Credentials | `registrationId` only (no password column) |
| School/grade | Required FKs; assessments filtered by school + grade |
| Capabilities | Attempt APIs, own notifications (`targetType=student`), student SPA |
| Seed demos | e.g. `REG5001`, `REG5002`, `REG5003` for grade 5 (`HOW-TO-RUN.md`) |

`Student.status` (`StudentAssessmentStatus`) tracks assessment progress rollup (`not_started` / `in_progress` / `completed`) — not an auth role.

---

## 5. Role checks in code

| Helper | Allows |
|--------|--------|
| `requireAdmin` | JWT role `admin` |
| `requireStudent` | JWT role `student` |
| `requireAuth` alone | either role (must pass session checks) |

`notifySchoolAdmins` queries `role: Role.admin` (`lib/notifications.ts`).

---

## 6. Absent role features

| Feature | Status |
|---------|--------|
| Teacher / proctor / parent roles | Not implemented in current project |
| Custom role tables | Not implemented in current project |
| Impersonation | Not implemented in current project |
| Student as `User` row | Not implemented in current project |
