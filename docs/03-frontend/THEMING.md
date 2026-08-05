# Theming

Source: `web/src/index.css`, `web/src/lib/theme.tsx`, `web/src/components/theme-toggle.tsx`, root `DESIGN.md`, `web/components.json`.

Related: [FRONTEND_ARCHITECTURE.md](./FRONTEND_ARCHITECTURE.md) · [COMPONENT_LIBRARY.md](./COMPONENT_LIBRARY.md) · [ACCESSIBILITY.md](./ACCESSIBILITY.md)

## Design intent (DESIGN.md)

Institutional light interface: forest-green brand, soft mint canvas, sparse gold accent `#c9a227` in design doc (runtime CSS uses mint secondary/accent tokens; gold accent is specified in DESIGN.md but **not** defined as a CSS variable in `index.css`).

DESIGN.md color map:

| Name | Hex |
|------|-----|
| Primary | `#17634a` |
| Secondary | `#e8f3ee` |
| Surface | `#f4f8f6` |
| On-surface | `#14211c` |
| Accent (Fureinc gold) | `#c9a227` |
| Error | `#b91c1c` |
| Warn | `#b45309` |
| Card | `#ffffff` |
| Borders | `#d7e3dc` |

Typography in DESIGN.md suggests DM Sans; runtime fonts differ (see below).

---

## Runtime theme system

### Provider

`ThemeProvider` (`web/src/lib/theme.tsx`):

- Modes: `light` | `dark` | `system`
- Persist: `localStorage` key `levelup.theme`
- Default if missing/invalid: `light`
- Applies `.dark` class on `<html>` and `colorScheme` style
- `ThemeToggle` toggles resolved light ↔ dark (does not cycle through `system` in the UI)

### CSS architecture

`web/src/index.css`:

1. `@import "tailwindcss"`
2. `@theme { … }` maps Tailwind color/radius/font tokens to CSS variables
3. `:root { … }` light values
4. `.dark { … }` dark values
5. Body radial-gradient ambient glow using `--bg-glow-1` / `--bg-glow-2`
6. Theme-aware scrollbar styling

shadcn config (`components.json`): `cssVariables: true`, `baseColor: "neutral"`, css file `src/index.css`.

---

## Token tables

### Light (`:root`)

| Token | Value |
|-------|-------|
| `--background` | `#f4f8f6` |
| `--foreground` | `#14211c` |
| `--card` / `--popover` | `#ffffff` |
| `--card-foreground` / `--popover-foreground` | `#14211c` |
| `--primary` | `#17634a` |
| `--primary-foreground` | `#f7fffb` |
| `--secondary` | `#e8f3ee` |
| `--secondary-foreground` | `#114c39` |
| `--muted` | `#eef3f0` |
| `--muted-foreground` | `#5b6b64` |
| `--accent` | `#d9ebe3` |
| `--accent-foreground` | `#114c39` |
| `--destructive` | `#b91c1c` |
| `--destructive-foreground` | `#ffffff` |
| `--border` / `--input` | `#d7e3dc` |
| `--ring` | `#1f7a5c` |
| `--brand-50` | `#eef7f4` |
| `--brand-100` | `#d5ebe3` |
| `--brand-500` | `#1f7a5c` |
| `--brand-600` | `#17634a` |
| `--brand-700` | `#114c39` |
| `--warn` | `#b45309` |
| `--bg-glow-1` | `#d5ebe3` |
| `--bg-glow-2` | `#e7eefc` |

### Dark (`.dark`)

| Token | Value |
|-------|-------|
| `--background` | `#0f1714` |
| `--foreground` | `#e8f0ec` |
| `--card` / `--popover` | `#17211d` |
| `--primary` | `#3dba8c` |
| `--primary-foreground` | `#062016` |
| `--secondary` | `#1e2d27` |
| `--muted` | `#1a2621` |
| `--muted-foreground` | `#9aada4` |
| `--accent` | `#243530` |
| `--destructive` | `#ef4444` |
| `--border` / `--input` | `#2a3a33` |
| `--ring` | `#3dba8c` |
| `--brand-*` | dark greens (`#1a2e26` … `#259266`) |
| `--warn` | `#f59e0b` |
| `--bg-glow-1` / `--bg-glow-2` | `#1a2e26` / `#1a2438` |

Aliases in `@theme`: `--color-ink` → foreground; `--color-danger` → destructive; `--color-surface` → background; `--color-warn` → warn.

### Radii (`@theme`)

| Token | Value |
|-------|-------|
| `--radius-sm` | `0.375rem` |
| `--radius-md` | `0.5rem` |
| `--radius-lg` | `0.75rem` |
| `--radius-xl` | `1rem` |

DESIGN.md rounded.md = 8px; components commonly use `rounded-lg` (maps to theme radius).

### Fonts (`@theme`)

| Token | Stack |
|-------|-------|
| `--font-sans` | `"Segoe UI", "Helvetica Neue", Arial, sans-serif` |
| `--font-display` | `"Trebuchet MS", "Segoe UI", sans-serif` |

Body uses `font-family: var(--font-sans)`. Display headings use Tailwind `font-display` class in pages.

Google Fonts / DM Sans loading: **Not implemented in current project.**

---

## Body background

```css
background:
  radial-gradient(circle at top left, var(--bg-glow-1) 0%, transparent 42%),
  radial-gradient(circle at top right, var(--bg-glow-2) 0%, transparent 32%),
  var(--background);
```

Transition: `background-color` and `color` 0.2s ease.

Student dashboard / quiz also paint an absolute `aria-hidden` layer with similar ellipse gradients.

---

## Component consumption

Tailwind semantic classes: `bg-background`, `text-foreground`, `bg-card`, `bg-primary`, `text-muted-foreground`, `border-border`, `bg-secondary`, `text-destructive`, `bg-brand-100`, `text-warn`, `hover:bg-brand-700` (Button), etc.

Badge tones map to brand / amber / red utility classes (`badge.tsx`).

Timer critical/warn in quiz use explicit `red-*` / `amber-*` Tailwind classes with dark variants (not only CSS variables).

---

## Brand marks in UI

- Uppercase tracked “LevelUp” text on login, student header, admin sidebar (`text-primary`).
- “by Fureinc” attribution on login: **Not implemented in current project** (DESIGN.md optional note only).
- Gold accent as a CSS token: **Not implemented in current project.**

---

## Dark mode coverage

Dark mode is a first-class CSS theme. Toggle available on login pages, student shells, quiz header, admin header. Preference persistence in `localStorage`.

Forced-colors / high-contrast mode: **Not implemented in current project.**

---

## Unused starter CSS

`web/src/App.css` contains Vite template styles referencing different variables (`--accent-bg`, `--text-h`, etc.) and is **not imported**. Not part of the live theme.
