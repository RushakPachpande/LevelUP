---
name: Multi Assessment Student
overview: "Replace the student “newest published only” selection with a two-level flow: list all published in-window assessments on `/student`, then show subject rounds for a chosen assessment at `/student/assessments/:assessmentId`, with APIs scoped by `assessmentId`."
todos:
  - id: api-window-list
    content: Add in-window list helper; rewrite GET /dashboard to return assessment summaries; add GET /dashboard/:assessmentId; require assessmentId on POST /start; update student login gate
    status: completed
  - id: web-list-detail
    content: "Split student UI: list at /student, subject rounds at /student/assessments/:assessmentId; wire start + query keys"
    status: completed
  - id: nav-complete
    content: Update App routes and post-subject / complete back-navigation to assessment detail when possible
    status: completed
isProject: false
---

# Multi-assessment student dashboard

## Defaults (assumed)

Unless you say otherwise:

1. **Always show the assessment list** on `/student`, even when only one assessment is available (click through to subjects). Matches the product hierarchy; avoids special-casing.
2. **Login** succeeds only if the student has **at least one** published assessment for their grade that is currently in window (`startsAt`/`endsAt` null or satisfied). Remove the old “ended but had prior attempts” login exception — ended assessments are not accessible.
3. **Null window** fields mean open-ended (always in window while published).

## Current vs target

```mermaid
flowchart TD
  login[Student login]
  list["/student assessment list"]
  detail["/student/assessments/:id subject rounds"]
  take["/student/assessment/:attemptId"]

  login --> list
  list -->|select| detail
  detail -->|start/resume subject| take
  take -->|subject done| detail
```

Today [`getPublishedAssessmentForStudent`](api/src/modules/attempts/routes.ts) and student login both `findFirst` + `orderBy: createdAt desc`. That helper and the single-assessment dashboard shape go away.

## API

### Shared window helper

Add something like `isAssessmentInWindow(a, now)` and `listActiveAssessmentsForStudent(studentId)` in attempts (or a small lib):

- `status === published`
- `schoolId` / `gradeId` match student
- `(startsAt == null || startsAt <= now) && (endsAt == null || endsAt >= now)`
- Order: `startsAt` asc nulls last, then `createdAt` desc (stable, not “newest wins”)

### `GET /api/attempts/dashboard`

Return list payload, not a single assessment:

```ts
{
  student: { ... },
  assessments: [{
    id, name, instructions?, timerMinutes, startsAt, endsAt,
    subjectCount,
    completedSubjectCount,
    status: 'available' | 'in_progress' | 'paused' | 'completed',
    // derived from that assessment’s SubjectAttempts only
  }],
  serverNow
}
```

Empty `assessments` → empty-state UI (should be rare if login gated).

### `GET /api/attempts/dashboard/:assessmentId`

Move today’s subject-round logic here: load that assessment (must belong to student school/grade, published, in window), then same subject `state` / restart / score mapping as current [`GET /dashboard`](api/src/modules/attempts/routes.ts).

### `POST /api/attempts/start`

Require `assessmentId` (+ existing `subjectId`). Resolve assessment by id with the same access checks; do not call “newest published.” Keep existing resume/void/create and timer behavior unchanged.

### Student login ([`api/src/modules/auth/routes.ts`](api/src/modules/auth/routes.ts))

Replace single `findFirst` + window checks with: any in-window published assessment for grade → allow; else `NO_ASSESSMENT` (or a clear “none open right now” message). Drop `ASSESSMENT_NOT_STARTED` / `ASSESSMENT_ENDED` / prior-attempts exception at login.

### Attempt routes already keyed by attempt id

Heartbeat, answer, submit, etc. already load by attempt — no change beyond ensuring start only creates attempts for accessible assessments.

## Web routing & UI

| Route | Page |
|-------|------|
| `/student` | Assessment **list** (new top-level dashboard) |
| `/student/assessments/:assessmentId` | Subject rounds (current dashboard body) |
| `/student/assessment/:attemptId` | Unchanged take-assessment UI |
| `/student/subject-complete` | Back link → assessment detail when possible |

### List page ([`web/src/pages/student-dashboard.tsx`](web/src/pages/student-dashboard.tsx) → split or rename)

- Keep chrome (header, logout, theme, notifications).
- Cards/rows: name, optional window text (e.g. “Open until …”), status badge via [`progressStatusLabel`](web/src/lib/labels.ts) / tones, subject progress like `2/4 subjects`.
- Click → `nav(/student/assessments/${id})`.
- Empty: “No assessments available right now.”

### Detail page (new, e.g. `student-assessment-detail.tsx`)

- Port current subject-rounds UI from today’s dashboard.
- `start` body includes `assessmentId` from the route.
- Back control to `/student`.
- Invalidate both list + detail query keys after start/submit.

### Navigation fixes

- After subject complete ([`assessment.tsx`](web/src/pages/assessment.tsx), [`complete.tsx`](web/src/pages/complete.tsx)): prefer return to `/student/assessments/:assessmentId` when known (pass via query state or load attempt’s `assessmentId`); fallback `/student`.
- [`App.tsx`](web/src/App.tsx): register the new route.

## Status derivation (per assessment)

Reuse subject-state logic; roll up:

- **completed** — every subject completed (or no subjects → treat as completed/empty)
- **paused** — any subject paused
- **in_progress** — any in_progress / partial progress
- **available** — none started (or only locked/available with no attempts)

Independent progress is already modeled (`SubjectAttempt` unique on `studentId_assessmentId_subjectId`); no schema/migration.

## Out of scope

- Admin assessment CRUD, reports, seed
- Changing per-subject timer/restart rules once inside an assessment
- Showing unpublished / out-of-window assessments on the student list
