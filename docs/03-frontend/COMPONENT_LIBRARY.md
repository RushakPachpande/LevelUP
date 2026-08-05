# Component Library

Source: `web/src/components/**`, `web/components.json`, consuming pages under `web/src/pages/**`.

Related: [FRONTEND_ARCHITECTURE.md](./FRONTEND_ARCHITECTURE.md) · [UI_BEHAVIOR.md](./UI_BEHAVIOR.md) · [THEMING.md](./THEMING.md) · [FORMS_AND_VALIDATION.md](./FORMS_AND_VALIDATION.md)

## Configuration

`web/components.json`:

- Style: **new-york**
- RSC: `false`
- TSX: `true`
- Tailwind CSS file: `src/index.css`
- Base color: `neutral`, CSS variables: `true`
- Icon library: **lucide**
- Aliases: `components` → `src/components`, `ui` → `src/components/ui`, `lib` → `src/lib`, `hooks` → `src/hooks`, `utils` → `src/lib/utils`

Utility: `cn()` = `clsx` + `tailwind-merge` (`web/src/lib/utils.ts`).

---

## App-level components

### `ConfirmDialog` — `web/src/components/confirm-dialog.tsx`

Wrapper around AlertDialog primitives.

| Prop | Type | Default |
|------|------|---------|
| `open` | boolean | required |
| `onOpenChange` | `(open: boolean) => void` | required |
| `title` | string | required |
| `description` | `ReactNode` | required |
| `confirmLabel` | string | `"Confirm"` |
| `cancelLabel` | string | `"Cancel"` |
| `variant` | `'default' \| 'destructive'` | `'default'` |
| `loading` | boolean | `false` |
| `onConfirm` | `() => void \| Promise<void>` | required |

Confirm click: `preventDefault` then `void Promise.resolve(onConfirm())`. Shows `Loader2` when `loading`. Cancel disabled while loading.

Used across login force-session, student/admin logout, deactivate, publish/close, export, samples, etc.

### `ThemeToggle` — `web/src/components/theme-toggle.tsx`

Ghost icon button. Calls `useTheme().toggle` (switches resolved light ↔ dark; persists via theme provider). `aria-label` / `title`: “Switch to light mode” or “Switch to dark mode”. Icon: Moon (when light) or Sun (when dark).

### `NotificationBell` — `web/src/components/notification-bell.tsx`

- Query key `['notifications', user?.id]`, `GET /api/notifications`, `refetchInterval: 30_000`, enabled when token + user id.
- Unread badge: count, capped display `9+`.
- Dropdown: list with relative times; empty “No notifications”; “Mark all read”; click unread → `POST /api/notifications/:id/read`.
- Trigger: `aria-label="Notifications"`, `title="Notifications"`.

---

## Admin helpers — `web/src/components/admin/`

### `PageHeader` — `page-header.tsx`

`framer-motion` fade/slide-in. Props: `title`, optional `description`, optional `actions` (ReactNode). Title uses `font-display`, responsive `text-2xl md:text-3xl`.

### `DataTable` — `data-table.tsx`

Generic table with columns `{ key, header, className?, cell(row) }`.

States:

1. **loading** — 6 skeleton rows
2. **empty** — dashed border card: `emptyTitle` (default “No results”), optional `emptyDescription`, optional `emptyAction`
3. **rows** — bordered table; optional `onRowClick`; optional `footer` (pagination)

Also exports `RetryBlock({ message?, onRetry })` — destructive message + outline Retry button.

### `AdminPagination` — `pagination.tsx`

Page sizes: **10, 20, 50**. Shows “Showing from–to of total”, rows Select, previous/next + numbered links with ellipsis. Uses `aria-disabled` on prev/next when at bounds. Root pagination nav has `role="navigation"` `aria-label="pagination"` (from UI Pagination).

### `QueryState` — `query-state.tsx`

Loading / error (`RetryBlock`) / empty / children helper.

**Usage in pages:** **Not implemented in current project.** Defined but no page imports it (grep across `web/src`).

---

## UI primitives — `web/src/components/ui/`

### Button — `button.tsx`

CVA variants: `default`, `primary`, `secondary`, `outline`, `ghost`, `danger`, `destructive`, `link`.  
Sizes: `default`, `sm`, `md`, `lg`, `icon`.  
Supports `asChild` via Radix Slot. Focus-visible ring; disabled opacity 50.

### Input — `input.tsx`

`h-10`, rounded-lg, border-input, focus ring-2 ring-ring.

### Textarea — `textarea.tsx`

`min-h-[96px]`, same focus/border pattern as Input.

### Label — `label.tsx`

Radix Label; `text-sm font-medium`.

### Card — `card.tsx`

`Card`, `CardHeader`, `CardTitle` (font-display), `CardDescription`, `CardContent`. Rounded-xl, border, shadow-sm.

### Badge — `badge.tsx`

Variants: `default`, `secondary`, `outline`, `success`, `warn`, `danger`.  
Alternate `tone` prop: `default`, `success`, `warn`, `danger` (used heavily with label helpers).

### Avatar — `avatar.tsx`

Props: `name`, `src`, `size` (`sm` \| `md` \| `lg`). Resolves image via `resolveMediaUrl`. Initials from name; `aria-hidden={!name}`; image `alt=""`.

### Skeleton — `skeleton.tsx`

`animate-pulse` muted block.

### Separator — `separator.tsx`

Radix Separator; decorative default true.

### Dialog — `dialog.tsx`

Centered modal (Radix Dialog). Overlay black/40. Close X top-right. Exports: `Dialog`, `DialogTrigger`, `DialogPortal`, `DialogClose`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`.

Used for edit student, edit admin, question import result (and similar).

### Sheet — `sheet.tsx`

Side panel built on **Radix Dialog** (not a Drawer). Sides: `right` (default) or `left`. Full height, `max-w-lg` default. Parts: `Sheet`, `SheetTrigger`, `SheetClose`, `SheetContent`, `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetBody` (scrollable), `SheetFooter`.

**Drawer:** **Not implemented in current project.**

### AlertDialog — `alert-dialog.tsx`

Radix Alert Dialog (via `radix-ui` package). Size `default` \| `sm`. Action/Cancel wrap Button. Used by `ConfirmDialog` and Reports prune/export-generating flows.

### Select — `select.tsx`

Radix Select. Trigger sizes `default` \| `sm`. Scroll up/down buttons, Check indicator items.

### DropdownMenu — `dropdown-menu.tsx`

Radix dropdown. Used for admin avatar menu, samples menu, notifications.

### Table — `table.tsx`

Standard table primitives used by DataTable and Reports.

### Pagination — `pagination.tsx`

Nav with Previous/Next/Ellipsis/Link; `aria-label="pagination"`.

### Calendar — `calendar.tsx`

`react-day-picker` styled calendar.

### Popover — `popover.tsx`

Radix Popover (via `radix-ui`). Used by DateTimePicker.

### DateTimePicker — `date-time-picker.tsx`

Popover + Calendar + hour/minute Selects (minutes: 0,5,…,55). Clear (X) button. Formats with `date-fns` `PPP p`. Used on assessments create/edit sheet.

### Tabs — `tabs.tsx`

Radix Tabs primitives (`Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`).

**Usage in pages:** **Not implemented in current project.** Reports uses custom button tabs, not this component.

### Tooltip

Listed in `web/package.json` as `@radix-ui/react-tooltip`. **No** `tooltip.tsx` under `web/src/components/ui`. **Not implemented in current project** as a shared component.

---

## Lib helpers consumed as UI concerns

| Module | Role |
|--------|------|
| `web/src/lib/labels.ts` | Status/result/active label strings + tones for Badge |
| `web/src/lib/question-types.ts` | `QUESTION_TYPES` list + `questionTypeLabel` |
| `web/src/lib/media.ts` | Google Drive → thumbnail URL; relative → `API_URL` |
| `web/src/lib/format.ts` | `formatDuration(ms)` |
| `web/src/lib/upload-limits.ts` | Avatar 5MB, question image 10MB, import 15MB; `assertFileSize` |
| `web/src/lib/registration-id.ts` | Reg ID pattern/hint helpers |

---

## Iconography

Lucide React icons throughout. No custom SVG icon system beyond Lucide and uploaded images/avatars.

## Toast host

Sonner `<Toaster richColors position="top-right" closeButton />` in `App.tsx` — not a local component wrapper.
