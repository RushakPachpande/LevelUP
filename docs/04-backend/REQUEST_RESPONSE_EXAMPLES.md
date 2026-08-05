# Request / Response Examples

Illustrative JSON derived from response shapes and Zod schemas in source. UUIDs and timestamps are placeholders. Binary/multipart bodies described in prose.

Rate limits (all `/api`): **120/min**; `/api/auth`: **20/min**.

---

## GET `/health`

**Response 200**

```json
{
  "ok": true,
  "service": "levelup-api",
  "time": "2026-08-05T17:00:00.000Z"
}
```

---

## Auth

### POST `/api/auth/student/login`

**Request**

```http
POST /api/auth/student/login
Content-Type: application/json

{
  "registrationId": "REG1001",
  "force": false
}
```

**Response 200** (+ `Set-Cookie: levelup_rt=…`)

```json
{
  "token": "<jwt>",
  "user": {
    "id": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    "name": "Demo Student",
    "registrationId": "REG1001",
    "grade": { "id": "…", "label": "Grade 5", "level": 5 },
    "school": { "id": "…", "name": "Demo School" },
    "role": "student"
  }
}
```

**Response 409** (active session)

```json
{
  "error": "Already signed in on another device",
  "code": "ACTIVE_SESSION",
  "requiresForce": true,
  "assessmentInProgress": false
}
```

**Response 409** (assessment in progress)

```json
{
  "error": "An assessment is in progress in another session",
  "code": "ACTIVE_ASSESSMENT",
  "requiresForce": true,
  "assessmentInProgress": true
}
```

**Response 403**

```json
{
  "error": "No assessment is available for your grade right now.",
  "code": "NO_ASSESSMENT"
}
```

---

### POST `/api/auth/admin/login`

**Request**

```json
{
  "email": "admin@school.edu",
  "password": "secret-password",
  "totpCode": "123456",
  "rememberDevice": true,
  "force": false
}
```

**Response 200**

```json
{
  "token": "<jwt>",
  "user": {
    "id": "…",
    "email": "admin@school.edu",
    "name": "Admin",
    "role": "admin",
    "schoolId": "…",
    "avatarUrl": null,
    "totpEnabled": true
  }
}
```

**Response 401** (MFA needed)

```json
{
  "error": "TOTP required",
  "code": "TOTP_REQUIRED"
}
```

---

### POST `/api/auth/refresh`

**Request:** cookie `levelup_rt` only (empty body).

**Response 200** — same `token` + `user` shape as login for that principal.

**Response 401**

```json
{
  "error": "Session compromised. Please sign in again.",
  "code": "REFRESH_REUSE"
}
```

---

### POST `/api/auth/logout`

**Headers:** `Authorization: Bearer <jwt>`

**Response 200**

```json
{ "ok": true }
```

---

### GET `/api/auth/me`

**Student**

```json
{
  "user": {
    "id": "…",
    "name": "Demo Student",
    "registrationId": "REG1001",
    "grade": { },
    "school": { "id": "…", "name": "…" },
    "role": "student",
    "status": "in_progress"
  }
}
```

**Admin**

```json
{
  "user": {
    "id": "…",
    "email": "admin@school.edu",
    "name": "Admin",
    "role": "admin",
    "schoolId": "…",
    "avatarUrl": "/uploads/avatars/…/….png",
    "totpEnabled": true
  }
}
```

---

### GET `/api/auth/sessions`

```json
{
  "sessions": [
    {
      "id": "…",
      "label": "Chrome on Windows",
      "ipAddress": "127.0.0.1",
      "userAgent": "Mozilla/…",
      "lastUsedAt": "…",
      "createdAt": "…",
      "absoluteExpiresAt": "…",
      "current": true
    }
  ]
}
```

---

### POST `/api/auth/admin/totp/setup`

**First-time body:** `{}`  
**Replace body:** `{ "password": "…", "code": "123456" }`

**Response 200**

```json
{
  "secret": "<base32>",
  "otpauth": "otpauth://totp/…",
  "qr": "data:image/png;base64,…",
  "replacing": false
}
```

### POST `/api/auth/admin/totp/enable`

```json
{ "code": "123456" }
```

```json
{ "ok": true, "totpEnabled": true }
```

### POST `/api/auth/admin/totp/disable`

```json
{ "code": "123456", "password": "…" }
```

```json
{ "ok": true, "totpEnabled": false }
```

---

## Students

### GET `/api/students?q=demo&page=1&limit=20`

```json
{
  "students": [
    {
      "id": "…",
      "registrationId": "REG1001",
      "name": "Demo Student",
      "email": "demo@school.edu",
      "phone": "9999999999",
      "schoolName": "Demo High School",
      "gradeId": "…",
      "isActive": true,
      "status": "not_started",
      "grade": { }
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20
}
```

### POST `/api/students`

```json
{
  "registrationId": "REG1002",
  "name": "New Student",
  "email": "new@school.edu",
  "phone": null,
  "schoolName": "Demo High School",
  "gradeId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  "isActive": true
}
```

**Response 201:** `{ "student": { …, "grade": { } } }`

### POST `/api/students/import`

`multipart/form-data` field `file` = CSV/XLSX.

```json
{
  "created": 10,
  "updated": 2,
  "errors": ["Row 4: Unknown gradeLevel 99"]
}
```

---

## Questions

### POST `/api/questions`

```json
{
  "gradeId": "…",
  "subjectId": "…",
  "assessmentId": "…",
  "type": "single_mcq",
  "content": {
    "text": "What is a noun?",
    "options": ["A person, place, or thing", "An action word"]
  },
  "correctAnswer": "A person, place, or thing",
  "explanation": null,
  "tags": ["grammar"],
  "status": "active"
}
```

**Response 201:** `{ "question": { …, "grade": {}, "subject": {} } }`

### POST `/api/questions/upload-image`

`multipart/form-data`: `file`, `gradeId`, `assessmentId`, `subjectId`.

```json
{
  "key": "questions/grade-5/midterm-ab12/english/<uuid>.png",
  "url": "/uploads/questions/grade-5/midterm-ab12/english/<uuid>.png"
}
```

### POST `/api/questions/import` (blocked context)

```json
{
  "error": "Import blocked for Grade 6 · History. Every row in the sheet must use gradeLevel 6 and subjectCode \"history\". Nothing was saved — update those columns to match this page, then try again.",
  "errors": [
    "Row 1: Wrong grade — you are importing into Grade 6 (gradeLevel 6), but this row has gradeLevel 5."
  ],
  "created": 0
}
```

---

## Assessments

### POST `/api/assessments`

```json
{
  "name": "Term 1 Diagnostic",
  "gradeId": "…",
  "questionsPerSubject": 10,
  "timerMinutes": 60,
  "warningMinutes": 5,
  "shuffleQuestions": true,
  "shuffleOptions": true,
  "passingScore": 40,
  "showScoresToStudent": false,
  "instructions": "Read carefully.",
  "startsAt": "2026-08-01T00:00:00.000Z",
  "endsAt": "2026-08-31T23:59:59.000Z",
  "subjectIds": ["…", "…"]
}
```

**Response 201:** `{ "assessment": { …, "grade": {}, "subjects": [ { "subject": {}, "sortOrder": 1 } ] } }`

### POST `/api/assessments/:id/publish`

```json
{ "assessment": { "id": "…", "status": "published", "name": "…" } }
```

---

## Settings

### POST `/api/settings/grades`

```json
{ "label": "Grade 6", "level": 6, "sortOrder": 6, "isActive": true }
```

**201:** `{ "grade": { … } }`

### POST `/api/settings/subjects`

```json
{ "code": "english", "name": "English", "sortOrder": 1, "isActive": true }
```

(`code` stored lowercased.)

---

## Attempts (student)

Headers on all: `Authorization: Bearer <student_jwt>`

### GET `/api/attempts/dashboard`

```json
{
  "student": {
    "id": "…",
    "name": "Demo Student",
    "registrationId": "REG1001",
    "status": "not_started"
  },
  "assessments": [
    {
      "id": "…",
      "name": "Term 1 Diagnostic",
      "instructions": "…",
      "timerMinutes": 60,
      "startsAt": null,
      "endsAt": null,
      "grade": { },
      "subjectCount": 3,
      "completedSubjectCount": 0,
      "status": "available"
    }
  ],
  "serverNow": "2026-08-05T17:00:00.000Z"
}
```

### GET `/api/attempts/dashboard/:assessmentId`

```json
{
  "student": { },
  "assessment": {
    "id": "…",
    "name": "…",
    "grade": { },
    "instructions": "…",
    "timerMinutes": 60,
    "warningMinutes": 5,
    "showScoresToStudent": false,
    "questionsPerSubject": 10,
    "startsAt": null,
    "endsAt": null
  },
  "subjects": [
    {
      "subject": { "id": "…", "name": "English", "code": "english" },
      "sortOrder": 1,
      "state": "available",
      "attempt": null
    },
    {
      "subject": { },
      "sortOrder": 2,
      "state": "locked",
      "attempt": null
    }
  ],
  "completed": false,
  "serverNow": "…"
}
```

### POST `/api/attempts/start`

```json
{
  "assessmentId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  "subjectId": "ffffffff-1111-2222-3333-444444444444"
}
```

**201**

```json
{ "attemptId": "…", "resumed": false }
```

### POST `/api/attempts/:attemptId/discard`

```json
{ "ok": true, "discarded": true, "assessmentId": "…" }
```

Expired path:

```json
{
  "ok": true,
  "discarded": false,
  "expired": true,
  "autoSubmitted": true,
  "assessmentId": "…"
}
```

### GET `/api/attempts/:attemptId/current`

```json
{
  "attempt": {
    "id": "…",
    "assessmentId": "…",
    "subject": { },
    "status": "in_progress",
    "currentIndex": 0,
    "total": 10,
    "deadlineAt": "…",
    "warningMinutes": 5,
    "startedAt": "…",
    "remainingMs": 3500000
  },
  "question": {
    "id": "…",
    "type": "single_mcq",
    "content": {
      "text": "What is a noun?",
      "imageUrl": null,
      "options": ["…", "…"],
      "images": undefined
    }
  },
  "serverNow": "…"
}
```

Expired:

```json
{
  "expired": true,
  "submitted": true,
  "autoSubmitted": true,
  "attempt": { "assessmentId": "…" }
}
```

### POST `/api/attempts/:attemptId/answer`

```json
{
  "answer": "A person, place, or thing",
  "timeSpentMs": 12000,
  "browser": "Chrome",
  "device": "desktop",
  "networkState": "online"
}
```

**Next question**

```json
{ "saved": true, "subjectComplete": false, "nextIndex": 1 }
```

**Last question**

```json
{ "saved": true, "subjectComplete": true }
```

**Expired mid-answer**

```json
{ "expired": true, "submitted": true, "autoSubmitted": true }
```

Short text answer example: `"answer": "photosynthesis"`. Numerical: `"answer": 42`. Multiple: `"answer": ["Red", "Blue"]`.

### POST `/api/attempts/:attemptId/submit`

```json
{ "auto": false }
```

```json
{ "ok": true, "autoSubmitted": false, "expired": false }
```

Auto before deadline:

```json
{
  "ok": false,
  "expired": false,
  "status": "in_progress",
  "remainingMs": 120000,
  "deadlineAt": "…",
  "serverNow": "…"
}
```

---

## Reports (admin)

### POST `/api/reports/prune`

```json
{ "password": "admin-password", "confirm": true }
```

```json
{
  "ok": true,
  "temporary": true,
  "deleted": { "responses": 100, "attempts": 40, "studentsReset": 25 }
}
```

### GET `/api/reports/dashboard`

```json
{
  "cards": {
    "students": 100,
    "questions": 500,
    "assessments": 3,
    "activeSessions": 2,
    "completionPct": 40,
    "averageScore": 72.5,
    "averageTimeMinutes": 18.3
  },
  "recentActivity": [
    {
      "id": "…",
      "student": "Demo Student",
      "subject": "English",
      "assessment": "Term 1",
      "status": "submitted",
      "updatedAt": "…"
    }
  ]
}
```

### GET `/api/reports/list?type=students&page=1&limit=20`

```json
{
  "type": "students",
  "rows": [
    {
      "id": "…",
      "registrationId": "REG1001",
      "name": "Demo Student",
      "email": "…",
      "phone": "…",
      "grade": { },
      "status": "completed",
      "isActive": true,
      "subjectsCompleted": 3,
      "lastActivityAt": "…"
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20
}
```

### GET `/api/reports/export?assessmentId=…&gradeId=…`

Binary `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` with `Content-Disposition: attachment; filename="Term_1_Grade_5_reports.xlsx"`.

Invalid format:

```json
{ "error": "Only Excel export is supported" }
```

### POST `/api/reports/responses/:id/score`

```json
{ "manualScore": 0.8, "isCorrect": true }
```

```json
{ "response": { "id": "…", "manualScore": 0.8, "needsReview": false, "scoredById": "…" } }
```

---

## Users

### POST `/api/users`

```json
{
  "email": "newadmin@school.edu",
  "name": "New Admin",
  "password": "atleast8"
}
```

**201:** `{ "user": { "id", "email", "name", "role", "isActive", "lastLoginAt", "avatarUrl", "createdAt" } }`

### POST `/api/users/me/change-password`

```json
{
  "currentPassword": "old-password",
  "newPassword": "new-password1"
}
```

```json
{ "ok": true }
```

### POST `/api/users/me/avatar`

Multipart `file` (image/*). Response includes user + storage `{ key, url }`.

---

## Notifications

### GET `/api/notifications`

```json
{
  "notifications": [
    {
      "id": "…",
      "type": "assessment_submitted",
      "title": "Subject submitted",
      "body": "…",
      "readAt": null,
      "createdAt": "…"
    }
  ],
  "unread": 1
}
```

### POST `/api/notifications/:id/read`

```json
{ "notification": { "id": "…", "readAt": "…" } }
```

### POST `/api/notifications/read-all`

```json
{ "ok": true }
```

---

## Common error shapes

```json
{ "error": "Unauthorized" }
```

```json
{ "error": "Forbidden" }
```

```json
{
  "error": "Validation failed",
  "details": {
    "formErrors": [],
    "fieldErrors": { "email": ["Invalid email"] }
  }
}
```

```json
{ "error": "Internal server error" }
```

---

## Scoring side effects (not separate HTTP)

On `POST …/answer` for text questions, OpenRouter may be called server-side when `OPENROUTER_API_KEY` is set. No separate grading endpoint exists for students.

Admin review uses `GET /api/reports/review-queue` + `POST /api/reports/responses/:id/score`.
