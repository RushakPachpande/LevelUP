# All Workflows — LevelUP

> End-to-end workflows with Mermaid for auth, attempt, publish, import, export.  
> Sources: `api/src/modules/**`, `web/src/pages/**`, libs cited in steps.

---

## WF-01 Student authentication

1. Open `/login` (`student-login.tsx`).
2. Submit registration ID → `POST /api/auth/student/login`.
3. Handle `NO_ASSESSMENT` / force / success.
4. Store session; land on `/student`.

```mermaid
sequenceDiagram
  actor S as Student
  participant UI as Web
  participant API as API
  participant DB as DB
  S->>UI: registrationId
  UI->>API: POST /api/auth/student/login
  API->>DB: student + assessments + sessions
  alt requiresForce
    API-->>UI: 409
    S->>UI: confirm
    UI->>API: force true
    API->>DB: revoke + maybe discard attempts
  end
  API-->>UI: token + refresh cookie
  UI->>S: /student
```

---

## WF-02 Admin authentication (+ TOTP)

1. `/admin/login` credentials.
2. Optional TOTP / trusted device.
3. Optional force.
4. `/admin` shell.

```mermaid
sequenceDiagram
  actor A as Admin
  participant UI as Web
  participant API as API
  A->>UI: email/password
  UI->>API: POST /api/auth/admin/login
  alt TOTP_REQUIRED
    API-->>UI: 401
    A->>UI: TOTP (+ remember)
    UI->>API: + totpCode
  end
  alt ACTIVE_SESSION
    A->>UI: force
    UI->>API: force true
  end
  API-->>UI: token + cookies
  UI->>A: /admin
```

---

## WF-03 Session refresh & kick

1. API 401 → client tries `POST /api/auth/refresh` once (`api.ts`).
2. Success → retry original; failure → clear session + toast (`SESSION_KICKED` / `REFRESH_REUSE`).
3. Admin may revoke sessions from Settings.

---

## WF-04 Multi-assessment student path

1. `GET /api/attempts/dashboard` → list.
2. Navigate detail → `GET /api/attempts/dashboard/:id`.
3. Start subject → WF-05.

---

## WF-05 Subject attempt (start → quiz → complete)

```mermaid
sequenceDiagram
  actor S as Student
  participant Detail as Detail UI
  participant Quiz as Quiz UI
  participant API as /api/attempts
  participant Life as finalize/discard
  participant Sweep as sweeper

  S->>Detail: Start subject
  Detail->>API: POST /start
  API->>Life: discard incomplete if needed
  API-->>Detail: attemptId
  Detail->>Quiz: enter quiz
  loop questions
    Quiz->>API: GET /current
    Quiz->>API: POST /answer
    API-->>Quiz: next or subjectComplete
  end
  Sweep-->>Life: auto finalize expired
  Quiz->>S: subject-complete
```

Reload branch: Quiz → `POST /discard` → back to detail (or complete if expired).

---

## WF-06 Timer expiry

1. Client countdown hits 0 → refetch `/current`.
2. Or sweeper finalizes while away.
3. Next interaction sees `auto_submitted`.

---

## WF-07 Scoring on answer

1. Receive answer JSON.
2. Branch objective vs subjective pipeline.
3. Persist `AttemptResponse`.
4. Possibly enqueue `needsReview`.
5. On finalize, aggregate score.

---

## WF-08 Admin review & manual score

1. Reports → review queue.
2. `POST /api/reports/responses/:id/score`.
3. Attempt score recomputed.

---

## WF-09 Publish assessment

```mermaid
sequenceDiagram
  actor A as Admin
  participant UI as Assessments UI
  participant API as assessments API
  participant DB as DB
  A->>UI: draft assessment
  UI->>API: POST/PATCH
  API->>DB: save draft + subjects
  A->>UI: Publish
  UI->>API: POST /:id/publish
  API->>DB: status=published
  API->>DB: notification to acting admin
  Note over DB: Students see if in window
```

Close: `POST /:id/close` → `closed`.

---

## WF-10 Student import

```mermaid
sequenceDiagram
  actor A as Admin
  participant UI as students.tsx
  participant API as POST /api/students/import
  participant DB as DB
  A->>UI: upload CSV/XLSX
  UI->>API: multipart
  loop rows
    API->>DB: upsert (schoolId, registrationId)
  end
  API-->>UI: created/updated/errors
```

---

## WF-11 Question import + images

1. Navigate nested questions route.
2. Optional upload images → `POST /api/questions/upload-image`.
3. Import file with assessment/grade/subject context.
4. Context mismatch blocks; else create rows.

```mermaid
sequenceDiagram
  actor A as Admin
  participant UI as questions.tsx
  participant API as questions API
  participant Store as storage
  participant DB as DB
  A->>UI: upload image
  UI->>API: POST /upload-image
  API->>Store: save local
  Store-->>API: url
  A->>UI: import spreadsheet
  UI->>API: POST /import
  API->>API: context gradeLevel+subjectCode
  alt mismatch
    API-->>UI: blocked
  else
    loop rows
      API->>DB: create question
    end
  end
```

---

## WF-12 Excel export

```mermaid
sequenceDiagram
  actor A as Admin
  participant UI as reports.tsx
  participant API as GET /api/reports/export
  participant Svc as reports/service
  A->>UI: filters
  UI->>API: format=xlsx
  API->>Svc: WorkbookWriter stream
  Svc-->>UI: download XLSX
```

---

## WF-13 Prune attempts (temporary)

1. Admin enters password + confirm on Reports.
2. `POST /api/reports/prune`.
3. Transaction deletes responses + attempts; resets student statuses.

---

## WF-14 Grades & subjects maintenance

Settings → create/patch/activate grades and subjects via `/api/settings/*`.

---

## WF-15 Admin user lifecycle

Users page create/edit/deactivate/reset password; layout avatar + change password.

---

## WF-16 TOTP setup

Settings → setup → scan QR → enable with code; replace/disable with password+code.

---

## WF-17 Notifications consume

Admin bell polls `GET /api/notifications` every 30s; mark read / read-all.

---

## WF-18 Theme

ThemeToggle flips light/dark; persist `levelup.theme`.

---

## Workflows not implemented

| Workflow | Status |
|----------|--------|
| Email verification / forgot password | Not implemented in current project. |
| Payment checkout | Not implemented in current project. |
| Analytics funnel events | Not implemented in current project. |
| Resume incomplete attempt | Not implemented in current project. |
| S3 upload success path | Not implemented in current project. |
