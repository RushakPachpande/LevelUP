---
name: Bulk student actions
overview: Add row multi-select on the Students admin page with password-gated bulk edit and bulk remove (deactivate or permanent delete), enforced on new API endpoints that verify the admin password before any mutation.
todos:
  - id: api-bulk-update
    content: Add POST /api/students/bulk-update with password gate + partial field updateMany
    status: completed
  - id: api-bulk-remove
    content: Add POST /api/students/bulk-remove (deactivate|delete) with password gate; cascade attempts on delete; harden DELETE /:id
    status: completed
  - id: ui-selection
    content: Add row/page selection + bulk action bar on StudentsPage
    status: completed
  - id: ui-bulk-edit-dialog
    content: AlertDialog for bulk edit (grade/schoolName/isActive) + admin password
    status: completed
  - id: ui-bulk-remove-dialog
    content: AlertDialog for remove mode choice + admin password + mutations/toasts
    status: completed
isProject: false
---

# Bulk edit/delete for Students

## Decisions (locked)

- **Remove**: one dialog asks **Deactivate** vs **Permanently delete**; both require admin password; nothing runs until the API accepts the password.
- **Bulk edit**: only fields that make sense to apply to many rows at once — **grade**, **school name**, **active status**. Per-student fields (`name`, `email`, `phone`, `registrationId`) stay single-edit only.
- **Password gate**: same pattern as reports prune — bcrypt on the mutating endpoint; invalid password → `403`, no data change.

## API ([api/src/modules/students/routes.ts](api/src/modules/students/routes.ts))

Add two admin-only routes **before** `/:id` handlers so path matching stays correct:

### `POST /api/students/bulk-update`

Body:

```ts
{
  ids: string[];           // 1–500 UUIDs
  password: string;
  confirm: true;
  gradeId?: string;        // optional; omit = leave unchanged
  schoolName?: string | null;
  isActive?: boolean;
}
```

- Require at least one of `gradeId` / `schoolName` / `isActive`.
- Verify admin via `req.auth.sub` + `bcrypt.compare` (same as [reports prune](api/src/modules/reports/routes.ts)).
- Scope all IDs to `schoolId`; reject unknown IDs (`400`).
- Validate `gradeId` belongs to school when provided.
- `updateMany` with normalized `schoolName`.
- Response: `{ updated: number }`.

### `POST /api/students/bulk-remove`

Body:

```ts
{
  ids: string[];
  password: string;
  confirm: true;
  mode: 'deactivate' | 'delete';
}
```

- Same password + school scoping.
- **`deactivate`**: `updateMany({ isActive: false })`.
- **`delete`**: in a transaction, delete `subjectAttempt` for those students (responses cascade), then delete students (auth sessions cascade). Fixes the FK `RESTRICT` that blocks plain `student.delete`.
- Response: `{ mode, affected: number }`.

Also harden existing `DELETE /:id` the same way (delete attempts first) so single hard-delete is consistent if wired later — small, related fix in the same file.

No schema/migration changes.

## Admin UI ([levelup-admin/src/pages/admin/students.tsx](levelup-admin/src/pages/admin/students.tsx))

### Selection

- Add a checkbox column (header = select-all on current page; row = toggle).
- Track `selectedIds: Set<string>` (or `Record`); clear on filter/page change or after successful bulk action.
- Sticky bulk bar when `selectedIds.size > 0`: count + **Edit selected** + **Remove selected** + Clear.

Prefer page-local checkbox column via existing `DataTable` columns (no shared `DataTable` API change required unless it stays cleaner to add optional `leading`/`selection` — keep the students page self-contained if possible).

### Bulk edit dialog (`AlertDialog`)

- Show count of selected students.
- Controls with explicit “apply” intent (only sent fields are updated):
  - Grade select (optional / “No change”)
  - School name input (optional / “No change”; empty + apply can clear)
  - Status: No change | Active | Inactive
- Admin password field (required).
- Confirm disabled until password non-empty **and** at least one field is set to change.
- On success: toast, invalidate `['students']` / school-names, clear selection, close dialog.
- On `403`: toast “Invalid password”; dialog stays open.

### Bulk remove dialog (`AlertDialog`)

- Title/description with selected count.
- Radio/select: **Deactivate** (cannot sign in) vs **Permanently delete** (destructive copy: removes attempts too).
- Admin password required.
- Confirm button: destructive styling when mode is delete; label switches (`Deactivate` / `Delete permanently`).
- Confirm disabled until password entered; `preventDefault` on action click (same as prune) so dialog doesn’t close before the request finishes.
- Mirror prune UX from [reports.tsx](levelup-admin/src/pages/admin/reports.tsx) (`Label` + password `Input` + `AlertDialog`).

Single-student deactivate `ConfirmDialog` can stay as-is (no password) to avoid scope creep; password is required for **bulk** remove/edit as requested.

```mermaid
sequenceDiagram
  participant Admin
  participant UI as StudentsPage
  participant API as studentsRouter
  participant DB as Postgres

  Admin->>UI: Select rows, open Bulk Edit/Remove
  Admin->>UI: Choose fields or mode + password
  UI->>API: POST bulk-update or bulk-remove
  API->>API: bcrypt.compare password
  alt Invalid password
    API-->>UI: 403 no mutation
  else Valid
    API->>DB: updateMany or delete attempts then students
    API-->>UI: affected count
    UI->>UI: toast, clear selection, refetch
  end
```

## Files to touch

| Area | File |
|------|------|
| API | [api/src/modules/students/routes.ts](api/src/modules/students/routes.ts) |
| UI | [levelup-admin/src/pages/admin/students.tsx](levelup-admin/src/pages/admin/students.tsx) |
| Optional | [levelup-admin/src/components/confirm-dialog.tsx](levelup-admin/src/components/confirm-dialog.tsx) only if a reusable password dialog is cleaner than duplicating prune’s AlertDialog — default: **inline AlertDialogs on the students page** like reports prune |

## Out of scope

- Dedicated `/api/auth/verify-password` endpoint
- Bulk-editing name/email/phone/registrationId
- Changing single-row deactivate to require password
- Migrations / schema changes
