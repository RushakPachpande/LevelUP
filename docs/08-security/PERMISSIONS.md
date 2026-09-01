# Permissions

LevelUP authorization is **role checks on JWT**, not a permission table. Source: `api/src/middleware/auth.ts` and per-router `.use` / route guards.

Related: [ROLES.md](./ROLES.md) · [SECURITY_MODEL.md](./SECURITY_MODEL.md) · [../04-backend/API_REFERENCE.md](../04-backend/API_REFERENCE.md)

---

## 1. Mechanism

```ts
requireRoles(...roles: JwtRole[])  // JwtRole = 'student' | 'admin' | 'master'
requireAdmin = requireRoles('admin')
requireStaff = requireRoles('admin', 'master')
requireStudent = requireRoles('student')
```

Failure → `AppError(403, 'Forbidden')`. Unauthenticated → `401`.

There is **no** `Permission` model, CASL, or policy engine in the codebase.

Legend below: **P** public · **A** admin only · **M** staff (`admin` or `master`) · **S** student · **Any** any valid JWT.

---

## 2. Endpoint access matrix

### Auth (`/api/auth`)

| Method | Path | Access |
|--------|------|--------|
| POST | `/student/login` | P |
| POST | `/admin/login` | P |
| POST | `/refresh` | P (refresh cookie) |
| POST | `/logout` | Any |
| GET | `/me` | Any |
| GET/DELETE | `/sessions`, `/sessions/:id` | M |
| GET/DELETE | `/trusted-devices`, `/trusted-devices/:id` | M |
| POST | `/admin/totp/setup`, `/setup/cancel`, `/enable`, `/disable` | M |

### Students (`/api/students`)

| Method | Path | Access |
|--------|------|--------|
| GET | `/samples/csv`, `/samples/xlsx` | P |
| All other routes after `use(requireAuth, requireAdmin)` | | A |

### Questions (`/api/questions`)

| Method | Path | Access |
|--------|------|--------|
| GET | `/samples/csv`, `/samples/xlsx` | P |
| Remaining CRUD/import/upload | | M |

### Assessments (`/api/assessments`)

Entire router: **M** (`requireAuth` + `requireStaff`).

### Reports (`/api/reports`)

| Method | Path | Access |
|--------|------|--------|
| POST | `/prune` | A |
| All other report routes | | M |

### Users (`/api/users`)

| Method | Path | Access |
|--------|------|--------|
| GET/POST `/`, PATCH `/:id`, POST `/:id/reset-password` | | A |
| `/me/change-password`, `/me/avatar` | | M |

### Settings (`/api/settings`)

| Method | Path | Access |
|--------|------|--------|
| GET | `/grades`, `/subjects` | M |
| POST/PATCH | grades & subjects | A |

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

---

## 3. Notes

- Master users share the admin login path and `typ: 'admin'` JWT; RBAC is via `role`.
- Admin UI hides Students / Users / Settings from masters; API still enforces the matrix above.
