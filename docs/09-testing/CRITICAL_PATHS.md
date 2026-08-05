# Critical Paths

Must-pass end-to-end flows for release or clone acceptance. Behavior sourced from README, `api/src/modules/**`, and [../01-product/FEATURE_CATALOG.md](../01-product/FEATURE_CATALOG.md).

Related: [QA_CHECKLIST.md](./QA_CHECKLIST.md) · [../11-rebuild-guide/CLONE_VERIFICATION.md](../11-rebuild-guide/CLONE_VERIFICATION.md)

---

## CP-1 — Admin bootstrap → publish assessment

**Actors:** Admin  
**Goal:** School catalog + exam ready for students

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | `POST /api/auth/admin/login` (seed: `admin@levelup.local` / `Admin@123`) | Session; land `/admin` |
| 2 | Settings: grades/subjects present (seed or create) | List APIs return active items |
| 3 | Students: at least one active student for target grade | Login later succeeds |
| 4 | Assessment detail: subjects as rounds; questions bank populated | Questions for grade+subject |
| 5 | Create/edit assessment window + timer + `questionsPerSubject` | Persisted draft |
| 6 | Publish | Status `published`; notification for acting admin |

**Failure if:** Students can log in without a published in-window assessment, or publish without subjects/questions leaves empty attempts.

---

## CP-2 — Student login → multi-assessment dashboard

**Actors:** Student  
**Goal:** Authenticate and see available exams

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | `/login` with registration ID (e.g. `REG5001`) | JWT; `/student` |
| 2 | Dashboard lists published grade-scoped assessments | Rollup status correct |
| 3 | Open assessment detail | Subjects sequential statuses |
| 4 | Second browser login without force | 409 with clear code |
| 5 | Force login | Prior session kicked; incomplete discarded if any |

**Failure if:** Login works with no assessments (`NO_ASSESSMENT` must fire); multi-device without force succeeds.

---

## CP-3 — Subject attempt (happy path)

**Actors:** Student  
**Goal:** Complete one subject within timer

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | Start subject | Attempt `in_progress`; `deadlineAt` wall-clock |
| 2 | Answer each question once | Index advances; objective/subjective scored |
| 3 | Finish last question | Navigate subject-complete; attempt submitted |
| 4 | Next subject unlocks only after prior done | Sequential lock |
| 5 | Complete all subjects | Assessment rollup completed; optional scores if `showScoresToStudent` |

**Failure if:** Back navigation to previous questions works; resume of incomplete attempt after leave (must discard).

---

## CP-4 — Leave / reload discard (non-negotiable)

**Actors:** Student  
**Goal:** Incomplete leave before deadline discards attempt

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | Start subject; answer ≥1 question | Responses exist |
| 2 | Leave quiz route or reload before deadline | Client discard + API discard |
| 3 | Start again | Fresh attempt; `resumed` false; prior answers gone |
| 4 | No restart quota error | Unlimited discard/restart until completed |

**Failure if:** Heartbeat resume, pause, or restart quota appears (historical archive behavior — not current).

---

## CP-5 — Deadline auto-submit (non-negotiable)

**Actors:** Student + API process  
**Goal:** Expiry finalizes answers so far

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | Start with short `timerMinutes` (or wait sweeper) | `deadlineAt` in past |
| 2a | Student still on page | `/current` or answer path auto-finalizes |
| 2b | Student away | Sweeper ≤ ~15s + finalize → `auto_submitted` |
| 3 | Scores/notifications written | Unanswered counted; status not discarded |

**Failure if:** Expired open attempt stays `in_progress` indefinitely with single API process running.

---

## CP-6 — Subjective scoring + admin review

**Actors:** Student, Admin, optional OpenRouter  
**Goal:** Heuristic / AI / human path

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | Answer obvious short_text match | Auto `isCorrect`; not in review |
| 2 | Answer paraphrase without key | `needsReview` |
| 3 | With `OPENROUTER_API_KEY`, paraphrase high confidence | Auto accept |
| 4 | Low confidence AI | Review queue |
| 5 | Admin `POST .../responses/:id/score` | Clears review; score applied |

**Failure if:** All subjectives require review when heuristic should short-circuit; or review scores ignored in finalize.

---

## CP-7 — Reports export & prune

**Actors:** Admin  
**Goal:** Operational reporting

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | Complete ≥1 student attempt | Dashboard/list show data |
| 2 | `GET /api/reports/export` | XLSX downloads |
| 3 | Behind nginx: export location timeout 600s | No premature 504 for large sets |
| 4 | Prune with password + confirm | Attempt data removed per route |

**Failure if:** Export hangs without server timeout headroom; prune without password succeeds.

---

## CP-8 — Admin security (TOTP + sessions)

**Actors:** Admin  
**Goal:** MFA and session hygiene

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | Enable TOTP via settings | QR/setup → enable |
| 2 | Login requires code (no TD) | Blocked until code |
| 3 | Remember device | 24h skip TOTP |
| 4 | Revoke session / other sessions | Target kicked (`SESSION_KICKED`) |
| 5 | Logout | Refresh cleared; TD retained |

**Failure if:** TOTP bypass without TD; logout clears trusted device unexpectedly.

---

## CP-9 — Production smoke (deploy)

**Actors:** Operator  
**Goal:** Hosted stack healthy

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | `GET https://api…/health` | `ok` |
| 2 | SPA loads; deep link SPA route | `try_files` → `index.html` |
| 3 | Admin login + refresh | Cookie session survives |
| 4 | Student login | Works cross-origin CORS |
| 5 | Upload image; restart API | File still served from `UPLOAD_DIR` |

See [../10-devops/DEPLOYMENT.md](../10-devops/DEPLOYMENT.md).

---

## Priority order for regression

1. CP-4, CP-5 (attempt semantics)  
2. CP-2, CP-3 (student happy path)  
3. CP-1, CP-6, CP-7 (admin + scoring + reports)  
4. CP-8, CP-9 (security + deploy)
