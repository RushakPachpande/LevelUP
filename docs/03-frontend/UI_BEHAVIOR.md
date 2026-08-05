# UI Behavior

Source: page and component implementations under `web/src`. Related: [PAGE_DOCUMENTATION.md](./PAGE_DOCUMENTATION.md) · [ACCESSIBILITY.md](./ACCESSIBILITY.md) · [FORMS_AND_VALIDATION.md](./FORMS_AND_VALIDATION.md) · [STATE_MANAGEMENT.md](./STATE_MANAGEMENT.md).

## Global

### Toasts (Sonner)

Host: `<Toaster richColors position="top-right" closeButton />` in `web/src/App.tsx`.

Used via `toast.success`, `toast.error`, `toast.message` across auth kick, admin CRUD, imports, uploads, reports, settings, assessment start failures, etc.

Inline form errors (login pages) use destructive bordered `<p>` instead of toast.

### Route loading

Lazy route Suspense shows centered muted “Loading…”. Auth `ready === false` shows the same pattern on login pages and AdminLayout.

### Confirmations

Destructive or high-impact actions use `ConfirmDialog` (AlertDialog): force login, logout, deactivate, publish/close, sample downloads, export Excel, etc.

---

## Auth UX

### Student force session

If login returns `requiresForce`:

- Assessment in progress: destructive dialog explaining discard of unfinished attempt.
- Otherwise: active session takeover warning.

Confirm → `loginStudent(..., true)`.

### Admin TOTP

Credentials submit may return `totpRequired` → step switches to authenticator code + remember-device checkbox. Active session dialog can appear before or after depending on API codes.

### Session kick

Auth failure handler toasts:

- `REFRESH_REUSE`: “Signed out — session was compromised…”
- `SESSION_KICKED`: “Signed out — this account was used on another device.”
- Else: `err.message` or “Session expired…”

Clears local session.

---

## Student shells

### Logout

ConfirmDialog: incomplete subject attempts discarded if leave before submit. Calls `logout()`.

### Notifications

30s poll; unread badge; mark one / mark all read. Empty: “No notifications”.

### Assessment list / detail

- Status chips via `progressStatusLabel` / `progressStatusTone`.
- Start subject: button spinner on that row; toast on failure; invalidates dashboard queries; sets quiz entering flag.

---

## Assessment (quiz) behavior (`assessment.tsx`)

### Forward-only

One question at a time. No back, skip, or question browser UI.

### Submit

“Submit & next” → `POST .../answer`. Pending label “Saving…”. On `subjectComplete` or `expired` → clear quiz session, invalidate student queries, navigate subject-complete.

### Timer

- Display `MM:SS` from `deadlineAt` minus (now + clockOffset from `serverNow`).
- Tones (`timerTone`): ≤2 min critical (red, pulse scale+opacity); ≤5 min warn (amber, pulse); else calm.
- `framer-motion` animates pulse when warn/critical.
- When displayed remaining ≤ 0: re-fetch `/current`; if server says expired/autoSubmitted/completed → leave to subject-complete. Client does not submit answers on its own for expiry.

### Reload discard

If sessionStorage status is `entering` on mount → promote to `active`.  
If `isQuizPageReload` → discard `POST .../discard`, show “Leaving assessment…”, navigate to assessment detail (or subject-complete if expired) or `/student` on error.

### Anti-cheat surface

- Root `select-none`; `onCopy` preventDefault.
- Document `paste` preventDefault while enabled.
- Text inputs use `select-text` / own paste prevent on textarea.

### Device metadata on answer

Sends `browser` (userAgent), `device` (`mobile` if Mobi|Android else `desktop`), `networkState` from `navigator.connection?.effectiveType` when present.

---

## Admin shell behavior (`admin/layout.tsx`)

### Nav

Active link: primary filled pill via `motion.span` `layoutId="admin-nav-pill"` spring transition.

### Avatar menu

Upload photo / change / remove; change password sheet; log out confirm. Max avatar size shown as text (`formatMb(5MB)`).

### Mobile

Menu icon opens left Sheet with same NavLinks; Log out button opens confirm.

---

## Admin list patterns

Common across Students, Assessments, Questions, Users, Reports:

| Pattern | Behavior |
|---------|----------|
| Loading | DataTable skeleton rows or page Skeletons |
| Error | `RetryBlock` with refetch |
| Empty | Dashed empty state; often CTA button |
| Search | Debounced 300–400ms; resets page to 1 |
| Pagination | AdminPagination 10/20/50 |
| Mutations | Sonner success/error; invalidate queries |

### Students

Import CSV/Excel (15MB); sample download via confirm then `<a>` to API samples. Deactivate confirm; activate without confirm (direct mutate).

### Assessments

Client-side filter of full list. Row click opens detail. Subject order: HTML5 drag-and-drop + move up/down buttons. Publish/close confirm.

### Questions

Import results Dialog with kind success/warning/error, issues list, tip. Image upload via ephemeral file input. Sample Excel confirm.

### Users

Cannot deactivate self from row action. Reset password sheet requires length ≥ 8 to enable submit.

### Reports

Custom tab buttons. Export: confirm → non-dismissible “Generating report…” AlertDialog → blob download. Prune: password AlertDialog; Enter key submits when password non-empty. Review queue: score mutation toasts “Score saved”. Filter gate message: “Select the required filters to load this report.”

### Settings

TOTP QR + code enable; replace requires password sheet when `TOTP_REPLACE_REQUIRED`; disable sheet with password+code. Session revoke / forget device with toasts. Grade/subject deactivate confirms.

---

## Framer Motion usage

| Location | Effect |
|----------|--------|
| `PageHeader` | initial opacity 0 / y 8 → animate in |
| Admin nav active pill | shared `layoutId` spring |
| Admin dashboard tiles | staggered fade/slide |
| Assessment timer | pulse scale/opacity when warn/critical |

---

## Keyboard behavior (explicit in source)

| Behavior | Where |
|----------|-------|
| Enter submits prune when password filled | `reports.tsx` `onKeyDown` on prune password Input |
| Escape / outside click blocked | Export generating AlertDialog (`onEscapeKeyDown` / `onPointerDownOutside` / `onInteractOutside` preventDefault) |
| Native form submit on Enter | Standard HTML forms (login, sheets, dialogs) |
| Radix focus trap / Escape close | Dialog, Sheet, AlertDialog, Select, Dropdown, Popover (library defaults) |

Global keyboard shortcuts (e.g. `?` help, cmd-k): **Not implemented in current project.**

---

## Loading / empty / error inventory (summary)

| Screen | Loading | Empty | Error |
|--------|---------|-------|-------|
| Logins | Auth ready | — | Inline error |
| Student dashboard | Skeletons | No assessments… | RetryBlock |
| Student assessment | Skeletons | (subjects list from API) | RetryBlock |
| Quiz | “Loading question…” / leaving | — | Navigate away on discard fail |
| Completes | — | — | — |
| Admin dashboard | Skeletons | No activity yet | RetryBlock |
| Students / assessments / questions / users | DataTable skeletons | Contextual empty + CTA | RetryBlock |
| Reports | Skeletons / tables | Filter prompt / empty rows | Query error handling in UI |
| Settings | Skeletons in cards | No grades/subjects yet | Toasts on mutation fail |

---

## Modals / sheets / dialogs inventory

| Overlay | Locations |
|---------|-----------|
| ConfirmDialog | Logins force; student/admin logout; students deactivate/sample; assessments status; assessment detail status; questions sample; users deactivate; reports export; settings grade/subject deactivate |
| Dialog | Edit student; edit admin; questions import result |
| Sheet | Admin mobile nav; change password; create student; create/edit assessment; create/edit question; create admin; reset password; settings TOTP replace/disable; grade/subject forms |
| AlertDialog (raw) | Reports generating; reports prune |
| DropdownMenu | Notifications; admin avatar; student samples |

Drawer: **Not implemented in current project.**
