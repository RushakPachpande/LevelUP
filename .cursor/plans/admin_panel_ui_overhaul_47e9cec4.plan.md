---
name: Admin Panel UI Overhaul
overview: Rebuild the LevelUp admin experience to mirror bizwizadminpanel’s structure (sidebar shell, header, data tables, create/edit actions, loaders) with a modern shadcn/ui + Tailwind aesthetic—adding full assessment edit, styled sample downloads, skeletons/loaders, and polished fetching UX across all admin pages.
todos:
  - id: shadcn-foundation
    content: Init shadcn in web/, add core UI primitives, framer-motion, sonner, shared admin PageHeader/DataTable/QueryState/useDebounce
    status: completed
  - id: admin-shell
    content: Rebuild admin layout (sidebar+header+mobile sheet) and polish admin login
    status: completed
  - id: assessments-edit
    content: Assessments list table + create/edit sheet wired to GET/PATCH with full fields, publish/close, loaders/toasts
    status: completed
  - id: admin-pages-polish
    content: Restyle dashboard/students/questions/reports/settings; style sample download buttons; loaders, debounce, empty states
    status: completed
isProject: false
---

# Admin Panel UI Overhaul

## Scope (locked)

**This pass = admin surfaces only** (layout + dashboard, students, questions, assessments, reports, settings, admin login). Student assessment UI stays functional as-is; a matching student polish can follow later.

No shadcn MCP is available in this environment. Components will be added with the official CLI (`npx shadcn@latest add …`) into [`web/`](web/), then composed into shared admin primitives.

`reference-apps/bizwizadminpanel/` stays read-only inspiration: sidebar + header shell, page header/breadcrumb, searchable paginated tables, row actions (view/edit), dashboard stat cards + loading spinner—not a Bootstrap/theme clone.

## Reference → LevelUp mapping

| Bizwiz pattern | LevelUp implementation |
|----------------|------------------------|
| Sidebar + Header + page content | Redesigned [`web/src/pages/admin/layout.tsx`](web/src/pages/admin/layout.tsx) |
| Dashboard cards + spinner | Dashboard with skeletons + clickable metric cards |
| Quiz list table + Edit/View | Assessments list table + **Edit sheet** (API `PATCH` already exists) |
| Users list + search debounce | Students table + debounced search |
| Breadcrumb / page title bar | Shared `PageHeader` |
| Action buttons for imports | Styled `Button` / outline variants for sample downloads |

## Design direction

- Keep LevelUp brand tokens (teal/`brand-*`); deepen admin chrome: denser sidebar (icons via `lucide-react`), top bar with user chip + notifications, content area with subtle motion.
- Proper shadcn set: `button`, `input`, `label`, `card`, `badge`, `table`, `dialog`, `sheet`, `select`, `tabs`, `dropdown-menu`, `separator`, `skeleton`, `sonner` (toasts), `tooltip`, `scroll-area`.
- Motion: `framer-motion` for page enter, sidebar active indicator, dialog/sheet presence (2–3 intentional motions—not noise).
- Cards only where they hold interactive lists/forms (per design rules); dashboard metrics stay as interactive tiles.

```mermaid
flowchart TB
  AdminLogin[AdminLogin]
  Shell[AdminShell Header plus Sidebar]
  Pages[Dashboard Students Questions Assessments Reports Settings]
  Shared[DataTable PageHeader EmptyState QueryStates]
  AdminLogin --> Shell
  Shell --> Pages
  Pages --> Shared
```

## 1. Foundation (web tooling + components)

- Initialize shadcn in [`web/`](web/) (`components.json`, CSS variables in [`web/src/index.css`](web/src/index.css)).
- Replace hand-rolled thin UI with generated shadcn primitives under `web/src/components/ui/`.
- Add shared admin modules:
  - `components/admin/page-header.tsx` — title, description, primary/secondary actions
  - `components/admin/data-table.tsx` — columns, empty, loading skeleton rows
  - `components/admin/query-state.tsx` — loading / error / empty wrappers
  - `hooks/use-debounce.ts` — search like bizwiz
  - Toasts via `sonner` for create/update/import success/failure
- Install `framer-motion` for shell/page transitions.

## 2. Admin shell

Rewrite [`web/src/pages/admin/layout.tsx`](web/src/pages/admin/layout.tsx):

- Collapsible sidebar (icons + labels): Dashboard, Students, Questions, Assessments, Reports, Settings
- Top header: page context, notification bell, admin name/email, logout
- Mobile: sheet-based nav
- Active route highlight with subtle motion

Polish [`web/src/pages/admin-login.tsx`](web/src/pages/admin-login.tsx) to match (centered card, clearer force-session + TOTP states, loading button).

## 3. Assessment edit/update (functional gap)

API already supports update: [`api/src/modules/assessments/routes.ts`](api/src/modules/assessments/routes.ts) `PATCH /:id` + subject reorder.

Rebuild [`web/src/pages/admin/assessments.tsx`](web/src/pages/admin/assessments.tsx):

- List table: name, grade, status badge, timer, q/subject, scores-visible, actions
- **Create** → Sheet/Dialog with full fields (name, grade, questionsPerSubject, timers, shuffle flags, passingScore, showScoresToStudent, instructions, dates, subject order)
- **Edit** → same form prefilled via `GET /api/assessments/:id`, submit `PATCH`
- Publish / Close as explicit actions with toast confirm
- Loading skeletons while list fetches; disable buttons while mutating

## 4. Restyle all admin list pages to the same pattern

Apply shared table/header/loader patterns to:

- [`dashboard.tsx`](web/src/pages/admin/dashboard.tsx) — skeleton grid, icon tiles, recent activity table
- [`students.tsx`](web/src/pages/admin/students.tsx) — debounced search, table, create sheet, **styled sample CSV/Excel buttons** (outline `Button` + download icon, not raw `<a>` text), import with toast + loading
- [`questions.tsx`](web/src/pages/admin/questions.tsx) — same sample-button treatment + table + create/edit sheet (edit via existing `PATCH`)
- [`reports.tsx`](web/src/pages/admin/reports.tsx) — keep typed tabs; wrap in PageHeader, table skeletons, polished filters (`Select`)
- [`settings.tsx`](web/src/pages/admin/settings.tsx) — section cards, clearer TOTP flow with toasts

## 5. Fetching / loaders / feedback

- Consistent React Query: `isPending` skeletons, `isFetching` subtle top progress or opacity, `isError` retry UI
- Mutations: toast on success/error; optimistic only where safe (e.g. status badge)
- Debounced search (300–500ms) on students/questions/reports
- Empty states with one clear CTA (“Add student”, “Create assessment”)

## Out of scope

- Editing `reference-apps/`
- Student assessment UI redesign
- New Nest/bizwiz Bootstrap CSS port
- Audit log UI / multi-school

## Success criteria

- Admin feels like a real panel: shell, tables, actions, loaders
- Assessments can be fully edited (not only publish/close/score toggle)
- Sample download controls are proper styled buttons
- Create/update/import give clear loading + toast feedback
- Visual language is modern LevelUp (shadcn), structurally inspired by bizwiz
