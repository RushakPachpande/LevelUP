# Accessibility

Source: ARIA attributes, labels, semantics, and focus styles present in `web/src`. Design contrast intent from root `DESIGN.md`. Related: [UI_BEHAVIOR.md](./UI_BEHAVIOR.md) · [THEMING.md](./THEMING.md) · [COMPONENT_LIBRARY.md](./COMPONENT_LIBRARY.md).

## What exists in code

### Focus styles

- `Button`: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`
- `Input` / `Textarea`: `focus-visible:ring-2 focus-visible:ring-ring`
- `SelectTrigger`: `focus:ring-2 focus:ring-ring`
- Ring color token: `--ring` (`#1f7a5c` light / `#3dba8c` dark) in `index.css`

### Labeled controls

- Login and many forms pair `Label` with `htmlFor` / `id` (e.g. student reg `id="reg"`, admin email/password/totp, prune password `id="prune-password"`, users edit fields).
- Some Sheet fields use `<Label>` without `htmlFor` (visual label only).

### Icon buttons with accessible names

| Control | Attributes |
|---------|------------|
| ThemeToggle | `aria-label` + `title` for switch light/dark |
| NotificationBell trigger | `aria-label="Notifications"` + `title` |
| Assessment subject reorder drag handle | `aria-label={`Drag to reorder ${s.name}`}` |
| Move subject up/down | `aria-label={`Move ${s.name} up/down`}` |
| Pagination nav | `role="navigation"` `aria-label="pagination"` |
| Pagination prev/next | `aria-disabled` when inactive |

### Decorative / hidden

- Ambient gradient backgrounds: `aria-hidden` on student/quiz decorative layers.
- Assessment timer generating spinner: `aria-hidden` on Loader2 in export dialog.
- Avatar: `aria-hidden={!name}`; image `alt=""`.
- Question stem image on quiz: `alt=""`. Image selection options use `alt={img.label}`.
- Drag spacer: `aria-hidden` empty span when not selected.

### Dialogs / sheets

Radix Dialog / AlertDialog provide focus trap, Escape to dismiss (except Reports export-generating dialog, which prevents Escape and outside dismiss). Titles via `DialogTitle` / `AlertDialogTitle` / `SheetTitle`.

### Live regions / announcements

Dedicated `aria-live` regions for timer or toasts: **Not implemented in current project.** Sonner manages its own toast presentation.

### Skip links

**Not implemented in current project.**

### Landmark structure

- Student/admin headers use `<header>`; content in `<main>` on student pages, admin layout, quiz.
- Admin sidebar: `<aside>` + `<nav>` for links.
- Login pages: no `<main>` landmark; centered div structure.

### Color and status

- Status conveyed with Badge text **and** tone colors (`labels.ts` + Badge).
- Timer warn/critical changes color **and** motion pulse (not color alone for critical urgency).
- Root `DESIGN.md` states WCAG AA intent; no automated a11y audit artifacts in `web/`.

### Motion

- Framer-motion used for nav pill, headers, tiles, timer pulse.
- `prefers-reduced-motion` handling: **Not implemented in current project.**

### Keyboard

See [UI_BEHAVIOR.md](./UI_BEHAVIOR.md) keyboard section. Custom app-wide shortcut map: **Not implemented in current project.**

### Forms

- Native `required`, `type="email"`, `type="password"`, `minLength`, `pattern`, `title` on registration ID fields.
- Errors: inline text (login) or Sonner (admin); not always associated via `aria-describedby` / `aria-invalid`.

### Tables

- Semantic `<table>` via Table primitives. Row click on assessments table is mouse-oriented; no keyboard row-activation handler beyond native focusable controls in cells.

### Images

- Decorative quiz stem: empty alt.
- Option images: labeled alt when `image_selection`.

---

## Explicit absences

| Capability | Status |
|------------|--------|
| axe/jest-axe / Storybook a11y in repo | **Not implemented in current project.** |
| Screen-reader-only `.sr-only` utility usage across app | **Not implemented in current project** (no `sr-only` class usages found in pages). |
| Focus restore custom logic beyond Radix | **Not implemented in current project.** |
| High-contrast theme mode | **Not implemented in current project.** |
| Font size user preference UI | **Not implemented in current project.** |
| `aria-live` for countdown | **Not implemented in current project.** |

---

## Design document notes (DESIGN.md)

- Maintain WCAG AA contrast (design requirement).
- Touch targets ≥ 44px on student mobile (design requirement; CSS does not add a separate 44px override — see [RESPONSIVE_BEHAVIOR.md](./RESPONSIVE_BEHAVIOR.md)).
- Timer: label + color (never color alone) — implemented via numeric timer text + tone classes + motion.
