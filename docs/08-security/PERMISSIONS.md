# Permissions

LevelUP authorization is **role checks on JWT**, not a permission table. Source: `api/src/middleware/auth.ts` and per-router `.use` / route guards.

Related: [ROLES.md](./ROLES.md) · [SECURITY_MODEL.md](./SECURITY_MODEL.md) · [../04-backend/API_REFERENCE.md](../04-backend/API_REFERENCE.md)

---

## 1. Mechanism

```ts
requireRoles(...roles: JwtRole[])  // JwtRole = 'student' | 'admin'
requireAdmin = requireRoles('admin')
requireStudent = requireRoles('student')
```

Failure → `AppError(403, 'Forbidden')`. Unauthenticated → `401`.

There is **no** `Permission` model, CASL, or policy engine in the codebase.

---

## 2. Endpoint access matrix

Legend: **P** public · **A** admin JWT · **S** student JWT · **Any** any valid JWT.

### Auth (`/api/auth`)

| Method | Path | Access |
|--------|------|--------|
| POST | `/student/login` | P |
| POST | `/admin/login` | P |
| POST | `/refresh` | P (refresh cookie) |
| POST | `/logout` | Any |
| GET | `/me` | Any |
| GET/DELETE | `/sessions`, `/sessions/:id` | A |
| GET/DELETE | `/trusted-devices`, `/trusted-devices/:id` | A |
| POST | `/admin/totp/setup`, `/setup/cancel`, `/enable`, `/disable` | A |

### Students (`/api/students`)

| Method | Path | Access |
|--------|------|--------|
| GET | `/samples/csv`, `/samples/xlsx` | P |
| All other routes after `use(requireAuth, requireAdmin)` | | A |

### Questions (`/api/questions`)

| Method | Path | Access |
|--------|------|--------|
| GET | `/samples/csv`, `/samples/xlsx` | P |
| Remaining CRUD/import/upload | | A |

### Assessments, settings, reports, users

Entire routers: **A** (`requireAuth` + `requireAdmin`).

### Notifications (`/api/notifications`)

| Access | Notes |
|--------|-------|
| Any authenticated | List/mark read filtered by `targetType`/`targetId` matching JWT actor (`notifications/routes.ts`) |

### Attempts (`/api/attempts`)

All documented attempt routes: **S** (`requireAuth` + `requireStudent`).

| Method | Path |
|--------|------|
| GET | `/dashboard` |
| GET | `/dashboard/:assessmentId` |
| POST | `/start` |
| POST | `/:attemptId/discard` |
| GET | `/:attemptId/current` |
| POST | `/:attemptId/answer` |
| POST | `/:attemptId/submit` |

### Other

| Path | Access |
|------|--------|
| `GET /health` | P |
| `/uploads/*` | P |

---

## 3. Object-level rules (application)

| Rule | Enforcement |
|------|-------------|
| Admin data scoped by `schoolId` from JWT | Queries include `schoolId` from `req.auth` |
| Student can only touch own attempts | `studentId: req.auth!.sub` |
| Student assessment access by school/grade + published window | `assessment-access.ts` |
| Subject order lock | previous subject submitted |
| Self-deactivation blocked | `users` patch |

Fine-grained “can edit this assessment if owner” ACLs: **Not implemented in current project.**

---

## 4. Frontend route guards

`web/src/App.tsx` does not define a centralized route-guard component tree beyond auth context usage inside pages. Server remains authoritative for API authorization. Dedicated frontend permission library: **Not implemented in current project.**
