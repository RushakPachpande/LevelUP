# State Management

Source: `web/src/lib/auth.tsx`, `theme.tsx`, `query-client.ts`, `api.ts`, `quiz-session.ts`, `hooks/use-debounce.ts`, and React Query / `useState` usage in pages.

Related: [FRONTEND_ARCHITECTURE.md](./FRONTEND_ARCHITECTURE.md) · [ROUTING.md](./ROUTING.md) · [UI_BEHAVIOR.md](./UI_BEHAVIOR.md)

## Overview

| Concern | Mechanism |
|---------|-----------|
| Auth session | React Context `AuthProvider` + `sessionStorage` |
| Theme preference | React Context `ThemeProvider` + `localStorage` |
| Server data | TanStack React Query (`QueryClientProvider`) |
| Ephemeral UI | Component `useState` / `useRef` |
| Quiz SPA enter/reload | `sessionStorage` via `quiz-session.ts` |
| Debounced search input | `useDebounce` hook |

Global Redux, Zustand, Jotai, Recoil: **Not implemented in current project.**  
Zod + React Hook Form form store: **Not implemented in current project.**

---

## Auth state (`web/src/lib/auth.tsx`)

### Shape

```ts
{
  token: string | null;
  user: AuthUser | null;
  ready: boolean;
  loginStudent(registrationId, force?): Promise<{ requiresForce?; assessmentInProgress? }>;
  loginAdmin(email, password, totpCode?, options?): Promise<{ totpRequired?; requiresForce? }>;
  logout(): Promise<void>;
  setSession(token, user): void;
  updateUser(patch): void;
}
```

`AuthUser` fields used by UI: `id`, `name`, `role`, `email?`, `registrationId?`, `totpEnabled?`, `schoolId?`, `avatarUrl?`, `grade?`, `school?`.

### Persistence

- Key: `levelup.auth` in **sessionStorage** (JSON `{ token, user }`).
- On clear: also removes legacy `localStorage` key of same name.
- Access token bound into `api` via `bindAccessToken` getter/setter; refresh updates token in storage.

### Boot

1. If sessionStorage has token+user → `ready = true`.
2. Else `tryBootstrapSession()` → `POST /api/auth/refresh` with credentials; if token+user returned → `setSession`.
3. Always ends with `ready = true`.

### Session lifecycle

- `setSession` / `clearLocal` call `clearQueryCache()`.
- `logout` best-effort `POST /api/auth/logout` then clear.
- `setAuthFailureHandler` on 401 after failed refresh: clear local; toast for `SESSION_KICKED`, `REFRESH_REUSE`, or generic expiry.

### Force / TOTP returns

Student login: codes `ACTIVE_SESSION` / `ACTIVE_ASSESSMENT` → `{ requiresForce, assessmentInProgress }` without throwing.  
Admin login: `TOTP_REQUIRED` → `{ totpRequired }`; `ACTIVE_SESSION` → `{ requiresForce }`.

Hook: `useAuth()` throws if outside provider.

---

## Theme state (`web/src/lib/theme.tsx`)

| Field | Meaning |
|-------|---------|
| `theme` | `'light' \| 'dark' \| 'system'` preference |
| `resolved` | applied `'light' \| 'dark'` |
| `setTheme` | persist preference |
| `toggle` | flips resolved light ↔ dark (sets preference to that value, not `system`) |

- Storage key: `levelup.theme` in **localStorage**.
- Default load if invalid/missing: `'light'`.
- Applies `document.documentElement.classList.toggle('dark', …)` and `style.colorScheme`.
- Listens to `prefers-color-scheme` when preference is `system`.

`ThemeToggle` only calls `toggle` (does not expose a three-way system picker in the UI).

---

## React Query (`web/src/lib/query-client.ts`)

Default options:

| Option | Value |
|--------|-------|
| `staleTime` | 15_000 ms |
| `retry` | max 1; **no retry** if error has `status === 401` |
| `refetchOnWindowFocus` | `false` |

`clearQueryCache()` → `queryClient.clear()` on logout / new session.

### Query keys (exhaustive from pages/components)

| Key | Consumer |
|-----|----------|
| `['student-dashboard', userId]` | Student dashboard |
| `['student-assessment', userId, assessmentId]` | Student assessment detail |
| `['attempt-current', attemptId, userId]` | Assessment quiz |
| `['notifications', userId]` | NotificationBell (interval 30s) |
| `['admin-dashboard']` | Admin dashboard |
| `['grades']` | Students, assessments, settings |
| `['subjects']` | Assessments, settings |
| `['student-school-names']` | Students |
| `['students', searchQ, gradeFilter, schoolFilter, page, limit]` | Students |
| `['assessments']` | Assessments list |
| `['assessment', assessmentId]` | Detail + questions context |
| `['questions', gradeId, subjectId, searchQ, page, limit]` | Questions |
| `['admin-users']` | Users |
| `['report-filters', assessmentId]` | Reports |
| `['report-list', type, gradeId, assessmentId, subjectId, searchQ, page, limit]` | Reports |
| `['report-student', selectedStudentId]` | Reports detail |
| `['review-queue']` | Reports |
| `['auth-sessions', userId]` | Settings |
| `['trusted-devices', userId]` | Settings |

### Placeholder / keepPreviousData

Students list, questions list, reports list use `placeholderData: keepPreviousData` for pagination/search stability.

### Invalidation patterns

Mutations toast then `invalidateQueries` for related keys (students, assessments, questions, users, grades, subjects, report-*, review-queue, notifications, auth-sessions, trusted-devices, student-dashboard / student-assessment after start/answer).

Admin dashboard key on prune: `['dashboard']` is invalidated in `reports.tsx` prune success (note: dashboard query key is `['admin-dashboard']` — the prune handler passes `['dashboard']` as written in source).

---

## API client state (`web/src/lib/api.ts`)

Module-level:

- `getAccessToken` / `setAccessToken` bound by AuthProvider
- Single-flight `refreshPromise` for `POST /api/auth/refresh`
- `authFailureHandler` for post-refresh 401

`api()` supports JSON and blob responses; FormData skips auto Content-Type JSON header. Always `credentials: 'include'`.

---

## Quiz session storage (`web/src/lib/quiz-session.ts`)

| Key | Values |
|-----|--------|
| `levelup-quiz:${attemptId}` | `'entering'` then `'active'` |
| `levelup-quiz-promoted:${attemptId}` | timestamp string |

Functions: `markQuizEntering`, `promoteQuizSession` / `markQuizActive`, `clearQuizSession`, `isQuizPageReload` (requires status `active`, navigation type `reload`, and promotion age ≥ 500ms to ignore Strict Mode remount).

---

## Local UI state (patterns)

Pages hold form drafts, sheet/dialog open flags, filters, pagination, loading flags in `useState`. Quiz page additionally uses refs for `startedAt`, `autoSubmitLock`, `reloadHandled`, and state for answers / clock offset / remaining ms.

Search fields often pair with `useDebounce(value, 300|400)` (`web/src/hooks/use-debounce.ts`).

---

## URL state

- Route params: `assessmentId`, `attemptId`, `subjectId` via `useParams`.
- Search: `assessmentId` on subject-complete via `useSearchParams`.
- Filters/pagination for admin tables live in component state, not the URL.

---

## Absent

| Pattern | Status |
|---------|--------|
| Persist React Query cache | **Not implemented in current project.** |
| Optimistic updates | **Not implemented in current project.** |
| Global UI store (modals queue) | **Not implemented in current project.** |
| Context for notifications beyond Query | **Not implemented in current project.** |
