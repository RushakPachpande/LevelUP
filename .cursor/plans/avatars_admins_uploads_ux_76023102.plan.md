---
name: Avatars Admins Uploads UX
overview: Collapse roles to global Admin + RegID Student, add hashed admin user management with password reset, structured typed upload folders (avatars + questions), avatar UI with initials fallback, move logout into the header, and apply Lucide icons with proper button theming.
todos:
  - id: role-collapse
    content: Collapse platform_admin/school_admin → admin; JWT, middleware, seed, notify, UI copy
    status: completed
  - id: storage-paths
    content: Extend storage.save with typed subdirs; question upload uses grade/assessment/subject path
    status: completed
  - id: avatars
    content: User.avatarUrl + upload/delete API + Avatar initials component in header
    status: completed
  - id: admin-users
    content: Users CRUD API + Users page; change-password + reset-password (bcrypt only)
    status: completed
  - id: header-logout-icons
    content: Move logout to admin header; Lucide + destructive button theming pass
    status: completed
isProject: false
---

# Avatars, Admin Users, Structured Uploads, Header Logout, Icons

## Defaults locked

- **Roles:** Product identity is **Admin** (global) and **Student** (RegID). Collapse Prisma/`JWT` `platform_admin` + `school_admin` → `admin`. Keep the existing single `School` row + `schoolId` columns as an opaque default org (no multi-tenant UI rewrite). Students stay on the separate `Student` table with RegID login (no password).
- **Admin users:** Any Admin can list/create/deactivate other Admins and **set a new password** for them; every Admin can **change their own password** (current + new). All writes use `bcryptjs` hash (cost 10); never store or return plain passwords.
- **Uploads (human-readable typed roots):**
  - `uploads/avatars/{userId}/{uuid}{ext}`
  - `uploads/questions/grade-{level}/{assessmentSlug}/{subjectCode}/{uuid}{ext}`
  - Assessment slug = sanitized name + short id suffix (e.g. `midterm-exam-a1b2`)
- **Avatar:** `User.avatarUrl` (nullable). UI shows initials when missing; Admins upload/replace/clear from header/profile. Students keep initials-only in this pass (no student avatar upload).
- **Logout:** Move to admin **header** (next to theme/bell/avatar); remove from sidebar footer (keep in mobile nav sheet for small screens).
- **Icons/buttons:** Lucide on primary actions; delete/deactivate/close use `variant="destructive"` (already defined in [`web/src/components/ui/button.tsx`](web/src/components/ui/button.tsx)).

```mermaid
flowchart TB
  AdminUI[AdminHeader] --> Avatar[Avatar initials or image]
  AdminUI --> Logout[Logout confirm]
  UsersPage[Users page] --> UsersAPI["/api/users"]
  UsersAPI --> Hash[bcrypt hash]
  QUpload[Question image upload] --> Paths["uploads/questions/grade-N/slug/code/"]
  AvUpload[Avatar upload] --> AvPath["uploads/avatars/userId/"]
```

## 1. Role collapse: Admin + Student

**Prisma** ([`api/prisma/schema.prisma`](api/prisma/schema.prisma)):
- Change `enum Role` to `{ admin }` only.
- Migration: map existing `platform_admin` / `school_admin` → `admin` then alter enum.
- Seed ([`api/prisma/seed.ts`](api/prisma/seed.ts)): `role: 'admin'`.

**Auth** ([`api/src/lib/jwt.ts`](api/src/lib/jwt.ts), [`api/src/middleware/auth.ts`](api/src/middleware/auth.ts), [`api/src/modules/auth/routes.ts`](api/src/modules/auth/routes.ts), [`api/src/lib/notifications.ts`](api/src/lib/notifications.ts)):
- `JwtRole`: `'admin' | 'student'`.
- `requireAdmin = requireRoles('admin')`.
- On admin login JWT, always resolve `schoolId` via user row or `getDefaultSchoolId()` so existing `req.auth.schoolId!` scoping keeps working.
- Notify all active `role: admin` users for school events (not role-split filters).

**Web copy:** Admin login text + layout role chip show **Admin** (not `school_admin`).

## 2. Structured storage + avatar upload

**Storage API** ([`api/src/lib/storage.ts`](api/src/lib/storage.ts)):
- Extend `save` to accept optional relative `subdir` (or `keyPrefix`).
- Create nested dirs with `fs.mkdir(..., { recursive: true })`.
- Returned `key` is path-relative to upload root (e.g. `avatars/{userId}/{uuid}.jpg`); public URL remains `/uploads/{key}`.
- `delete(key)` still unlinks by key under root.

**Question images** ([`api/src/modules/questions/routes.ts`](api/src/modules/questions/routes.ts)):
- Change `POST /upload-image` to require context: `gradeId`, `assessmentId`, `subjectId` (multipart fields or query).
- Resolve grade level, assessment name/id, subject code; build  
  `questions/grade-{level}/{assessmentSlug}/{subjectCode}/`.
- Wire nested questions UI ([`web/src/pages/admin/questions.tsx`](web/src/pages/admin/questions.tsx)) to send those fields with `FormData`.

**Avatars:**
- Migration: `User.avatarUrl String? @map("avatar_url")`.
- `POST /api/users/me/avatar` (multipart) → save under `avatars/{userId}/`, update `avatarUrl`, delete previous file if under uploads.
- `DELETE /api/users/me/avatar` → clear field + delete file.
- Shared [`web/src/components/ui/avatar.tsx`](web/src/components/ui/avatar.tsx) (or lightweight custom): image if URL else initials from name; used in admin header.

## 3. Admin user management + password reset

New module [`api/src/modules/users/routes.ts`](api/src/modules/users/routes.ts) mounted at `/api/users`, `requireAuth` + `requireAdmin`:

| Endpoint | Behavior |
|----------|----------|
| `GET /` | List admins (`id, email, name, role, isActive, lastLoginAt, avatarUrl`) — never `passwordHash` |
| `POST /` | Create admin: email, name, password (min length); `bcrypt.hash(..., 10)`; `role: admin`; attach default `schoolId` |
| `PATCH /:id` | Update name / `isActive` (block self-deactivate) |
| `POST /:id/reset-password` | Admin sets new password for target (hash only) |
| `POST /me/change-password` | Body: `currentPassword`, `newPassword`; verify with `bcrypt.compare` then hash |

Web:
- New page [`web/src/pages/admin/users.tsx`](web/src/pages/admin/users.tsx) + nav item **Users** in [`layout.tsx`](web/src/pages/admin/layout.tsx).
- Sheet: create admin; row actions: reset password (confirm + new password field), activate/deactivate (confirm deactivate).
- Settings (or small header menu): **Change password** for self.
- Extend `useAuth` / `/api/auth/me` to return `avatarUrl`.

## 4. Logout in header

In [`web/src/pages/admin/layout.tsx`](web/src/pages/admin/layout.tsx):
- Header right cluster: `ThemeToggle` → `NotificationBell` → **Avatar** (opens small menu: Change password / Upload avatar / Log out) or separate Logout icon button with existing `ConfirmDialog`.
- Remove desktop sidebar bottom Logout; keep Logout in mobile sheet.
- Student dashboard already has header logout — add Lucide `LogOut` icon for consistency.

## 5. Icons + button theming pass

Across admin (+ student header) pages:
- Ensure primary actions have Lucide icons (`Plus`, `Pencil`, `Upload`, `Download`, `Trash2`, `Power`, `PowerOff`, `Users`, `LogOut`, etc.).
- Delete / deactivate / close / destructive confirms → `variant="destructive"`.
- Publish / save / create stay `default`/`primary`; secondary actions `outline`/`secondary`.
- Nav items already use icons — add Users icon; avoid emoji.

## Implementation order

1. Role enum migration + JWT/middleware/seed/copy  
2. Storage `subdir` + question upload path + questions FormData  
3. `User.avatarUrl` + avatar upload/delete + Avatar component in header  
4. Users API + Users page + change/reset password  
5. Header logout move  
6. Icon / destructive button sweep

## Out of scope

- Dropping `School` / stripping `schoolId` columns  
- Student avatar uploads  
- Email-based forgot-password flow  
- Migrating already-flat files under `api/uploads/` (new uploads only use new paths)  
- Editing `reference-apps/`
