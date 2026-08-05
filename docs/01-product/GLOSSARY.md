# Glossary — LevelUP

> Terms as used in `api/prisma/schema.prisma` and runtime code.  
> Do not confuse with archived PRD vocabulary (e.g. heartbeat session).

---

## Domain entities

| Term | Meaning | Source |
|------|---------|--------|
| **School** | Tenant container for grades, subjects, users, students, assessments, questions. | `School` model |
| **Grade** | Level within a school (e.g. Grade 5); has `label`, `level`, `sortOrder`. | `Grade` |
| **Subject** | Curriculum subject (`code`, `name`) used as assessment rounds and question banks. | `Subject` |
| **User (Admin)** | Staff account with `role: admin`, email/password, optional TOTP. | `User`, `Role` enum |
| **Student** | Examinee identified by `registrationId` within a school. | `Student` |
| **Registration ID** | Student login identifier; roster pattern max 25 `[A-Za-z0-9_-]`. | `registrationId`; `registration-id.ts` |
| **Question** | Bank item with `type`, JSON `content`, optional `correctAnswer`, `status`. | `Question` |
| **Assessment** | Exam configuration for a grade: timer, shuffle, window, status, subjects. | `Assessment` |
| **Assessment subject / round** | Ordered link `AssessmentSubject` tying a subject to an assessment (optional timer override). | `AssessmentSubject` |
| **Subject attempt** | One student’s run of one subject within one assessment. | `SubjectAttempt` |
| **Attempt response** | Answer to one question within an attempt, with scoring fields. | `AttemptResponse` |
| **Notification** | In-app message targeted at a user or student. | `Notification` |
| **Auth session** | Refresh-token session row with family rotation metadata. | `AuthSession` |
| **Trusted device** | Admin cookie-backed MFA skip token (24h). | `TrustedDevice` |
| **Audit log** | Schema model for audit events. | `AuditLog` — product write coverage not documented as a user feature here |

---

## Status enums

| Term | Values | Notes |
|------|--------|-------|
| **AssessmentStatus** | `draft`, `published`, `closed` | Student visibility: published + window |
| **AttemptStatus** | `not_started`, `in_progress`, `paused`, `voided`, `submitted`, `auto_submitted` | Active paths use in_progress, submitted, auto_submitted; paused handled in helpers; not_started/voided unused in attempt routes |
| **StudentAssessmentStatus** | `not_started`, `in_progress`, `completed` | Aggregate on `Student.status` |
| **QuestionStatus** | `active`, `inactive` | Only active enter attempts |
| **QuestionType** | See Feature 10 / schema | Eight types |
| **NotificationTargetType** | `user`, `student` | |

---

## Attempt & timer vocabulary

| Term | Meaning |
|------|---------|
| **deadlineAt** | Absolute wall-clock end time for a subject attempt |
| **timerMinutes** | Duration used to compute deadline (assessment or per-subject override) |
| **warningMinutes** | Stored/returned config; client warning tones currently hardcoded |
| **auto-submit / auto_submitted** | Finalize on expiry with answers so far |
| **discard** | Delete incomplete attempt + cascading responses; restart fresh |
| **sweeper** | In-process job (~15s) finalizing expired `in_progress` attempts |
| **questionOrder** | Frozen list of question IDs for the attempt |
| **optionOrders** | Per-question option permutation JSON |
| **currentIndex** | Forward-only pointer into `questionOrder` |
| **resumed** | Start API field; always `false` in current implementation |
| **quiz session (client)** | `sessionStorage` markers `levelup-quiz:{attemptId}` = entering\|active for reload discard |

---

## Auth vocabulary

| Term | Meaning |
|------|---------|
| **Access JWT** | Short-lived Bearer token (`sessionStorage`) |
| **Refresh token** | Opaque HttpOnly cookie `levelup_rt` |
| **familyId** | Refresh rotation lineage |
| **sessionVersion** | Integer bumped on login/logout/reset to kick old JWTs |
| **force login** | Client confirms takeover when 409 `requiresForce` |
| **SESSION_KICKED** | API code when JWT sessionVersion ≠ DB |
| **REFRESH_REUSE** | Detected reuse of rotated refresh token |
| **TOTP** | Time-based OTP via otplib; issuer `LevelUp` |
| **Trusted device cookie** | `levelup_td` |

---

## Scoring vocabulary

| Term | Meaning |
|------|---------|
| **Objective scoring** | Deterministic compare for MCQ/TF/numerical/image types |
| **Subjective pipeline** | Heuristic → OpenRouter → fallback for short/long text |
| **needsReview** | Flag for admin review queue |
| **aiScore / aiFeedback** | Model or heuristic-derived score/text stored on response |
| **manualScore** | Admin override 0–1 |
| **HEURISTIC_SHORT_CIRCUIT_SCORE** | 0.95 |
| **AI_CONFIDENCE_THRESHOLD** | 0.8 |
| **HEURISTIC_PASS_SCORE** | 0.65 |
| **TYPO_SIMILARITY_THRESHOLD** | 0.88 |
| **OpenRouter** | External chat-completions API used for grading |
| **passingScore** | Assessment threshold used in reports pass/fail |
| **showScoresToStudent** | Gate for exposing scores in student APIs/UI |

---

## UI / ops vocabulary

| Term | Meaning |
|------|---------|
| **Admin shell** | Layout with sidebar, header, theme, notifications, user menu |
| **Review queue** | Admin list of `needsReview` responses |
| **Prune** | Temporary admin action deleting school attempt data |
| **Import upsert** | Student import create-or-update by registration ID |
| **Local storage provider** | Disk files under `UPLOAD_DIR` served at `/uploads` |
| **S3 stub** | Throws when `STORAGE_PROVIDER=s3` |

---

## Explicitly unused / absent terms

| Term | Status |
|------|--------|
| Heartbeat / beacon | Not implemented in current project. |
| Tab-switch count / pause-resume | Not implemented in current project. |
| Restart quota | Not implemented in current project. |
| Payment / subscription | Not implemented in current project. |
| Analytics event | Not implemented in current project. |
| Transactional email | Not implemented in current project. |
