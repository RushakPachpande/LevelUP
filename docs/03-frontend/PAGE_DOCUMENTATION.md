# Page Documentation

Every route screen under `web/src/pages/**`. Route wiring: [ROUTING.md](./ROUTING.md). Behavior: [UI_BEHAVIOR.md](./UI_BEHAVIOR.md). Forms: [FORMS_AND_VALIDATION.md](./FORMS_AND_VALIDATION.md).

---

## StudentLoginPage

| | |
|--|--|
| File | `web/src/pages/student-login.tsx` |
| Route | `/login` |
| Auth | Wait `ready`; if `user.role === 'student'` → `/student`; if other role → `/admin` |

**UI:** ThemeToggle; LevelUp brand; “Student” heading; Card form with Registration ID (`required`, autofocus); inline error box; Continue button with spinner; link to `/admin/login`.

**Modals:** `ConfirmDialog` force login — titles “Active Assessment Detected” (destructive) or “Active Session Detected”; confirm calls `loginStudent(id, true)`.

**API:** `loginStudent` → `POST /api/auth/student/login`.

**Loading:** Full-page “Loading…” until auth ready.

---

## AdminLoginPage

| | |
|--|--|
| File | `web/src/pages/admin-login.tsx` |
| Route | `/admin/login` |
| Auth | Wait `ready`; non-student → `/admin`; student → `/student` |

**UI:** Steps `'credentials' | 'totp'`. Email/password (`required`); on TOTP, credentials locked; authenticator code + “Remember this device for 24 hours” checkbox; Back to email & password; link to `/login`.

**Modals:** `ConfirmDialog` “Active Session Detected” → force login.

**API:** `loginAdmin` → `POST /api/auth/admin/login` with optional `totpCode`, `rememberDevice`, `force`.

---

## StudentDashboardPage

| | |
|--|--|
| File | `web/src/pages/student-dashboard.tsx` |
| Route | `/student` |
| Auth | Non-student → `/login` |

**Query:** `['student-dashboard', user.id]` → `GET /api/attempts/dashboard`.

**UI:** Sticky student header (ThemeToggle, NotificationBell, Avatar, Log out); title “Your assessments”; list of assessment buttons → `/student/assessments/:id` with timer, subject counts, window label, status Badge.

**States:** Skeleton loading; `RetryBlock` on error; empty “No assessments available right now.”

**Modals:** Logout `ConfirmDialog` (destructive).

---

## StudentAssessmentDetailPage

| | |
|--|--|
| File | `web/src/pages/student-assessment-detail.tsx` |
| Route | `/student/assessments/:assessmentId` |
| Auth | Non-student → `/login`; missing id → `/student` |

**Query:** `['student-assessment', user.id, assessmentId]` → `GET /api/attempts/dashboard/:assessmentId`.

**UI:** Same student header; back to `/student`; assessment hero (instructions, timer, complete badge); subject rounds list with states locked/available/in_progress/completed; Start button when actionable; optional score if `showScoresToStudent`.

**Actions:** `POST /api/attempts/start` → `markQuizEntering(attemptId)` → navigate `/student/assessment/:attemptId`. Toast on error.

**States:** Skeleton; RetryBlock; logout ConfirmDialog.

---

## AssessmentPage (quiz)

| | |
|--|--|
| File | `web/src/pages/assessment.tsx` |
| Route | `/student/assessment/:attemptId` |
| Auth | Non-student → `/login` |

**Query:** `['attempt-current', attemptId, user.id]` → `GET /api/attempts/:id/current`.

**UI:** Sticky header with subject name, `Q i/total`, ThemeToggle, animated timer (`framer-motion`); one question Card; Submit & next.

**Question types rendered:** `single_mcq`, `true_false`, `image_mcq` (radio); `multiple_mcq` (checkbox); `image_selection` (checkbox + images); `numerical` (number Input); `short_text` / `long_text` (textarea). Stem image via `resolveMediaUrl`.

**Behaviors:** Paste blocked on document; copy prevented on root; select-none except answer fields; reload while session `active` → discard attempt and leave; countdown display-only; expiry navigates via server `/current` / discard.

**Mutation:** `POST /api/attempts/:id/answer` with answer, timeSpentMs, browser, device, networkState.

**States:** “Leaving assessment…” on reload exit; Navigate to subject-complete if expired/completed; “Loading question…” while loading.

---

## SubjectCompletePage / AssessmentCompletePage

| | |
|--|--|
| File | `web/src/pages/complete.tsx` |
| Routes | `/student/subject-complete`, `/student/complete` |
| Auth | Non-student → `/login` |

**SubjectComplete:** Query param `assessmentId` optional; CTA to assessment detail or `/student`.

**AssessmentComplete:** “Thank you”; CTA to `/student`.

No API fetch on these pages.

---

## AdminLayout

| | |
|--|--|
| File | `web/src/pages/admin/layout.tsx` |
| Route | `/admin` parent |
| Auth | Wait `ready`; missing user or student → `/admin/login` |

**UI:** Desktop sidebar 260px with animated active nav pill (`layoutId="admin-nav-pill"`); sticky header with page label, ThemeToggle, NotificationBell, avatar DropdownMenu.

**Sheets:**

1. Mobile nav (`side="left"`)
2. Change password (current + new `minLength={8}`)

**Avatar:** Upload `POST /api/users/me/avatar` (FormData, 5MB); Delete `DELETE /api/users/me/avatar`.

**Password:** `POST /api/users/me/change-password`.

**Modals:** Logout ConfirmDialog.

**Outlet:** Nested admin pages.

---

## AdminDashboardPage

| | |
|--|--|
| File | `web/src/pages/admin/dashboard.tsx` |
| Route | `/admin` (index) |

**Query:** `['admin-dashboard']` → `GET /api/reports/dashboard`.

**UI:** Six motion tiles (Students, Questions, Assessments, Active sessions, Completion %, Avg score) linking to students/assessments/reports; Recent activity list with Badges; empty “No activity yet.”

**States:** Skeletons; RetryBlock on error.

---

## StudentsPage

| | |
|--|--|
| File | `web/src/pages/admin/students.tsx` |
| Route | `/admin/students` |

**Queries:** grades, school-names, paginated students (`q`, gradeId, schoolName, page, limit) with `keepPreviousData`; search debounce 400ms.

**UI:** PageHeader; Samples dropdown; Import; Add student; search + grade/school filters; DataTable + AdminPagination.

**Overlays:**

| Type | Purpose |
|------|---------|
| Sheet | Create student |
| Dialog | Edit student |
| ConfirmDialog | Deactivate |
| ConfirmDialog | Sample CSV/Excel download |

**API:** CRUD `/api/students`, import FormData, samples under `/api/students/samples/:csv|xlsx`.

**Empty:** “No students found” with contextual description / Add CTA.

---

## AssessmentsPage

| | |
|--|--|
| File | `web/src/pages/admin/assessments.tsx` |
| Route | `/admin/assessments` |

**Queries:** grades, subjects, assessments list. Client-side filter/search (debounce 300ms) + client pagination.

**UI:** Filters status/grade; DataTable row click → detail; Open/Edit/Publish/Close actions.

**Sheet:** Create/Edit assessment — name, grade, questions/subject, timers, passing score, shuffles, show scores, instructions, DateTimePicker starts/ends, subject multi-select with drag reorder + up/down buttons (`aria-label`s).

**ConfirmDialog:** Publish/republish or close.

---

## AssessmentDetailPage

| | |
|--|--|
| File | `web/src/pages/admin/assessment-detail.tsx` |
| Route | `/admin/assessments/:assessmentId` |

**Query:** `['assessment', assessmentId]`.

**UI:** Back; PageHeader with status + Publish/Close; Overview card; Rounds list with link to questions nested route.

**ConfirmDialogs:** Publish/republish; Close (destructive).

**Empty rounds:** “No rounds configured…”

---

## QuestionsPage

| | |
|--|--|
| File | `web/src/pages/admin/questions.tsx` |
| Route | `/admin/assessments/:assessmentId/rounds/:subjectId/questions` |

**Guards:** If missing nested params → `<Navigate to="/admin/assessments" />`. If assessment loads but subject not a round → error message + back link.

**Legacy route:** `/admin/questions` redirects in App to `/admin/assessments` (page itself requires nested params).

**Queries:** assessment context; paginated questions for gradeId+subjectId; search debounce 400ms.

**UI:** Import; Add question; Sample Excel; DataTable; Sheet create/edit with type-specific options, image upload (10MB), reference answers.

**Dialog:** Import result (success/warning/error with issues list).

**ConfirmDialog:** Sample Excel download.

**Validation:** Imperative throws in mutation (text required, ≥2 options, correct answer, numerical finite, etc.) → toast.error.

---

## UsersPage

| | |
|--|--|
| File | `web/src/pages/admin/users.tsx` |
| Route | `/admin/users` |

**Query:** `['admin-users']` → `GET /api/users`.

**Overlays:** Dialog edit admin; Sheet add admin; Sheet reset password (`minLength={8}`); ConfirmDialog deactivate (not for self).

---

## ReportsPage

| | |
|--|--|
| File | `web/src/pages/admin/reports.tsx` |
| Route | `/admin/reports` |

**Tabs (custom buttons):** students | grade | assessment | subject | question.

**Queries:** filters, list (conditional enable by tab filters), student detail, review-queue.

**UI:** Search debounce 400ms; filter Selects; tables; student drill-down; manual scoring on review queue; Export Excel; Prune reports.

**Overlays:**

| Type | Purpose |
|------|---------|
| ConfirmDialog | Export Excel confirm |
| AlertDialog | Generating report (non-dismissible: Escape/outside prevented) |
| AlertDialog | Prune with password; Enter key submits |

---

## SettingsPage

| | |
|--|--|
| File | `web/src/pages/admin/settings.tsx` |
| Route | `/admin/settings` |

**Queries:** grades, subjects, auth sessions, trusted devices. Also syncs `totpEnabled` via `GET /api/auth/me` on mount.

**Sections:** Grades card; Subjects card; Authenticator (2FA) setup/enable/replace/disable; Sessions revoke; Trusted devices forget.

**Sheets:** Replace authenticator (password + code); Disable 2FA; Grade create/edit; Subject create/edit.

**ConfirmDialogs:** Deactivate grade; Deactivate subject.

**Toasts:** Session/device/TOTP/grade/subject success and error messages.

---

## Shared absent page types

| Page type | Status |
|-----------|--------|
| Public landing / marketing | **Not implemented in current project.** |
| Teacher / parent portals | **Not implemented in current project.** |
| Signup / password reset email UI | **Not implemented in current project.** |
| Dedicated 404 page | **Not implemented in current project.** Catch-all → `/login`. |
| Standalone `/admin/questions` list | Redirect only; questions nested under assessment rounds. |
