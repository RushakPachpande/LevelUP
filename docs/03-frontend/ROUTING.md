# Routing

Source: `web/src/App.tsx` and per-page `<Navigate>` / `useNavigate` / `Link` usage.

Related: [PAGE_DOCUMENTATION.md](./PAGE_DOCUMENTATION.md) · [FRONTEND_ARCHITECTURE.md](./FRONTEND_ARCHITECTURE.md) · [STATE_MANAGEMENT.md](./STATE_MANAGEMENT.md)

## Router

- Library: `react-router-dom` v7
- Mode: `BrowserRouter` (HTML5 history)
- Lazy routes: every page component via `React.lazy` + `Suspense`
- Catch-all: `path="*"` → `<Navigate to="/login" replace />`

## Complete route table

| Path | Component | Lazy import | Notes |
|------|-----------|-------------|-------|
| `/` | Navigate → `/login` | — | replace |
| `/login` | `StudentLoginPage` | `pages/student-login` | |
| `/student` | `StudentDashboardPage` | `pages/student-dashboard` | |
| `/student/assessments/:assessmentId` | `StudentAssessmentDetailPage` | `pages/student-assessment-detail` | |
| `/student/assessment/:attemptId` | `AssessmentPage` | `pages/assessment` | singular `assessment` |
| `/student/subject-complete` | `SubjectCompletePage` | `pages/complete` | optional `?assessmentId=` |
| `/student/complete` | `AssessmentCompletePage` | `pages/complete` | |
| `/admin/login` | `AdminLoginPage` | `pages/admin-login` | |
| `/admin` | `AdminLayout` | `pages/admin/layout` | nested outlet |
| `/admin` (index) | `AdminDashboardPage` | `pages/admin/dashboard` | |
| `/admin/students` | `StudentsPage` | `pages/admin/students` | |
| `/admin/questions` | Navigate → `/admin/assessments` | — | replace; no top-level questions UI |
| `/admin/assessments` | `AssessmentsPage` | `pages/admin/assessments` | |
| `/admin/assessments/:assessmentId` | `AssessmentDetailPage` | `pages/admin/assessment-detail` | |
| `/admin/assessments/:assessmentId/rounds/:subjectId/questions` | `QuestionsPage` | `pages/admin/questions` | nested questions |
| `/admin/users` | `UsersPage` | `pages/admin/users` | |
| `/admin/reports` | `ReportsPage` | `pages/admin/reports` | |
| `/admin/settings` | `SettingsPage` | `pages/admin/settings` | |
| `*` | Navigate → `/login` | — | replace |

## Auth guards (client)

There is no centralized route-guard component. Each screen checks `useAuth()`.

| Location | Rule |
|----------|------|
| `StudentLoginPage` | After `ready`: student → `/student`; other authenticated → `/admin` |
| `AdminLoginPage` | After `ready`: non-student → `/admin`; student → `/student` |
| `StudentDashboardPage` | `!user \|\| role !== 'student'` → `/login` |
| `StudentAssessmentDetailPage` | same; also `!assessmentId` → `/student` |
| `AssessmentPage` | non-student → `/login` |
| `SubjectCompletePage` / `AssessmentCompletePage` | non-student → `/login` |
| `AdminLayout` | After `ready`: `!user \|\| role === 'student'` → `/admin/login` |
| `QuestionsPage` | `!assessmentId \|\| !subjectId` → `/admin/assessments` |

Unauthenticated access to `/student/*` redirects to `/login`. Unauthenticated access to `/admin` (layout) redirects to `/admin/login`. Unknown paths go to `/login` (not a dedicated 404).

## Admin nested structure

```
/admin                          AdminLayout
  index                         Dashboard
  students
  questions                     → redirect /admin/assessments
  assessments
  assessments/:assessmentId
  assessments/:assessmentId/rounds/:subjectId/questions
  users
  reports
  settings
```

Sidebar active matching (`admin/layout.tsx`): Dashboard uses exact path; others use `pathname.startsWith(to)`.

## Programmatic navigation highlights

| From | To | Trigger |
|------|----|---------|
| Student login success | `/student` | `nav` |
| Admin login success | `/admin` | `nav` |
| Dashboard assessment row | `/student/assessments/:id` | click |
| Start subject | `/student/assessment/:attemptId` | after start API + `markQuizEntering` |
| Answer complete / expiry | `/student/subject-complete?assessmentId=…` | quiz page |
| Quiz reload discard | assessment detail or `/student` | discard API result |
| Assessment list Open / row | `/admin/assessments/:id` | AssessmentsPage |
| Round Questions | nested questions URL | AssessmentDetailPage |
| Dashboard tiles | `/admin/students`, `/admin/assessments`, `/admin/reports` | AdminDashboardPage |

## Query parameters

| Param | Where | Use |
|-------|-------|-----|
| `assessmentId` | `/student/subject-complete` | Back link to assessment detail |

No other SPA query-param routing schemes in `App.tsx`.

## Lazy loading / fallback

`Suspense` wraps all `Routes`. Fallback UI: centered “Loading…” (`RouteFallback` in `App.tsx`).

## Deep linking

Deep links work for all listed paths if the browser loads the SPA. Auth still enforced after session restore/bootstrap. Quiz deep link without prior `markQuizEntering` does not set `entering` status; reload detection uses `sessionStorage` keys from `quiz-session.ts` (see [UI_BEHAVIOR.md](./UI_BEHAVIOR.md)).

## Absent

| Feature | Status |
|---------|--------|
| HashRouter | **Not implemented in current project.** |
| Scroll restoration API | **Not implemented in current project.** |
| Route loaders / actions (RR data APIs) | **Not implemented in current project.** |
| Role-based route config object | **Not implemented in current project.** |
| Dedicated 404 component | **Not implemented in current project.** |
