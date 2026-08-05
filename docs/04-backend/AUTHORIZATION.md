# Authorization

Source: [`api/src/middleware/auth.ts`](../../api/src/middleware/auth.ts), route modules under `api/src/modules/*/routes.ts`.

## Roles

JWT `role` / `typ` values used in code:

| Role | `JwtRole` / `typ` | Entity |
|------|-------------------|--------|
| Admin | `admin` | `User` (Prisma `Role.admin` only) |
| Student | `student` | `Student` |

**Not implemented in current project:** teacher/proctor roles, fine-grained permission bits, RBAC policies beyond admin vs student, multi-tenant role hierarchy beyond `schoolId` scoping.

## Middleware helpers

```ts
requireAuth          // Bearer + session checks → req.auth
requireRoles(...r)   // 403 Forbidden if role not in list
requireAdmin         // requireRoles('admin')
requireStudent       // requireRoles('student')
```

403 body: `{ error: 'Forbidden' }` (no `code` field from this helper).

## School scoping

Admins carry `schoolId` on the JWT. Most admin routes filter Prisma queries with `req.auth!.schoolId!`.

Notable exceptions / nuances:

- `GET /api/users` lists **all** users (no school filter in query)
- `notifySchoolAdmins` notifies active admins with `schoolId` matching **or** `schoolId: null`
- Student data is always scoped by the student's `schoolId`

## Route matrix

### Public (no auth)

| Method | Route | Source |
|--------|-------|--------|
| GET | `/health` | `app.ts` |
| GET | `/uploads/*` | static |
| POST | `/api/auth/student/login` | auth |
| POST | `/api/auth/admin/login` | auth |
| POST | `/api/auth/refresh` | auth (cookie) |
| GET | `/api/students/samples/csv` | students (before `requireAuth`) |
| GET | `/api/students/samples/xlsx` | students |
| GET | `/api/questions/samples/csv` | questions |
| GET | `/api/questions/samples/xlsx` | questions |

### Any authenticated (`requireAuth` only)

| Method | Route |
|--------|-------|
| POST | `/api/auth/logout` |
| GET | `/api/auth/me` |
| GET | `/api/notifications` |
| POST | `/api/notifications/:id/read` |
| POST | `/api/notifications/read-all` |

Notifications scope by `typ`: students see `targetType: 'student'`; admins see `targetType: 'user'`.

### Admin only (`requireAuth` + `requireAdmin`)

Entire routers after their `use(...)` (except sample routes noted above):

- `/api/auth/sessions*`, `/api/auth/trusted-devices*`, `/api/auth/admin/totp*`
- `/api/students` (CRUD, import, school-names)
- `/api/questions` (CRUD, upload-image, import)
- `/api/assessments/*`
- `/api/settings/*`
- `/api/reports/*` (router-level `use(requireAuth, requireAdmin)`)
- `/api/users/*`

### Student only (`requireAuth` + `requireStudent`)

All `/api/attempts/*` handlers.

## Resource ownership checks (beyond role)

| Area | Rule (from source) |
|------|--------------------|
| Attempts | `studentId: req.auth!.sub` on find |
| Assessment start | `getActiveAssessmentForStudent` — published, school/grade match, time window |
| Subject order | Previous subject must be submitted / auto_submitted |
| Reports / questions / students / settings | `schoolId` on records |
| Manual score | Response’s attempt must belong to admin’s school |
| Session revoke | Session `userId` must equal admin `sub` |
| Trusted device revoke | Device `userId` must equal admin `sub` |
| Prune reports | Active admin in school + password verify |

## Assessment window authorization

[`api/src/lib/assessment-access.ts`](../../api/src/lib/assessment-access.ts):

- List/login eligibility: `status: published` and (`startsAt` null or ≤ now) and (`endsAt` null or ≥ now)
- Direct get: 403 `ASSESSMENT_NOT_STARTED` or `ASSESSMENT_ENDED` if outside window

## Sensitive admin actions

| Action | Extra authz |
|--------|-------------|
| `POST /api/reports/prune` | bcrypt password + `confirm: true` literal |
| TOTP replace / disable | password + current TOTP code |
| Deactivate self | blocked: “You cannot deactivate your own account” |

## Related

- [AUTHENTICATION.md](./AUTHENTICATION.md)
- [ENDPOINT_DOCUMENTATION.md](./ENDPOINT_DOCUMENTATION.md)
