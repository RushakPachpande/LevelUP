# Roles

Related: [PERMISSIONS.md](./PERMISSIONS.md) · [SECURITY_MODEL.md](./SECURITY_MODEL.md) · [../05-database/DATABASE_SCHEMA.md](../05-database/DATABASE_SCHEMA.md)

---

## 1. Prisma `Role` enum

Defined in `api/prisma/schema.prisma`:

```prisma
enum Role {
  admin
  master
}
```

`User.role` defaults to `admin`. Historical values `platform_admin` / `school_admin` were collapsed in migration `20260804020000_role_admin_avatar`. Value `master` was added in `20260810120000_role_master`.

There is **no** Prisma role for students.

---

## 2. JWT roles

From `api/src/lib/jwt.ts`:

```ts
export type JwtRole = 'student' | 'admin' | 'master';
```

| JWT `role` | JWT `typ` | Backing row | Login path |
|------------|-----------|-------------|------------|
| `admin` | `admin` | `User` | `POST /api/auth/admin/login` |
| `master` | `admin` | `User` | `POST /api/auth/admin/login` |
| `student` | `student` | `Student` | `POST /api/auth/student/login` |

Staff users (admin and master) share `typ: 'admin'` and the admin refresh-cookie audience. Authorization uses JWT `role`.

---

## 3. Admin (`User.role = admin`)

| Attribute | Behavior |
|-----------|----------|
| Credentials | email + password; optional TOTP |
| School | `User.schoolId` nullable; login may assign `getDefaultSchoolId()` |
| Capabilities | Full staff access: students, users, settings mutations, assessments, questions, reports (including prune), session/TOTP; notifications as `targetType=user` |
| Seed demo | `admin@levelup.local` / `Admin@123` (`HOW-TO-RUN.md`, `seed.ts`) |

Admins create/edit other users (including masters) via `users` CRUD.

---

## 4. Master (`User.role = master`)

| Attribute | Behavior |
|-----------|----------|
| Credentials | Same as admin (email + password; optional TOTP) |
| Capabilities | Assessments CRUD (publish/close), questions CRUD/import, reports view/export/review/score, dashboard stats; read-only `GET` grades/subjects for assessment forms; own password/avatar/sessions/TOTP |
| Denied | Students CRUD, users CRUD, settings mutations, reports prune |
| Seed demo | `master@levelup.local` / `Admin@123` |

---

## 5. Student (`Student`)

| Attribute | Behavior |
|-----------|----------|
| Credentials | `registrationId` only (no password column) |
| School/grade | Required FKs; assessments filtered by school + grade |
| Capabilities | Attempt APIs, own notifications (`targetType=student`), student SPA |
| Seed demos | e.g. `REG5001`, `REG5002`, `REG5003` for grade 5 (`HOW-TO-RUN.md`) |

`Student.status` (`StudentAssessmentStatus`) tracks assessment progress rollup (`not_started` / `in_progress` / `completed`) — not an auth role.

---

## 6. Role checks in code

| Helper | Allows |
|--------|--------|
| `requireAdmin` | JWT role `admin` |
| `requireStaff` | JWT roles `admin` or `master` |
| `requireStudent` | JWT role `student` |
| `requireAuth` alone | any authenticated principal (must pass session checks) |

`notifySchoolAdmins` queries `role: Role.admin` (`lib/notifications.ts`).

---

## 7. Absent role features

| Feature | Status |
|---------|--------|
| Teacher / proctor / parent roles | Not implemented in current project |
| Custom role tables | Not implemented in current project |
| Impersonation | Not implemented in current project |
| Student as `User` row | Not implemented in current project |
