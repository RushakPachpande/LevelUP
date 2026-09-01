---
name: Master role RBAC
overview: Add a Prisma/JWT `master` role that can manage assessments/questions and view/export reports (including Dashboard), while admins alone keep Users, Students, Settings mutations, and destructive report prune. Enforce this on the API and mirror it with nav/route gating in levelup-admin.
todos:
  - id: schema-migration
    content: Add Prisma Role.master + new migration; update JwtRole + requireStaff
    status: completed
  - id: auth-emit-role
    content: Login/refresh/me emit DB role; staff self-service uses requireStaff
    status: completed
  - id: api-route-guards
    content: Wire assessments/questions/reports/settings/users guards per matrix; users create/patch role
    status: completed
  - id: seed-master
    content: Seed demo master user
    status: completed
  - id: admin-ui-rbac
    content: Bootstrap, nav filter, route redirects, users role UI, hide prune for master
    status: completed
  - id: docs-roles
    content: Update docs/08-security/ROLES.md
    status: completed
isProject: false
---

# Add `master` role (assessment + reports only)

## Decisions (locked)

- **`master` is a restricted staff role**, not a super-admin. Admins keep full access.
- **Allowed for master**: Dashboard, Assessments (full CRUD + publish/close), nested Questions, Reports (view/list/export/review/score).
- **Denied for master**: Students, Users, Settings UI, and report data prune.
- **Read dependency**: Assessment forms already call `GET /api/settings/grades` and `GET /api/settings/subjects` ([assessments.tsx](levelup-admin/src/pages/admin/assessments.tsx)). Master may **read** those lists; create/update grade/subject stays **admin-only**.
- **JWT shape**: Keep `typ: 'admin'` for all `User` logins (same cookie audience / session model). Put the real DB role in `role: 'admin' | 'master'`.
- **Provisioning**: Only admins create/edit users; create/patch accepts `role: 'admin' | 'master'`. Seed a demo master account.

```mermaid
flowchart LR
  login[Admin login] --> jwt["JWT typ=admin role=admin|master"]
  jwt --> staff["requireStaff"]
  jwt --> adminOnly["requireAdmin"]
  staff --> assessments[Assessments Questions]
  staff --> reports[Reports Dashboard]
  staff --> gradesRead["GET grades/subjects"]
  adminOnly --> users[Users CRUD]
  adminOnly --> students[Students]
  adminOnly --> settingsMut["Settings mutations"]
  adminOnly --> prune[Reports prune]
```

## API

### Schema

- Extend Prisma enum in [api/prisma/schema.prisma](api/prisma/schema.prisma):

```prisma
enum Role {
  admin
  master
}
```

- Add a **new** migration (append-only) that adds the Postgres enum value `master`.

### Auth helpers — [api/src/middleware/auth.ts](api/src/middleware/auth.ts), [api/src/lib/jwt.ts](api/src/lib/jwt.ts)

- `JwtRole = 'student' | 'admin' | 'master'`
- Keep `requireAdmin = requireRoles('admin')`
- Add `requireStaff = requireRoles('admin', 'master')`

### Emit real role from DB

Today login/refresh/me hardcode `role: 'admin'` in [api/src/modules/auth/routes.ts](api/src/modules/auth/routes.ts). Change staff paths to use `user.role` (still `typ: 'admin'`).

Self-service staff routes currently gated with `requireAdmin` (sessions, trusted devices, TOTP) should use `requireStaff` so masters can manage their own security.

### Route matrix

| Area | Guard change |
|------|----------------|
| Assessments router | `requireStaff` |
| Questions (after samples) | `requireStaff` |
| Reports (all except prune) | `requireStaff`; **`POST /prune` keeps `requireAdmin`** |
| Students | stay `requireAdmin` |
| Users list/create/patch/reset | stay `requireAdmin` |
| Users `/me/*` (password, avatar) | `requireStaff` (split off from blanket router guard) |
| Settings GET grades/subjects | `requireStaff` |
| Settings POST/PATCH grades/subjects | `requireAdmin` |

### Users create/patch

In [api/src/modules/users/routes.ts](api/src/modules/users/routes.ts):

- Add `role: z.enum(['admin', 'master'])` to create (default `admin` if omitted).
- Allow optional `role` on patch.
- Stop hardcoding `role: 'admin'` on create.

### Seed

- [api/prisma/seed.ts](api/prisma/seed.ts) (+ production seed if it mirrors admin): add e.g. `master@levelup.local` / same password pattern as admin, `role: 'master'`.

## Admin UI (`levelup-admin`)

### Auth bootstrap

- [levelup-admin/src/lib/api.ts](levelup-admin/src/lib/api.ts): accept `role === 'admin' || role === 'master'` on session restore.
- [levelup-admin/src/lib/auth.tsx](levelup-admin/src/lib/auth.tsx): type role as `'admin' | 'master' | string` (or a small union); keep rejecting `student`.

### Nav + route guards — [layout.tsx](levelup-admin/src/pages/admin/layout.tsx), [App.tsx](levelup-admin/src/App.tsx)

- Filter sidebar links by role:

| Nav | admin | master |
|-----|-------|--------|
| Dashboard | yes | yes |
| Assessments | yes | yes |
| Reports | yes | yes |
| Students | yes | no |
| Users | yes | no |
| Settings | yes | no |

- Redirect master away from `/admin/students`, `/admin/users`, `/admin/settings` (layout or route-level `Navigate` to `/admin` or `/admin/assessments`).
- Show role label from `user.role` (Admin / Master) instead of hardcoding “Admin” in the chrome.

### Users page (admin-only)

- [levelup-admin/src/pages/admin/users.tsx](levelup-admin/src/pages/admin/users.tsx): role column from `u.role`; add role select on create (and edit if patch supports it). Copy stays “user” generically where it currently says only “Admin”.

### Reports prune UI

- If the Reports page exposes prune, hide/disable it for `master` (API already rejects).

## Docs (small)

- Update [docs/08-security/ROLES.md](docs/08-security/ROLES.md) to document `master` and the staff vs admin-only split.

## Out of scope

- No changes to student app/`web/` attempts flow.
- No shared packages between apps.
- Masters do not manage other users or grades/subjects catalog.