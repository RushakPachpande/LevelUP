---
name: Admin UX Polish Pass
overview: Add shared dynamic pagination (API + UI), confirmation dialogs for sensitive actions, theme-aware scrollbars, a shadcn Calendar-based date/time picker for assessment windows, and a polished responsive reports table using shadcn Table primitives.
todos:
  - id: shadcn-primitives
    content: Add calendar, popover, alert-dialog, pagination via shadcn MCP; scrollbar CSS
    status: completed
  - id: confirm-datetime
    content: ConfirmDialog + DateTimePicker; wire logout/deactivate/publish and assessment dates
    status: completed
  - id: api-ui-pagination
    content: Server page/limit for questions+students; shared AdminPagination on lists/reports
    status: completed
  - id: reports-table-polish
    content: Restyle ReportTable with shadcn Table + spacing/responsive/pager
    status: completed
isProject: false
---

# Admin UX Polish Pass

## Defaults locked

- **Pagination:** Server-side `page` / `limit` / `total` for **questions** and **students**; shared pager also used on **reports** (already paginated). Assessments stay unpaginated (typically small). Default page size **20**, selectable **10 / 20 / 50**.
- **Confirms:** Logout, grade/subject deactivate, assessment publish / republish / close.
- **Date/time:** Replace `datetime-local` on assessments with a composed **DateTimePicker** (shadcn Calendar + Popover + time fields), added via shadcn MCP (`npx shadcn@latest add @shadcn/calendar @shadcn/popover @shadcn/alert-dialog @shadcn/pagination` plus `date-fns` / `react-day-picker` as pulled by CLI).
- **Reports:** Keep typed tabs/filters; restyle `ReportTable` with [`web/src/components/ui/table.tsx`](web/src/components/ui/table.tsx) (already present) for spacing/responsiveness—not a Bootstrap port.

```mermaid
flowchart LR
  Lists[QuestionsStudentsReports] --> Pager[AdminPagination]
  Pager --> API[page limit total]
  Sensitive[LogoutDeactivatePublish] --> Confirm[ConfirmDialog]
  Assessments[StartsEnds] --> DateTime[DateTimePicker]
  Reports[ReportTable] --> ShadcnTable[ui/table]
```

## 1. Dynamic pagination

**API**
- [`api/src/modules/questions/routes.ts`](api/src/modules/questions/routes.ts): accept `page`, `limit` (clamp 1–100); `findMany` + `count`; return `{ questions, total, page, limit }`.
- [`api/src/modules/students/routes.ts`](api/src/modules/students/routes.ts): same shape `{ students, total, page, limit }` preserving `q` search.
- Reports already return `total/page/limit` — leave service as-is.

**Web**
- Add [`web/src/components/admin/pagination.tsx`](web/src/components/admin/pagination.tsx) wrapping shadcn `Pagination` + page-size `Select`: shows “Showing X–Y of Z”, Prev/Next (and page numbers when few pages), size change resets to page 1.
- Wire into nested questions ([`questions.tsx`](web/src/pages/admin/questions.tsx)), students, and reports Prev/Next block.
- Extend [`DataTable`](web/src/components/admin/data-table.tsx) with optional `footer` slot for the pager (or render pager under the table).

## 2. Confirmation popups

- Install `@shadcn/alert-dialog` via MCP add command.
- Shared [`web/src/components/confirm-dialog.tsx`](web/src/components/confirm-dialog.tsx): title, description, confirm/cancel labels, `variant` (default / destructive), `loading`.
- Wire:
  - Admin (+ student) **Log out** in [`layout.tsx`](web/src/pages/admin/layout.tsx) / student dashboard
  - Settings **Deactivate** grade/subject
  - Assessments **Publish / Republish / Close** (list + detail)
- Non-destructive Activate stays one-click.

## 3. Theme-matched custom scrollbar

In [`web/src/index.css`](web/src/index.css):
- WebKit + `scrollbar-color` / `scrollbar-width` for Firefox
- Thumb/track use `--border` / `--muted` / `--primary` so light/dark both look correct
- Apply globally (body + scrollable sheets/menus inherit)

## 4. Custom Date + Time picker (shadcn MCP)

Implementation order (per MCP):
1. Ensure registry usable: add via `npx shadcn@latest add @shadcn/calendar @shadcn/popover` (and deps).
2. Pull demo patterns with `get_item_examples_from_registries` for `date-picker` during impl.
3. Build [`web/src/components/ui/date-time-picker.tsx`](web/src/components/ui/date-time-picker.tsx):
   - Trigger button shows formatted `PPP p` (or placeholder)
   - Popover: Calendar (`mode="single"`) + hour/minute selects (or native time input styled to tokens)
   - Optional clear; emit `Date | undefined` / ISO for API
4. Replace `startsAt` / `endsAt` `datetime-local` in [`assessments.tsx`](web/src/pages/admin/assessments.tsx); keep submitting ISO strings to existing Zod `datetime` fields.

## 5. Reports table polish

In [`reports.tsx`](web/src/pages/admin/reports.tsx) `ReportTable`:
- Use `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell` inside a bordered `rounded-xl` card (match DataTable chrome).
- Consistent `px-3`/`py-3` cell padding, header muted uppercase/semibold, hover rows, `whitespace-nowrap` on numeric/status cols; question text `max-w-*` + truncate with title tooltip.
- Responsive: outer `overflow-x-auto`; stack filters already present—keep.
- Loading skeletons and empty state aligned with other admin lists; reuse shared `AdminPagination` for Prev/Next + page size.

## Implementation order

1. shadcn add: calendar, popover, alert-dialog, pagination (+ date-fns if not present)
2. Scrollbar CSS + ConfirmDialog + DateTimePicker
3. API pagination for questions/students
4. Wire pagers + confirms + datetime on assessments
5. Reports table restyle + shared pager

## Out of scope

- Paginating assessments list
- Editing `reference-apps/`
- Full student assessment redesign
