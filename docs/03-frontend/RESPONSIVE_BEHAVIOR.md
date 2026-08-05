# Responsive Behavior

Source: Tailwind breakpoint classes in `web/src/pages/**` and `web/src/components/**`. Tailwind defaults apply (`sm`, `md`, `lg`, `xl` as used in class names). No custom screens defined in `web/src/index.css` `@theme` beyond colors/radii/fonts.

Related: [FRONTEND_ARCHITECTURE.md](./FRONTEND_ARCHITECTURE.md) · [UI_BEHAVIOR.md](./UI_BEHAVIOR.md) · [COMPONENT_LIBRARY.md](./COMPONENT_LIBRARY.md)

## Breakpoint usage summary

| Token | Typical usage in this app |
|-------|---------------------------|
| `sm:` | ≥640px — show text labels, widen filters to row, two-column form grids |
| `md:` | ≥768px — admin desktop sidebar; hide/show table columns; padding |
| `lg:` | ≥1024px — extra table columns; settings two-column grid; main padding |
| `xl:` | ≥1280px — admin dashboard tile grid 3 columns |

Exact pixel values are Tailwind defaults unless overridden (none overridden for screens in `@theme`).

---

## Admin layout (`admin/layout.tsx`)

| Viewport | Behavior |
|----------|----------|
| `< md` | Sidebar **hidden**. Header Menu button opens left `Sheet` nav. Header subtitle “Manage assessments…” hidden below `sm`. Avatar name block hidden below `sm`. Main padding `p-4`. |
| `≥ md` | `grid-cols-[260px_1fr]`; persistent aside. Menu button `md:hidden`. Main `md:p-6`, `lg:p-8`. |

Sidebar width **260px** matches design note in root `DESIGN.md`.

---

## Student shells

### Header (`student-dashboard.tsx`, `student-assessment-detail.tsx`)

- Height `h-14`, `max-w-5xl`, `px-4 sm:px-6`.
- Grade · registrationId span: `hidden sm:inline`.
- Log out label text: `hidden sm:inline` (icon always).
- Main: `px-4 py-8 sm:px-6 sm:py-10`.

### Assessment list / subject rows

- List items stack (`flex-col`) then `sm:flex-row` with horizontal alignment.
- Titles: `text-3xl sm:text-4xl`.

### Quiz (`assessment.tsx`)

- Content `max-w-3xl`, `px-4 sm:px-6`.
- Header wraps (`flex-wrap`).
- Submit button `w-full sm:w-auto`.

### Completes (`complete.tsx`)

- `max-w-lg` centered; `px-4` only (no breakpoint variants).

### Login pages

- `max-w-md`, `px-4 py-10` — single-column on all widths.

---

## Admin pages

### Dashboard

Tile grid: `grid gap-4 sm:grid-cols-2 xl:grid-cols-3`.

### Students

- Toolbar: `flex-col gap-3 sm:flex-row`.
- Filters full width → `sm:w-44` / `sm:w-52`.
- Table: School column `hidden lg:table-cell`; Contact `hidden md:table-cell`.
- Action labels Edit/Deactivate `hidden sm:inline`.
- Edit form email/phone grid `sm:grid-cols-2`. Create sheet same.

### Assessments

- Same toolbar stacking pattern.
- Config column `hidden md:table-cell`; Subjects `hidden lg:table-cell`; Scores `hidden sm:table-cell`.
- Action labels Open/Edit/Publish/Close `hidden sm:inline`.
- Sheet form grids `sm:grid-cols-2` for numeric fields and checkboxes.

### Assessment detail

- Overview grid `sm:grid-cols-2 lg:grid-cols-3`.

### Reports

- Filters stack `flex-col sm:flex-row`.
- Select widths `w-full sm:w-44` / `sm:w-48`.
- AdminPagination footer stacks then `sm:flex-row`.

### Settings

- Grades/Subjects cards: `grid gap-6 lg:grid-cols-2`.

### Users

- Action buttons wrap; no column hide rules beyond DataTable defaults.

### PageHeader

- Title `text-2xl md:text-3xl`; actions wrap with gap.

### AdminPagination

- Footer `flex-col … sm:flex-row`; pagination justify start then `sm:justify-end`.

---

## DateTimePicker / Calendar

Calendar month layout uses `md:flex-row` in `calendar.tsx` for multi-month chrome when applicable. DateTimePicker itself is full-width trigger with flex gap for clear button.

---

## Overflow / scrolling

- Student shells: `overflow-x-hidden` on page root.
- Sheets: `SheetBody` `overflow-y-auto`.
- Notification dropdown: `max-h-80 overflow-y-auto`.
- Tables: horizontal overflow via wrapping `overflow-hidden` containers (clip, not sticky horizontal scroll pattern).

---

## Touch / mobile exam targets

Root `DESIGN.md` states touch targets ≥ 44px on student mobile. Button sizes in code: default `h-10`, icon `h-9 w-9`, sm `h-8` — no separate mobile 44px override in CSS. Documented design intent vs exact CSS: design file only; no additional student-only touch CSS found under `web/src`.

---

## Absent

| Feature | Status |
|---------|--------|
| Container queries | **Not implemented in current project.** |
| Custom Tailwind screens in `@theme` | **Not implemented in current project.** |
| Separate mobile routes | **Not implemented in current project.** |
| Orientation locks | **Not implemented in current project.** |
| `useMediaQuery` hook | **Not implemented in current project.** (admin uses CSS breakpoints) |
