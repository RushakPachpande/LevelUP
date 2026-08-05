# User Journeys — LevelUP

> Journeys reflect implemented UI + API paths only. Sources cited inline.  
> Sequence diagrams for auth, attempt, publish, import, export.

---

## Journey index

| ID | Actor | Journey |
|----|-------|---------|
| J1 | Student | Registration ID login (incl. force) |
| J2 | Admin | Login + TOTP + trusted device |
| J3 | Student | Multi-assessment → subject quiz → complete |
| J4 | Admin | Publish assessment |
| J5 | Admin | Import students / questions |
| J6 | Admin | Excel export |
| J7 | Admin | Review queue manual score |
| J8 | Either | Session kick / logout |

---

## J1 — Student login

**UI:** `web/src/pages/student-login.tsx`  
**API:** `POST /api/auth/student/login`

1. Student opens `/login`, enters registration ID.
2. Client calls login with `force: false`.
3. Server validates active student, published assessments, session conflicts.
4. On `requiresForce`, confirm dialog → retry `force: true` (may discard incomplete attempts).
5. Client stores JWT in sessionStorage; refresh cookie set; navigate `/student`.

```mermaid
sequenceDiagram
  actor S as Student
  participant UI as student-login.tsx
  participant Auth as auth.tsx / api.ts
  participant API as POST /api/auth/student/login
  participant DB as PostgreSQL

  S->>UI: Enter registrationId
  UI->>Auth: loginStudent(id, false)
  Auth->>API: { registrationId, force: false }
  API->>DB: find student (active, ci match)
  alt invalid / inactive
    API-->>Auth: 401 Invalid credentials
  else no published in-window assessment
    API-->>Auth: 403 NO_ASSESSMENT
  else active session and not force
    API-->>Auth: 409 ACTIVE_SESSION or ACTIVE_ASSESSMENT
    Auth-->>UI: requiresForce
    S->>UI: Confirm force
    UI->>Auth: loginStudent(id, true)
    Auth->>API: force true
    API->>DB: revoke sessions; maybe discard attempts
  end
  API->>DB: sessionVersion++; create AuthSession
  API-->>Auth: { token, user } + Set-Cookie levelup_rt
  Auth-->>UI: setSession
  UI->>S: Navigate /student
```

---

## J2 — Admin login + TOTP + trusted device

**UI:** `web/src/pages/admin-login.tsx`  
**API:** `POST /api/auth/admin/login`

1. Admin enters email/password at `/admin/login`.
2. If TOTP enabled and no valid `levelup_td` cookie → `TOTP_REQUIRED` → TOTP step.
3. Optional “Remember this device” when verifying TOTP → sets `levelup_td` (24h).
4. Force-login if another session active.
5. Navigate `/admin`.

```mermaid
sequenceDiagram
  actor A as Admin
  participant UI as admin-login.tsx
  participant API as POST /api/auth/admin/login
  participant DB as PostgreSQL

  A->>UI: email + password
  UI->>API: credentials (Cookie: levelup_td?)
  API->>DB: find user; bcrypt.compare
  alt totpEnabled
    alt valid trusted device
      API->>DB: update trustedDevice.lastUsedAt
    else no totpCode
      API-->>UI: 401 TOTP_REQUIRED
      A->>UI: enter TOTP (+ rememberDevice?)
      UI->>API: + totpCode, rememberDevice
      API->>DB: authenticator.check
    end
  end
  alt active session and not force
    API-->>UI: 409 ACTIVE_SESSION
    A->>UI: Confirm force
    UI->>API: force true
  end
  API->>DB: revoke sessions; sessionVersion++
  opt rememberDevice and totpVerified
    API->>DB: create TrustedDevice
    API-->>UI: Set-Cookie levelup_td
  end
  API-->>UI: { token, user } + levelup_rt
  UI->>A: Navigate /admin
```

---

## J3 — Student assessment attempt

**UI:** dashboard → detail → `assessment.tsx` → `subject-complete`  
**API:** `/api/attempts/*`

1. Dashboard lists assessments (`GET /dashboard`).
2. Open assessment → subject rounds (`GET /dashboard/:assessmentId`).
3. Start available/in_progress subject → `POST /start` → navigate quiz with `markQuizEntering`.
4. Loop: `GET /current` → answer UI → `POST /answer` until `subjectComplete` or expired.
5. Reload while `active` → `POST /discard` (unless expired → auto-submit).
6. Sweeper may auto-submit in background (~15s).

```mermaid
sequenceDiagram
  actor S as Student
  participant Dash as student-dashboard / detail
  participant Quiz as assessment.tsx
  participant API as /api/attempts
  participant Life as attempt-lifecycle
  participant Sweep as attempt-sweeper

  S->>Dash: Open assessment
  Dash->>API: GET /dashboard/:assessmentId
  API-->>Dash: subjects + states
  S->>Dash: Start subject
  Dash->>API: POST /start
  API->>Life: discard incomplete if any; create attempt
  API-->>Dash: { attemptId, resumed: false }
  Dash->>Quiz: navigate + markQuizEntering
  loop Each question
    Quiz->>API: GET /:id/current
    alt expired
      API->>Life: finalizeAttempt(auto)
      API-->>Quiz: expired
      Quiz->>S: /student/subject-complete
    else active
      API-->>Quiz: question + remainingMs
      S->>Quiz: Submit and next
      Quiz->>API: POST /:id/answer
      API->>Life: score + maybe finalize
      API-->>Quiz: saved / subjectComplete
    end
  end
  par Background
    Sweep->>Life: finalize expired in_progress (every ~15s)
  end
  Note over Quiz: F5 while active → POST /discard (timer wins if expired)
```

---

## J4 — Admin publish assessment

**UI:** `web/src/pages/admin/assessments.tsx` / `assessment-detail.tsx`  
**API:** `POST /api/assessments/:id/publish`

```mermaid
sequenceDiagram
  actor A as Admin
  participant UI as assessments UI
  participant API as assessments routes
  participant DB as PostgreSQL
  participant N as notifications

  A->>UI: Create/edit assessment (draft)
  UI->>API: POST/PATCH /api/assessments
  API->>DB: upsert Assessment + AssessmentSubjects
  A->>UI: Confirm Publish
  UI->>API: POST /:id/publish
  API->>DB: status = published
  API->>N: createNotification (acting admin, assessment_published)
  API-->>UI: assessment
  Note over A: Students can now see it if in startsAt/endsAt window
```

Close uses `POST /:id/close` → `closed` + `assessment_closed` notification.

---

## J5 — Import (students or questions)

**Students:** `POST /api/students/import` — UI `students.tsx`  
**Questions:** `POST /api/questions/import` — UI `questions.tsx`

```mermaid
sequenceDiagram
  actor A as Admin
  participant UI as Import UI
  participant API as students or questions import
  participant DB as PostgreSQL

  A->>UI: Choose CSV/XLSX (≤15MB)
  UI->>API: multipart file (+ grade/subject/assessment for questions)
  API->>API: Parse rows
  alt students
    loop each row
      API->>DB: upsert by (schoolId, registrationId)
    end
    API-->>UI: { created, updated, errors[] }
  else questions
    API->>API: Context check gradeLevel + subjectCode
    alt context mismatch
      API-->>UI: blocked error
    else
      loop each row
        API->>DB: create Question
      end
      API-->>UI: created / row errors
    end
  end
```

---

## J6 — Excel export

**UI:** `web/src/pages/admin/reports.tsx`  
**API:** `GET /api/reports/export`  
**Service:** `api/src/modules/reports/service.ts` (ExcelJS `WorkbookWriter`)

```mermaid
sequenceDiagram
  actor A as Admin
  participant UI as reports.tsx
  participant API as GET /api/reports/export
  participant Svc as reports/service.ts
  participant DB as PostgreSQL

  A->>UI: Set filters (assessment/grade/subject)
  UI->>API: GET export?format=xlsx&...
  API->>Svc: stream workbook
  Svc->>DB: load attempts/responses per subject sheet
  Svc-->>API: XLSX stream
  API-->>UI: Content-Disposition attachment
  UI->>A: Browser download {Assessment}_{Grade}_reports.xlsx
```

Server `requestTimeout` / `headersTimeout` allow long exports (`api/src/index.ts`).

---

## J7 — Review queue (admin)

1. Open Reports → review queue (`GET /api/reports/review-queue`).
2. See items with `needsReview: true` (optional AI feedback).
3. `POST /api/reports/responses/:id/score` with `manualScore` / `isCorrect`.
4. Attempt score recomputed.

---

## J8 — Session kick / logout

1. Second login with force → prior `sessionVersion` stale → APIs return `SESSION_KICKED`.
2. Client auth failure handler clears storage and toasts (`web/src/lib/auth.tsx`).
3. Explicit logout: `POST /api/auth/logout` revokes session, bumps version, clears refresh cookie (keeps trusted device).

---

## Journey gaps

| Journey | Status |
|---------|--------|
| Email invite / forgot password | Not implemented in current project. |
| Payment / checkout | Not implemented in current project. |
| Resume mid-attempt after leave | Not implemented (discard + restart). |
| Student notification bell | Not implemented in current project. |
