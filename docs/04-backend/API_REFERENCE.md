# API Reference (Catalog)

Base URL: server `HOST`:`PORT` (default `0.0.0.0:3000`). JSON unless noted.

**Rate limits:** `/api` → **120/min**; `/api/auth` → **20/min** (also under `/api`). `/health` and `/uploads` unlimited by app limiters.

**Auth header (when required):** `Authorization: Bearer <access_jwt>`  
**Refresh cookie:** `levelup_rt`  
**Trusted device cookie:** `levelup_td`

Sources: [`api/src/app.ts`](../../api/src/app.ts) + `api/src/modules/*/routes.ts`.

---

## Infrastructure

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| GET | `/health` | none | — | Liveness JSON |
| GET | `/uploads/*` | none | — | Static files from `UPLOAD_DIR` |

---

## Auth — `/api/auth`

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| POST | `/api/auth/student/login` | none | — | Student login by registrationId |
| POST | `/api/auth/admin/login` | none | — | Admin email/password (+ TOTP) |
| POST | `/api/auth/refresh` | cookie | — | Rotate refresh, new access JWT |
| POST | `/api/auth/logout` | Bearer | any | Revoke session |
| GET | `/api/auth/me` | Bearer | any | Current user |
| GET | `/api/auth/sessions` | Bearer | admin | List sessions |
| DELETE | `/api/auth/sessions/:id` | Bearer | admin | Revoke session |
| DELETE | `/api/auth/sessions` | Bearer | admin | Revoke other sessions |
| GET | `/api/auth/trusted-devices` | Bearer | admin | List devices |
| DELETE | `/api/auth/trusted-devices/:id` | Bearer | admin | Revoke device |
| DELETE | `/api/auth/trusted-devices` | Bearer | admin | Revoke all devices |
| POST | `/api/auth/admin/totp/setup` | Bearer | admin | Start/replace TOTP |
| POST | `/api/auth/admin/totp/setup/cancel` | Bearer | admin | Cancel pending |
| POST | `/api/auth/admin/totp/enable` | Bearer | admin | Confirm TOTP |
| POST | `/api/auth/admin/totp/disable` | Bearer | admin | Disable TOTP |

---

## Students — `/api/students`

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| GET | `/api/students/samples/csv` | none | — | Sample CSV |
| GET | `/api/students/samples/xlsx` | none | — | Sample XLSX |
| GET | `/api/students/school-names` | Bearer | admin | Distinct schoolName values |
| GET | `/api/students` | Bearer | admin | List/search students |
| POST | `/api/students` | Bearer | admin | Create |
| PATCH | `/api/students/:id` | Bearer | admin | Update |
| DELETE | `/api/students/:id` | Bearer | admin | Delete |
| POST | `/api/students/import` | Bearer | admin | CSV/XLSX upsert |

---

## Questions — `/api/questions`

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| GET | `/api/questions/samples/csv` | none | — | Sample CSV |
| GET | `/api/questions/samples/xlsx` | none | — | Sample workbook |
| GET | `/api/questions` | Bearer | admin | List/filter |
| POST | `/api/questions` | Bearer | admin | Create |
| PATCH | `/api/questions/:id` | Bearer | admin | Update |
| DELETE | `/api/questions/:id` | Bearer | admin | Delete |
| POST | `/api/questions/upload-image` | Bearer | admin | Multipart image |
| POST | `/api/questions/import` | Bearer | admin | CSV/XLSX import |

---

## Assessments — `/api/assessments`

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| GET | `/api/assessments` | Bearer | admin | List |
| GET | `/api/assessments/:id` | Bearer | admin | Get one |
| POST | `/api/assessments` | Bearer | admin | Create |
| PATCH | `/api/assessments/:id` | Bearer | admin | Update |
| POST | `/api/assessments/:id/publish` | Bearer | admin | Publish |
| POST | `/api/assessments/:id/close` | Bearer | admin | Close |

**Not implemented in current project:** DELETE assessment endpoint.

---

## Settings — `/api/settings`

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| GET | `/api/settings/grades` | Bearer | admin | List grades |
| POST | `/api/settings/grades` | Bearer | admin | Create grade |
| PATCH | `/api/settings/grades/:id` | Bearer | admin | Update grade |
| GET | `/api/settings/subjects` | Bearer | admin | List subjects |
| POST | `/api/settings/subjects` | Bearer | admin | Create subject |
| PATCH | `/api/settings/subjects/:id` | Bearer | admin | Update subject |

**Not implemented in current project:** DELETE grade/subject endpoints; PATCH cannot change subject `code` or grade `level` (not in Zod schemas).

---

## Attempts — `/api/attempts` (student)

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| GET | `/api/attempts/dashboard` | Bearer | student | Multi-assessment list |
| GET | `/api/attempts/dashboard/:assessmentId` | Bearer | student | Subjects for one assessment |
| POST | `/api/attempts/start` | Bearer | student | Start/restart subject attempt |
| POST | `/api/attempts/:attemptId/discard` | Bearer | student | Discard incomplete (or auto-submit if expired) |
| GET | `/api/attempts/:attemptId/current` | Bearer | student | Current question / status |
| POST | `/api/attempts/:attemptId/answer` | Bearer | student | Submit answer + advance |
| POST | `/api/attempts/:attemptId/submit` | Bearer | student | Finalize (manual or auto) |

---

## Reports — `/api/reports` (admin)

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| POST | `/api/reports/prune` | Bearer | admin | Wipe attempt data (password + confirm) |
| GET | `/api/reports/dashboard` | Bearer | admin | Summary cards |
| GET | `/api/reports/filters` | Bearer | admin | Filter options |
| GET | `/api/reports/list` | Bearer | admin | Paginated report rows |
| GET | `/api/reports/student/:studentId` | Bearer | admin | Student detail |
| GET | `/api/reports/export` | Bearer | admin | Stream XLSX |
| GET | `/api/reports/review-queue` | Bearer | admin | needsReview responses |
| POST | `/api/reports/responses/:id/score` | Bearer | admin | Manual score |

---

## Users — `/api/users` (admin)

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| GET | `/api/users` | Bearer | admin | List admins |
| POST | `/api/users` | Bearer | admin | Create admin |
| POST | `/api/users/me/change-password` | Bearer | admin | Change own password |
| POST | `/api/users/me/avatar` | Bearer | admin | Upload avatar |
| DELETE | `/api/users/me/avatar` | Bearer | admin | Remove avatar |
| PATCH | `/api/users/:id` | Bearer | admin | Patch admin |
| POST | `/api/users/:id/reset-password` | Bearer | admin | Reset password |

---

## Notifications — `/api/notifications`

| Method | Path | Auth | Authz | Summary |
|--------|------|------|-------|---------|
| GET | `/api/notifications` | Bearer | any | Last 50 + unread count |
| POST | `/api/notifications/:id/read` | Bearer | any | Mark one read |
| POST | `/api/notifications/read-all` | Bearer | any | Mark all read |

---

## Full field-level documentation

See [ENDPOINT_DOCUMENTATION.md](./ENDPOINT_DOCUMENTATION.md) and [REQUEST_RESPONSE_EXAMPLES.md](./REQUEST_RESPONSE_EXAMPLES.md).
