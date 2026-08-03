---
name: Admin Nesting and Forms
overview: Make notifications visible via a real dropdown, nest question management under Assessments → Rounds (AssessmentSubjects) → Questions, harden grade/subject uniqueness and form validation, and replace pipe-based option entry with type-specific checkbox/radio option editors plus a scrollable question sheet.
todos:
  - id: notifications-dropdown
    content: NotificationBell dropdown list + mark-one/mark-all; fan-out admin events
    status: completed
  - id: assessments-rounds-nav
    content: Nest Assessments → detail rounds → questions; remove Questions tab
    status: completed
  - id: question-option-editor
    content: Type-specific option rows with radio/checkbox; scrollable sheet form
    status: completed
  - id: isolation-uniqueness
    content: Harden grade/subject filters + unique constraints and 409 messages
    status: completed
isProject: false
---

# Admin Nesting, Notifications, and Question Forms

## Defaults locked

- **Rounds** = existing [`AssessmentSubject`](api/prisma/schema.prisma) segments (subject + order + timer). No new Round Prisma model; UI labels them **Rounds**.
- **Question bank** stays grade+subject scoped; admin only manages questions in the nested context of an assessment’s grade and selected round subject.
- Student grade/subject isolation already exists in [`api/src/modules/attempts/routes.ts`](api/src/modules/attempts/routes.ts); this pass **audits and hardens** it plus admin filters so cross-grade/cross-subject leakage cannot happen in UI or API list endpoints.

```mermaid
flowchart LR
  Assessments[AssessmentsList] --> Detail[AssessmentDetail]
  Detail --> Rounds[RoundsSubjects]
  Rounds --> Questions[QuestionsForGradeSubject]
  Bell[NotificationBell] --> Dropdown[UnreadList]
```

## 1. Notifications visible

**Problem:** [`web/src/components/notification-bell.tsx`](web/src/components/notification-bell.tsx) fetches notifications but never renders them; click marks all read.

**Fix:**
- Bell opens a `DropdownMenu` listing title, body, relative time; unread styling.
- Clicking an item marks that one read (`POST /api/notifications/:id/read`); separate “Mark all read” action.
- Empty state: “No notifications”.
- API: on anti-cheat / student complete, notify **all** school admins (`User` where `schoolId` + admin roles), not `findFirst` ([`attempts/routes.ts`](api/src/modules/attempts/routes.ts)). Keep publish/close/TOTP admin events.

## 2. Nav: Assessments → Rounds → Questions (remove Questions tab)

**UI IA**
- Remove top-level Questions from [`web/src/pages/admin/layout.tsx`](web/src/pages/admin/layout.tsx) and dashboard deep-link.
- Routes in [`web/src/App.tsx`](web/src/App.tsx):
  - `/admin/assessments` — list (existing)
  - `/admin/assessments/:assessmentId` — detail: config summary + **Rounds** table (subjects in order) + Publish/Close/Edit
  - `/admin/assessments/:assessmentId/rounds/:subjectId/questions` — questions CRUD filtered to that assessment’s `gradeId` + `subjectId`
- Reuse/refactor current questions page into a scoped component (props: `gradeId`, `subjectId`, `assessmentId` for breadcrumbs).
- Assessment detail “Open questions” / round row action navigates into the nested questions route.
- Redirect `/admin/questions` → `/admin/assessments` for old bookmarks.

**API**
- Questions list already supports `gradeId` / `subjectId` query params — require both when creating from nested UI; reject create if `gradeId`/`subjectId` mismatch assessment context (validate assessment belongs to school and includes subject).

## 3–4. Grade and subject isolation (harden)

Already: student login + attempts use `student.gradeId`; questions for attempts use `schoolId + gradeId + subjectId`.

**Harden:**
- Nested admin questions: always send both filters; never show unfiltered bank.
- On question create/PATCH: assert grade/subject exist, are active, and (when `assessmentId` provided) that assessment’s grade matches and subject is on that assessment.
- Double-check attempt start cannot pull another grade’s questions (add regression assertion / explicit `where` comments).
- Admin assessments list remains school-wide; students still only see their grade’s published assessment.

## 5. Question option editor (no pipes) + scrollable sheet

Rewrite the question Sheet in the nested questions UI:

| Type | UI |
|------|-----|
| `single_mcq` / `image_mcq` | 4 default option rows: `[radio] [text input]`; **+ Add option**; radio = correct |
| `multiple_mcq` | Same with **checkboxes** (1+ correct) |
| `true_false` | Fixed two rows True / False with radio (labels editable optional; default True/False) |
| `numerical` | Single number input (correct answer) — keep |
| `short_text` | Short text correct-answer input |
| `long_text` | Textarea for sample/correct reference |
| `image_selection` | Rows: `[checkbox] [label] [image URL + upload]`; multi-correct via checkboxes → `content.images[{id,label,url}]` |

- Keep form state as structured arrays in React so mid-edit data is not lost when changing type (map/preserve overlapping fields).
- Serialize to existing API `content` + `correctAnswer` shapes on save (no DB migration).
- **Scroll fix:** form wrapper `flex min-h-0 flex-1 flex-col`; [`SheetBody`](web/src/components/ui/sheet.tsx) remains `overflow-y-auto`; header/footer `shrink-0`. Apply same form pattern to other admin sheets that wrap Body+Footer.

## 6. Validation and uniqueness (app-wide focus: grades/subjects + forms)

**Grades/subjects** ([`api/src/modules/settings/routes.ts`](api/src/modules/settings/routes.ts), schema):
- Keep `@@unique([schoolId, level])` / `@@unique([schoolId, code])`.
- Add uniqueness on **label** (grades) and **name** (subjects) per school via migration + Prisma `@@unique`.
- Map Prisma `P2002` → `409` with clear messages (“Grade level already exists”, “Subject code already exists”, etc.).
- Settings UI: client-side trim + disable duplicate submit; toast server message.

**Question/assessment forms:**
- Required fields, at least one correct option for choice types, non-empty option text, numerical finite, grade/subject required.
- Zod tighten on question create where practical (`content` shape by type) without breaking import.

## Implementation order

1. Sheet scroll + notification dropdown (quick UX wins)
2. Nested assessment detail + rounds + relocate questions; remove Questions nav
3. Option editor by question type
4. Uniqueness migrations + P2002 handling + create/PATCH isolation guards
5. Admin notification fan-out for student events

## Out of scope

- New Round Prisma entity / QuizTel complexity codes
- Editing `reference-apps/`
- Full student UI redesign
