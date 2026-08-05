# Clone Verification

Feature-by-feature acceptance matrix for LevelUP-2 behavioural parity. Each section mirrors [../01-product/FEATURE_CATALOG.md](../01-product/FEATURE_CATALOG.md) (F01–F15).

**How to use:** For each feature, verify all “Expected *” rows against the rebuild. Mark pass/fail in your tracker. Analytics is always **N/A — Not implemented in current project** unless you add net-new instrumentation.

Related: [REBUILD_CHECKLIST.md](./REBUILD_CHECKLIST.md) · [../09-testing/CRITICAL_PATHS.md](../09-testing/CRITICAL_PATHS.md) · [../04-backend/API_REFERENCE.md](../04-backend/API_REFERENCE.md)

---

## F01 — Student Registration ID login

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | Student authenticates with registration ID only (no password). Lookup trimmed, case-insensitive, `isActive` required. Requires ≥1 published in-window assessment for school+grade; else blocked. Single active session; optional `force` discards incomplete attempts and revokes prior sessions. |
| **Expected UI** | `/login` (`StudentLoginPage`). Force-confirm dialog when 409. On success → `/student`. Authenticated non-student redirected to `/admin`. |
| **Expected API** | `POST /api/auth/student/login`. Related: refresh/logout/me. |
| **Expected DB changes** | New/rotated `auth_sessions`; `students.sessionVersion` bump; incomplete `subject_attempts` discarded on force. |
| **Expected edge cases** | `NO_ASSESSMENT`; `ACTIVE_ASSESSMENT` vs `ACTIVE_SESSION`; inactive student 401. |
| **Expected validation** | Body `registrationId` min length 1; **no** `REG_ID_PATTERN` on login. |
| **Expected permissions** | Public endpoint → JWT role student. |
| **Expected errors** | 401 unknown/inactive; 403 `NO_ASSESSMENT`; 409 conflict codes; rate limit 429. |
| **Expected loading** | Submit disabled / pending on login button; auth `ready` gate before redirects. |
| **Expected success** | Access token stored (`levelup.auth` sessionStorage); refresh cookie set; dashboard reachable. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | No password; sessionVersion kick; auth rate limit 20/min; HTTPS + Secure cookies in production. |

---

## F02 — Admin login + TOTP + trusted devices

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | Email (lowercased) + bcrypt password. If `totpEnabled`, require TOTP unless valid trusted-device cookie (24h). `rememberDevice` creates TD only when TOTP verified that login. Setup/enable/disable/replace TOTP from settings. |
| **Expected UI** | `/admin/login` credentials then TOTP step; Settings security cards for TOTP/devices; force-confirm on 409. |
| **Expected API** | `POST /api/auth/admin/login`; `POST /api/auth/admin/totp/setup|setup/cancel|enable|disable`; `GET/DELETE /api/auth/trusted-devices[/:id]`. |
| **Expected DB changes** | `users` TOTP fields; `auth_sessions`; `trusted_devices`; security `notifications` on TOTP changes. |
| **Expected edge cases** | Replace TOTP needs password+code; disable revokes all devices; logout keeps TD cookie. |
| **Expected validation** | Zod email/password; TOTP code checks. |
| **Expected permissions** | Login public; TOTP/device management admin Bearer. |
| **Expected errors** | 401 bad credentials/inactive; `TOTP_REQUIRED`; validation errors. |
| **Expected loading** | Login pending; QR/setup pending states in settings. |
| **Expected success** | Redirect `/admin`; optional TD cookie `levelup_td`. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | otplib TOTP; HttpOnly cookies; password for sensitive TOTP replace; session revoke on disable path. |

---

## F03 — Session management / force-login / kick

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | One active auth session family per identity after login. Refresh rotates with reuse detection (family revoke). Mismatched `sessionVersion` → kicked. Admin can list/revoke sessions and devices. |
| **Expected UI** | Settings sessions list; force dialogs on login pages; API client 401 refresh retry. |
| **Expected API** | `POST /api/auth/refresh`, `/logout`; `GET /api/auth/me`; `GET/DELETE /api/auth/sessions[/:id]`; trusted-devices as F02. |
| **Expected DB changes** | `auth_sessions` revoke/replace; `sessionVersion` on user/student; TD rows. |
| **Expected edge cases** | `SESSION_KICKED`; `REFRESH_REUSE`; access JWT grace after rotation; students have no session list API. |
| **Expected validation** | Own session for delete where applicable. |
| **Expected permissions** | Sessions/devices admin-only; logout/me any auth. |
| **Expected errors** | 401 kicked/reuse/expired; 403 non-admin on session APIs. |
| **Expected loading** | Auth bootstrap until `ready`. |
| **Expected success** | Silent refresh keeps SPA logged in; revoke removes other clients. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | Refresh cookie HttpOnly; reuse detection; force always revokes priors. |

---

## F04 — Student dashboard & multi-assessment

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | List published grade-scoped assessments with rollup status (`available` \| `in_progress` \| `completed`). Detail shows subject rounds sequential statuses; scores only if `showScoresToStudent`. |
| **Expected UI** | `/student`, `/student/assessments/:assessmentId` cards/lists. |
| **Expected API** | `GET /api/attempts/dashboard`, `GET /api/attempts/dashboard/:assessmentId`. |
| **Expected DB changes** | Read-only for list; no writes. |
| **Expected edge cases** | Empty assessment list; empty subjects → rollup completed; window codes on detail. |
| **Expected validation** | Assessment id path; access helpers. |
| **Expected permissions** | Student Bearer. |
| **Expected errors** | 401/403 outside access; not started/ended codes when applicable. |
| **Expected loading** | React Query loading on dashboard/detail. |
| **Expected success** | Navigate to start subject when available. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | School+grade scoped; no admin data leak. |

---

## F05 — Subject attempt start / discard / live quiz / submit

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | Start creates unique attempt; incomplete restart discards (or finalizes if expired) then fresh (`resumed` always false). Forward-only answers. Leave/reload before deadline discards. Manual `/submit` exists; student UI primarily completes via answer path. Completed cannot restart. |
| **Expected UI** | `/student/assessment/:attemptId`, `/student/subject-complete`, `/student/complete`; quiz session helpers. |
| **Expected API** | `POST /api/attempts/start`; `POST /:id/discard`; `GET /:id/current`; `POST /:id/answer`; `POST /:id/submit`. |
| **Expected DB changes** | `subject_attempts`, `attempt_responses`; student status `in_progress`/`completed`; notifications on submit. |
| **Expected edge cases** | Sequential subject lock; no questions; strip `correctAnswer` from client payloads; mid-attempt after `endsAt` not re-gated on current/answer. |
| **Expected validation** | Prior subject done; own attempt; not already completed. |
| **Expected permissions** | Student; own attempt only. |
| **Expected errors** | 400 already answered / cannot restart; 403 window; 404 wrong attempt. |
| **Expected loading** | Quiz entering/active states; mutations pending. |
| **Expected success** | Progress to next question or complete pages. |
| **Expected analytics** | N/A — Not implemented in current project. (Response telemetry columns may store browser/device — not SaaS analytics.) |
| **Expected security** | No correct answers leaked; authz on attempt id. |

---

## F06 — Timer & auto-submit sweeper

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | `deadlineAt = startedAt + timerMinutes` (per-subject override). Client countdown display-only. Expiry auto-submits via request paths or in-process sweeper (~15s, up to 100 rows). Single API process assumption. |
| **Expected UI** | Countdown on `AssessmentPage`; no pause control. |
| **Expected API** | No dedicated timer API; enforced on attempt routes + sweeper. |
| **Expected DB changes** | Status → `auto_submitted`; scores; `autoSubmitted` true; unanswered count. |
| **Expected edge cases** | `paused` not selected by sweeper; fake auto-submit before deadline rejected; `warningMinutes` unused for tones. |
| **Expected validation** | Auto path only when expired. |
| **Expected permissions** | Server process for sweeper. |
| **Expected errors** | Premature auto-submit rejected on `/submit`. |
| **Expected loading** | Countdown tick interval on client. |
| **Expected success** | Expired attempts finalized without student click. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | Server-side deadline authority (client cannot extend). |

---

## F07 — Subjective/objective scoring + review + manual score

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | Objective types graded on answer. `short_text`/`long_text`: heuristic → OpenRouter (if key) → review fallback. Confidence ≥ 0.8 trusts AI; else `needsReview`. Finalize score: `manualScore` ?? `aiScore` ?? (`isCorrect` ? 1 : 0). Manual score 0–1 clears review. |
| **Expected UI** | Transparent to student during quiz; Admin Reports review section. |
| **Expected API** | Scoring on `POST .../answer`; `GET /api/reports/review-queue`; `POST /api/reports/responses/:id/score`. |
| **Expected DB changes** | `attempt_responses` score fields / `needsReview`; attempt aggregates on finalize. |
| **Expected edge cases** | No API key → paraphrase to review; heuristic typo still auto-pass; low confidence keeps AI score but needs review. |
| **Expected validation** | `manualScore` 0–1. |
| **Expected permissions** | Answer: student; review/score: admin. |
| **Expected errors** | OpenRouter failures → review path (not hard fail attempt). |
| **Expected loading** | Answer mutation waits on grading; admin review actions pending. |
| **Expected success** | Auto-pass obvious matches; queue uncertain; admin resolves. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | `OPENROUTER_API_KEY` server-only; students never see grading internals beyond allowed score visibility. |

---

## F08 — Admin students CRUD + import

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | List/search/create/patch students; import CSV/XLSX upsert by `(schoolId, registrationId)`; school-names distinct; sample downloads. DELETE API exists; UI prefers deactivate via PATCH. |
| **Expected UI** | `/admin/students` sheets/dialogs; debounced search; import. |
| **Expected API** | `/api/students*` including import, school-names, samples. |
| **Expected DB changes** | `students` rows; grade FK. |
| **Expected edge cases** | Invalid grade mapping on import; duplicate REG. |
| **Expected validation** | `REG_ID_PATTERN` on writes; grade in school. |
| **Expected permissions** | Admin (samples public). |
| **Expected errors** | 400 validation; 409 unique conflicts. |
| **Expected loading** | Table/query loading; import progress/result. |
| **Expected success** | Roster usable for login. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | Admin-only mutations; public samples contain no PII secrets. |

---

## F09 — Assessments lifecycle

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | Create draft with defaults; attach subjects as ordered rounds; publish/close/republish; notify **acting admin** only. No delete endpoint. |
| **Expected UI** | `/admin/assessments`, `/admin/assessments/:id` create/edit/publish/close. |
| **Expected API** | `GET/POST/PATCH /api/assessments`; `POST /:id/publish`, `/:id/close`. |
| **Expected DB changes** | `assessments`, `assessment_subjects`, `notifications`. |
| **Expected edge cases** | Default subjects = all active if omitted; republish allowed. |
| **Expected validation** | Zod config; subjectIds. |
| **Expected permissions** | Admin. |
| **Expected errors** | 400 validation; 404 missing. |
| **Expected loading** | List/detail query + mutation pending. |
| **Expected success** | Students see assessment when published+window. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | Admin-only; no student mutate. |

---

## F10 — Questions bank + import + images

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | CRUD questions keyed by grade+subject (not assessmentId in DB). Import with round context; image upload to local storage; samples public. Inactive excluded from draws. |
| **Expected UI** | Nested `/admin/assessments/:assessmentId/rounds/:subjectId/questions`; top-level `/admin/questions` redirects to assessments. |
| **Expected API** | `/api/questions*` CRUD, import, upload-image, samples. |
| **Expected DB changes** | `questions`; files under `UPLOAD_DIR`. |
| **Expected edge cases** | DELETE API without UI; S3 provider throws; Drive URL resolve in UI only. |
| **Expected validation** | Types; MIME/size; import context match. |
| **Expected permissions** | Admin (samples public). |
| **Expected errors** | 400 validation; storage errors. |
| **Expected loading** | List + upload pending. |
| **Expected success** | Images served via `/uploads/*`; questions available for attempts. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | Admin upload; prod upload dir ownership; body size limits (nginx 20m). |

---

## F11 — Grades & subjects settings

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | List/create/patch grades and subjects; deactivate via `isActive`; no DELETE; patch cannot change grade `level` or subject `code`. |
| **Expected UI** | `/admin/settings` sections. |
| **Expected API** | `/api/settings/grades*`, `/subjects*`. |
| **Expected DB changes** | `grades`, `subjects`. |
| **Expected edge cases** | Unique level/label/code/name conflicts. |
| **Expected validation** | Uniqueness; immutable fields omitted from Zod patch. |
| **Expected permissions** | Admin. |
| **Expected errors** | 400/409 constraint errors. |
| **Expected loading** | Settings queries/mutations. |
| **Expected success** | Catalog drives students/questions/assessments. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | Admin-only. |

---

## F12 — Admin users + avatars + passwords

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | List/create/patch admins; change own password; reset other password (bumps sessionVersion); avatar upload/delete; cannot deactivate self. |
| **Expected UI** | `/admin/users`; layout user menu password/avatar. |
| **Expected API** | `/api/users*` including `me/change-password`, `me/avatar`. |
| **Expected DB changes** | `users` password hash, `avatarUrl`, `sessionVersion`, `isActive`. |
| **Expected edge cases** | Users list not school-filtered in current API; no forgot-password email. |
| **Expected validation** | Password min 8; email unique. |
| **Expected permissions** | Admin. |
| **Expected errors** | 400 self-deactivate; 409 email; 401 bad current password. |
| **Expected loading** | Form pending; avatar upload pending. |
| **Expected success** | New admin can log in; reset kicks sessions. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | bcrypt; reset invalidates sessions; avatars local disk. |

---

## F13 — Reports dashboard / lists / student / Excel / prune

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | Dashboard KPIs; filters; paginated list; student detail; stream XLSX export; prune with password+confirm; review queue + manual score (F07). Done = submitted/auto_submitted. Pass/fail uses `passingScore`. |
| **Expected UI** | `/admin` tiles; `/admin/reports` filters/tables/export/prune/review. |
| **Expected API** | `/api/reports/dashboard|filters|list|student/:id|export|prune|review-queue` + score. |
| **Expected DB changes** | Reads for reports; prune deletes attempt data per route; score updates responses. |
| **Expected edge cases** | Large export needs long timeouts; `averageTimeMinutes` may not be tiled. |
| **Expected validation** | Prune password + confirm; export format xlsx. |
| **Expected permissions** | Admin. |
| **Expected errors** | 401/403; prune reject; export failures. |
| **Expected loading** | Query loading; export download wait (long). |
| **Expected success** | File download; KPIs match data; prune clears attempts. |
| **Expected analytics** | N/A — Not implemented in current project. (In-app reports ≠ product analytics.) |
| **Expected security** | Prune gated; admin-only; export over HTTPS in prod. |

---

## F14 — In-app notifications

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | Create on assessment publish/close, attempt submit/complete, TOTP security events. List last 50 + unread; mark one/all read. `notifySchoolAdmins` where used. |
| **Expected UI** | Admin `NotificationBell` (poll ~30s). **Student bell UI: Not implemented in current project.** |
| **Expected API** | `GET /api/notifications`; `POST /:id/read`; `POST /read-all`. |
| **Expected DB changes** | `notifications` insert/update `readAt`. |
| **Expected edge cases** | Target-scoped; no email/push. |
| **Expected validation** | Ownership of notification id. |
| **Expected permissions** | Any authenticated for own notifications. |
| **Expected errors** | 404 wrong id; 401. |
| **Expected loading** | Bell query polling. |
| **Expected success** | Unread badge clears on read. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | Cannot read others’ notifications. |

---

## F15 — Theme toggle + admin shell chrome

| Dimension | Expected |
|-----------|----------|
| **Expected behavior** | Admin layout nav, user menu, theme light/dark/system stored in `localStorage` `levelup.theme` (default light); toggle sets explicit light/dark. Lazy admin routes under shell. |
| **Expected UI** | `AdminLayout`, `ThemeToggle`, sidebar active matching, Suspense “Loading…”. |
| **Expected API** | Indirect: me/logout/avatar/password/notifications. |
| **Expected DB changes** | None for theme; avatar via users. |
| **Expected edge cases** | Student hitting `/admin` → `/admin/login`; unknown routes → `/login`. |
| **Expected validation** | N/A (client preference). |
| **Expected permissions** | Client redirect if role student / unauthenticated. |
| **Expected errors** | Redirects rather than error pages (no dedicated 404). |
| **Expected loading** | Auth ready + route Suspense. |
| **Expected success** | Theme persists across reload; nav works. |
| **Expected analytics** | N/A — Not implemented in current project. |
| **Expected security** | UI gate only — API must still enforce admin. |

---

## Cross-cutting infrastructure checks

| Area | Expected behavior | Expected security / errors |
|------|-------------------|----------------------------|
| Health | `GET /health` OK JSON | Unauthenticated OK |
| Uploads static | `GET /uploads/*` serves `UPLOAD_DIR` | Do not expose sensitive non-upload paths |
| Rate limits | `/api` 120/min; `/api/auth` 20/min | 429 when exceeded |
| CORS | Exact frontend origin(s) | Reject bad Origin in prod |
| Sweeper | Single process | Multi-instance: **unsupported** without redesign |
| CI | **Not implemented in current project.** | N/A |
| Analytics SDK | **Not implemented in current project.** | N/A |
| Email / payments / S3 working | **Not implemented in current project.** | S3 stub throws if selected |

---

## Sign-off

| Feature | Pass | Tester | Date | Notes |
|---------|------|--------|------|-------|
| F01 Student login | | | | |
| F02 Admin TOTP | | | | |
| F03 Sessions | | | | |
| F04 Dashboard | | | | |
| F05 Attempts | | | | |
| F06 Timer/sweeper | | | | |
| F07 Scoring | | | | |
| F08 Students | | | | |
| F09 Assessments | | | | |
| F10 Questions | | | | |
| F11 Settings | | | | |
| F12 Users | | | | |
| F13 Reports | | | | |
| F14 Notifications | | | | |
| F15 Shell/theme | | | | |
| Deploy smoke CP-9 | | | | |
