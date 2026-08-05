# Frontend Architecture

Source basis: `web/src/**`, `web/vite.config.ts`, `web/components.json`, `web/package.json`, root `DESIGN.md`.

Related: [ROUTING.md](./ROUTING.md) · [STATE_MANAGEMENT.md](./STATE_MANAGEMENT.md) · [COMPONENT_LIBRARY.md](./COMPONENT_LIBRARY.md) · [THEMING.md](./THEMING.md) · [PAGE_DOCUMENTATION.md](./PAGE_DOCUMENTATION.md)

## Stack

| Layer | Choice | Evidence |
|-------|--------|----------|
| Runtime | React 19 + TypeScript | `web/package.json` |
| Bundler / dev server | Vite 8, port **5173**, host `0.0.0.0` | `web/vite.config.ts`, `web/package.json` |
| Styling | Tailwind CSS v4 via `@tailwindcss/vite`; CSS variables in `web/src/index.css` | `web/vite.config.ts`, `web/src/index.css` |
| UI primitives | shadcn “new-york” style, Radix, lucide icons | `web/components.json`, `web/src/components/ui/*` |
| Routing | `react-router-dom` `BrowserRouter` | `web/src/App.tsx` |
| Server state | TanStack React Query v5 | `web/src/lib/query-client.ts`, `web/src/App.tsx` |
| Toasts | Sonner (`Toaster` + `toast`) | `web/src/App.tsx`, page imports |
| Motion | `framer-motion` | assessment timer, admin nav pill, dashboard tiles, `PageHeader` |
| Forms | Controlled React state + native HTML constraints | pages under `web/src/pages/**` |
| Schema validation libs | **Not implemented in current project.** No Zod, no React Hook Form in `web/package.json` or `web/src` | |

Node engine: `>=24` (`web/package.json`).

## Entry and provider tree

```
main.tsx
  StrictMode
    App
      QueryClientProvider (queryClient)
        ThemeProvider
          AuthProvider
            BrowserRouter
              Suspense (RouteFallback “Loading…”)
                Routes …
            Toaster (richColors, top-right, closeButton)
```

Files: `web/src/main.tsx`, `web/src/App.tsx`, `web/src/lib/query-client.ts`, `web/src/lib/theme.tsx`, `web/src/lib/auth.tsx`.

`web/src/App.css` exists (Vite starter styles) but is **not imported** by `main.tsx`. Global styles come only from `web/src/index.css`.

## Path alias

Vite resolves `@` → `web/src` (`web/vite.config.ts`). `components.json` aliases match: `components`, `utils`, `ui`, `lib`, `hooks`.

## Code splitting

All route page modules are `React.lazy` imports in `web/src/App.tsx`. Vite build splits vendor chunks (`react-vendor`, `query`, `motion`, `radix`, `date`) via `build.rolldownOptions.output.codeSplitting.groups` in `web/vite.config.ts`.

Suspense fallback: centered muted “Loading…” (`RouteFallback` in `App.tsx`).

## Dev proxy

| Prefix | Target |
|--------|--------|
| `/api` | `http://localhost:3000` |
| `/uploads` | `http://localhost:3000` |

`VITE_API_URL` (optional) prefixes API/asset URLs in `web/src/lib/api.ts`. Empty string uses same-origin + proxy in dev.

## Application shells

| Shell | Structure | File |
|-------|-----------|------|
| Student | Sticky header (brand, name, theme, notifications, avatar, logout) + main `max-w-5xl` | `student-dashboard.tsx`, `student-assessment-detail.tsx` |
| Assessment (quiz) | Sticky header (subject, progress, theme, timer) + `max-w-3xl` card; no sidebar | `assessment.tsx` |
| Admin | Desktop: `md:grid-cols-[260px_1fr]` sidebar + sticky header + `<Outlet />`. Mobile: hamburger opens left `Sheet` nav | `admin/layout.tsx` |
| Auth | Centered `max-w-md` card + absolute `ThemeToggle` | `student-login.tsx`, `admin-login.tsx` |

Admin nav links (sidebar): Dashboard, Students, Assessments, Users, Reports, Settings. Questions are **not** a top-level nav item; they nest under assessments.

## Auth model (frontend)

- Access token + user in `sessionStorage` key `levelup.auth` (`web/src/lib/auth.tsx`).
- Refresh via `POST /api/auth/refresh` with `credentials: 'include'` (HttpOnly cookie); bootstraps when sessionStorage empty.
- `api()` attaches `Authorization: Bearer`, retries once after refresh on 401 (except login/refresh paths).
- Auth failure handler clears session and shows Sonner error (including `SESSION_KICKED` / `REFRESH_REUSE` messages).
- Role guards are per-page / layout `<Navigate>` checks — see [ROUTING.md](./ROUTING.md).

## Data access

- JSON/blob HTTP via `api()` and occasional raw `fetch` for multipart uploads/exports (`web/src/lib/api.ts` + pages).
- React Query for lists/details; mutations invalidate query keys (see [STATE_MANAGEMENT.md](./STATE_MANAGEMENT.md)).
- Quiz attempt session flags in `sessionStorage` via `web/src/lib/quiz-session.ts`.

## Feature map (frontend)

| Area | Pages / modules |
|------|-----------------|
| Student auth | `student-login.tsx` |
| Admin auth (+ TOTP step) | `admin-login.tsx` |
| Student assessments list / rounds | `student-dashboard.tsx`, `student-assessment-detail.tsx` |
| Live quiz | `assessment.tsx` |
| Completion screens | `complete.tsx` (`SubjectCompletePage`, `AssessmentCompletePage`) |
| Admin CRUD | students, assessments, nested questions, users, settings, reports |
| Notifications | `notification-bell.tsx` (poll 30s) |
| Theme | `theme.tsx`, `theme-toggle.tsx` |

Teacher, parent, signup, public marketing site: **Not implemented in current project.**

## Design system alignment

Product design intent is described in root `DESIGN.md` (forest green, mint canvas, student focus vs admin density). Runtime tokens live in `web/src/index.css` (light + `.dark`). Documented in [THEMING.md](./THEMING.md).

## Directory layout (`web/src`)

```
web/src/
  App.tsx                 # providers, routes, Toaster
  main.tsx                # StrictMode + root render
  index.css               # Tailwind + theme tokens
  App.css                 # unused starter CSS (not imported)
  pages/                  # route screens (student + admin/)
  components/
    ui/                   # shadcn/Radix primitives
    admin/                # PageHeader, DataTable, pagination, QueryState
    confirm-dialog.tsx
    notification-bell.tsx
    theme-toggle.tsx
  lib/                    # api, auth, theme, query-client, labels, media, …
  hooks/                  # use-debounce.ts
```

## Out of scope / absent

| Capability | Status |
|------------|--------|
| SSR / RSC | **Not implemented in current project.** (`components.json` `"rsc": false`) |
| Global Redux/Zustand store | **Not implemented in current project.** |
| Zod / React Hook Form | **Not implemented in current project.** |
| Drawer component | **Not implemented in current project.** Side panels use `Sheet`. |
| Service worker / PWA | **Not implemented in current project.** |
| i18n | **Not implemented in current project.** |
| Analytics event SDK | **Not implemented in current project.** |
| Unit/e2e test suite under `web/` | **Not implemented in current project.** |
