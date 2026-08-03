---
name: Admin UX Compatibility Pass
overview: Fix logout/session false positives, polish login + theme support, make grades/subjects and question media fully manageable in admin, humanize question types and durations, and allow republishing closed assessments—aligning LevelUp with reference-app patterns while keeping the existing API/domain model.
todos:
  - id: auth-logout-session
    content: Add User.lastLoginAt, logout API, time-window ACTIVE_SESSION; wire web logout
    status: completed
  - id: theme-system
    content: CSS variables light/dark + ThemeProvider toggle across SPA
    status: completed
  - id: login-polish
    content: Restyle admin + student login for theme-aware clarity
    status: completed
  - id: settings-grades-subjects
    content: Settings UI create/edit/activate grades and subjects; filter active in selects
    status: completed
  - id: question-types-media
    content: Human type labels; image upload + URL; persist content.imageUrl/images
    status: completed
  - id: duration-republish
    content: formatDuration in reports; allow Publish on closed assessments
    status: completed
isProject: false
---

# Admin UX Compatibility Pass

## Defaults locked

- **Theme:** light/dark toggle for the **whole SPA** (admin + student), persisted in `localStorage`, default follows `prefers-color-scheme`.
- **Login polish:** both [`web/src/pages/admin-login.tsx`](web/src/pages/admin-login.tsx) and [`web/src/pages/student-login.tsx`](web/src/pages/student-login.tsx).
- **Grades/subjects:** create / edit / activate-deactivate (no hard delete — avoids breaking FKs on students/questions/assessments).
- **Reference apps:** read-only inspiration for media UX, labels, and time display — **not** a Bootstrap port.

## 1. Logout no longer false-triggers “signed in elsewhere”

**Root cause:** logout is client-only ([`web/src/lib/auth.tsx`](web/src/lib/auth.tsx)); admin ACTIVE_SESSION is `sessionVersion > 0 && !force` ([`api/src/modules/auth/routes.ts`](api/src/modules/auth/routes.ts)), so after first login every clean re-login needs force.

**Fix:**
- Prisma migration: add `User.lastLoginAt DateTime?` (mirror `Student`).
- Admin login ACTIVE_SESSION only when `sessionVersion > 0` **and** `lastLoginAt` within JWT window (8h), same pattern as student login.
- On successful admin login: set `lastLoginAt = now`, increment `sessionVersion`.
- New `POST /api/auth/logout` (Bearer required): increment `sessionVersion` (invalidate JWT) and set `lastLoginAt = null`.
- Web `logout()`: call logout API (best-effort), then clear local storage; same for student.

## 2. Login pages polish

Rebuild admin + student login into one composed layout:
- Centered brand hero (“LevelUp”), single card, theme-aware surfaces (`bg-background` / `text-foreground` / borders).
- Clear force-session and TOTP states; loading button; no dense stacked errors.
- Respect dark/light tokens so text/contrast stay correct.

## 3. Human question types

Replace raw enum strings in the questions admin UI with a shared map, e.g. in [`web/src/lib/question-types.ts`](web/src/lib/question-types.ts):

| value | label |
|-------|--------|
| `single_mcq` | Single choice |
| `multiple_mcq` | Multiple choice |
| `true_false` | True / False |
| `numerical` | Numerical |
| `short_text` | Short text |
| `long_text` | Long text |
| `image_mcq` | Image multiple choice |
| `image_selection` | Image selection |

Use labels in the Select, table Badge, and reports. Keep API enum values unchanged.

## 4. Dynamic grades & subjects (Settings)

API already has CRUD-lite in [`api/src/modules/settings/routes.ts`](api/src/modules/settings/routes.ts). Extend Settings UI in [`web/src/pages/admin/settings.tsx`](web/src/pages/admin/settings.tsx):

- Grades: add (label + level), rename, toggle active.
- Subjects: add (code + name), rename, toggle active.
- Toasts + sheet/dialog forms; inactive items still visible with badge so admins can re-enable.
- Ensure create/edit forms elsewhere (students, questions, assessments) only offer **active** grades/subjects in selects (filter `isActive`).

## 5. Themes (dark / light)

- Refactor [`web/src/index.css`](web/src/index.css) to CSS variables under `:root` and `.dark` (shadcn pattern); map Tailwind theme colors to those variables.
- Add `ThemeProvider` + toggle (sun/moon) in admin header and on login pages; student shell gets the same toggle.
- Replace hardcoded ink/flat colors that ignore theme (e.g. leftover `text-ink`, `bg-brand-*` on chrome) with semantic tokens so body text, muted text, borders, and cards flip correctly.
- Persist `levelup.theme` = `light` | `dark` | `system`.

## 6. Question images: upload + external URL

Wire existing `POST /api/questions/upload-image` into the questions Sheet ([`web/src/pages/admin/questions.tsx`](web/src/pages/admin/questions.tsx)):

- Fields: **Image URL** (https / `/uploads/...`) + **Upload** file button → sets `content.imageUrl`.
- Preview + clear.
- For `image_selection`: support option image URLs list (pipe-separated or repeatable rows) → `content.images[]` (already used by student UI).
- Normalize Google Drive share links to thumbnail URLs (quiztel pattern) in a small `resolveMediaUrl()` helper used by admin preview + [`web/src/pages/assessment.tsx`](web/src/pages/assessment.tsx).
- Persist `imageUrl` / `images` in create/PATCH body (today only `text` + `options` are saved).

## 7. Human-readable durations

Add `formatDuration(ms)` in [`web/src/lib/format.ts`](web/src/lib/format.ts) → e.g. `45s`, `2m 15s`, `1h 3m`.

Use in [`web/src/pages/admin/reports.tsx`](web/src/pages/admin/reports.tsx) for `timeSpentMs` and `avgTimeMs` (currently shown as `… ms`). Keep storing ms in the DB.

## 8. Republish closed assessments

- API: keep `POST /:id/publish` but allow `draft | closed → published`; optionally add `POST /:id/reopen` as alias to published (or document publish as reopen). Guard: reject only if already published (idempotent OK).
- UI ([`web/src/pages/admin/assessments.tsx`](web/src/pages/admin/assessments.tsx)): show **Publish** for `draft` **and** `closed`; keep **Close** for `published`. Toast on success.

```mermaid
flowchart LR
  draft --> published
  published --> closed
  closed --> published
```

## Implementation order

1. Auth logout + `lastLoginAt` (unblocks daily use)
2. Theme tokens + ThemeProvider (so login polish lands on correct surfaces)
3. Login polish
4. Settings grades/subjects UI
5. Question types + media + student resolveMediaUrl
6. Duration formatting
7. Assessment republish

## Out of scope

- Editing `reference-apps/`
- Azure SAS / S3 production wiring (keep local `/uploads` + external HTTPS URLs)
- Full student assessment visual redesign beyond theme + media URL handling
- Hard-deleting grades/subjects with cascade
