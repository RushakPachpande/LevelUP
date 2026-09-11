---
name: Admin delete responses
overview: Add an admin "Responses" workspace for each assessment (subject tabs, search, clear filters) plus delete-from-Reports, both gated by re-typing the logged-in admin password via the existing PasswordConfirmDialog pattern. The API deletes the whole subject attempt (answers cascade) and resets student status so they can start again—no raw SQL.
todos:
  - id: api-list
    content: Add GET /api/reports/assessment-attempts list helper + route
    status: completed
  - id: api-delete
    content: Add deleteSubjectAttemptForReattempt + DELETE /api/reports/attempts/:attemptId with password
    status: completed
  - id: ui-responses-page
    content: Add AssessmentResponsesPage (tabs, search, clear, table, delete dialog) + route + Responses button on detail
    status: completed
  - id: ui-reports
    content: Add Delete on Reports subject-attempt headers using same dialog/API
    status: completed
  - id: deploy-notes
    content: Append deploy/CHANGES.md for api + levelup-admin
    status: completed
isProject: false
---

# Admin delete subject responses (re-attempt)

## Scope (locked)

- **Delete unit:** one `SubjectAttempt` row (student + assessment + subject). All `attempt_responses` cascade-delete. This matches the production SQL fix and unblocks `POST /api/attempts/start`.
- **Not in scope:** deleting a single answer row, school-wide prune changes, student-facing discard of submitted attempts.

## Architecture

```mermaid
flowchart LR
  detail[AssessmentDetail Responses btn]
  responsesPage[AssessmentResponsesPage]
  reports[Reports student detail]
  dialog[PasswordConfirmDialog]
  apiDelete["DELETE /api/reports/attempts/:id"]
  db[(subject_attempts + cascade)]
  detail --> responsesPage
  responsesPage --> dialog
  reports --> dialog
  dialog --> apiDelete
  apiDelete --> db
```

## API ([api/src/modules/reports/](api/src/modules/reports/))

Reuse reports module (already owns student attempt detail + password-gated prune). Keep attempts router student-only.

**1. List attempts for an assessment** (staff)

`GET /api/reports/assessment-attempts?assessmentId=&subjectId=&q=`

- Scope to `req.auth.schoolId`; 404 if assessment not in school.
- Return rows: attempt id, status, autoSubmitted, score/maxScore, startedAt/submittedAt, student `{ id, name, registrationId }`, subject `{ id, name }`.
- `subjectId` optional filter; `q` searches student name / registrationId (case-insensitive).
- Order: subject sort order, then student name.

Implement query helper in [api/src/modules/reports/service.ts](api/src/modules/reports/service.ts); wire in [api/src/modules/reports/routes.ts](api/src/modules/reports/routes.ts).

**2. Delete attempt** (admin only)

`DELETE /api/reports/attempts/:attemptId`

- Middleware: existing router `requireStaff`, plus `requireAdmin` on this route.
- Body: `{ password: string, confirm: true }` via `validateBody` (same as prune / assessment delete).
- `verifyAdminPassword(req, password)` from [api/src/lib/verify-admin-password.ts](api/src/lib/verify-admin-password.ts).
- Load attempt with `schoolId` match; 404 if missing.
- In a transaction:
  1. `delete` the `subjectAttempt` (responses cascade via Prisma FK).
  2. Recompute that student’s `status`:
     - no remaining attempts → `not_started`
     - otherwise → `in_progress` (never leave `completed` after granting a re-attempt)
- Return `{ ok: true, deletedAttemptId, studentId, studentStatus }`.

Extract a small helper (e.g. `deleteSubjectAttemptForReattempt`) in [api/src/lib/attempt-lifecycle.ts](api/src/lib/attempt-lifecycle.ts) so routes stay thin and status rules stay in one place.

## Admin UI ([levelup-admin/](levelup-admin/))

### A. Assessment detail — Responses button

In [levelup-admin/src/pages/admin/assessment-detail.tsx](levelup-admin/src/pages/admin/assessment-detail.tsx), in `PageHeader` `actions` next to **Close** / Publish / Delete:

- Add outline/secondary **Responses** button (e.g. `ClipboardList` icon).
- Navigate to `/admin/assessments/:assessmentId/responses`.
- Show for any assessment status (draft/published/closed) so closed assessments can still grant re-attempts.

### B. New page: Assessment responses

- Route in [levelup-admin/src/App.tsx](levelup-admin/src/App.tsx):  
  `assessments/:assessmentId/responses` → new `AssessmentResponsesPage` (lazy).
- File: `levelup-admin/src/pages/admin/assessment-responses.tsx`.

UI:

- Back → assessment detail.
- Title: assessment name + “Responses”.
- **Subject tabs:** from assessment subjects (`All` + each subject). Tab change sets `subjectId` query / local state.
- **Search** input (name / reg ID) + **Clear filters** (`FilterX`, same pattern as [reports.tsx](levelup-admin/src/pages/admin/reports.tsx)).
- Table columns: Student, Reg ID, Subject, Status, Score, Submitted, Auto?, Actions.
- Row action: destructive **Delete** → opens shared password dialog.
- Empty / loading / error states consistent with other admin pages.

### C. Reports — same delete

In [levelup-admin/src/pages/admin/reports.tsx](levelup-admin/src/pages/admin/reports.tsx), on each subject-attempt header (badge row ~663–667):

- Add **Delete** button.
- Same password dialog + `DELETE /api/reports/attempts/:id`.
- On success: invalidate `report-student`, report list/dashboard queries; toast success.

### D. Shared confirm UX (no new autofill hacks)

Reuse existing:

- [PasswordConfirmDialog](levelup-admin/src/components/password-confirm-dialog.tsx)
- [ManualAdminPasswordInput](levelup-admin/src/components/manual-admin-password-input.tsx) (`autoComplete="off"`, `data-1p-ignore`, readonly-until-focus — already blocks saved-password autofill)

Dialog copy must name student, subject, and assessment and state that **all answers for that subject will be removed** and the student can start that subject again.

Optional small shared hook/component `useDeleteAttemptConfirm` used by Responses page + Reports to avoid duplicating mutation/password state.

## Auth / safety

| Check | Behavior |
|-------|----------|
| Admin role | Delete endpoint `requireAdmin` |
| Password | `verifyAdminPassword` every time |
| Confirm literal | `confirm: true` required |
| School scope | Attempt must belong to admin’s `schoolId` |
| No bulk wipe | One attempt id per request |

Masters/staff can open the Responses list if they can open reports; only admins can delete (403 otherwise — match prune).

## Deploy

Append entry to [deploy/CHANGES.md](deploy/CHANGES.md): pull → `api` restart → rebuild `levelup-admin` (no migration; schema unchanged).

## Out of scope / deferred

- Removing or changing temporary `/api/reports/prune`.
- Audit log rows (project does not currently write audit entries for similar deletes).
- Auto-submit / browser-close product fix (separate issue; this is the ops escape hatch).
