# Test Cases

Derived from automated scoring tests and runtime business rules. Cases marked **Automated** exist in `api/src/lib/scoring/**/*.test.ts`. All others are **Manual** (or rebuild targets) — not automated in the current project.

Related: [TESTING_STRATEGY.md](./TESTING_STRATEGY.md) · [../01-product/BUSINESS_RULES.md](../01-product/BUSINESS_RULES.md) · [../06-business-logic/EDGE_CASES.md](../06-business-logic/EDGE_CASES.md)

---

## TC-SCORE — Text normalize (Automated)

| ID | Case | Expected | Source |
|----|------|----------|--------|
| TC-SCORE-N01 | Lowercase + trim | `"  PHOTOSYNTHESIS  "` → `photosynthesis` | `text-normalize.test.ts` |
| TC-SCORE-N02 | Strip punctuation, collapse whitespace | `"Hello,   world!!!"` → `hello world` | same |
| TC-SCORE-N03 | NFC unicode equivalence | combining `é` equals precomposed | same |
| TC-SCORE-N04 | Nullish | `null` / `undefined` → `''` | same |
| TC-SCORE-N05 | Compact collapses spaces | `"Photo Synthesis"` → `photosynthesis` | `normalizeTextCompact` |
| TC-SCORE-N06 | Compact ignores punctuation | `"photo-synthesis!"` → `photosynthesis` | same |

---

## TC-SCORE — Heuristic (Automated)

Expected answer fixture: `Photosynthesis`.

| ID | Case | Expected | Source |
|----|------|----------|--------|
| TC-SCORE-H01 | Exact / case variants | Non-null; score ≥ short-circuit threshold | `text-heuristic.test.ts` positives |
| TC-SCORE-H02 | Spaced / typos / keyword-in-sentence | Short-circuit match | same |
| TC-SCORE-H03 | Semantic paraphrase without keyword | `null` (defer to AI) | paraphrases |
| TC-SCORE-H04 | Clearly wrong answers | `null` | negatives |
| TC-SCORE-H05 | Empty / whitespace answer | `null` | empty suite |

---

## TC-SCORE — Subjective pipeline (Automated)

| ID | Case | Expected | Source |
|----|------|----------|--------|
| TC-SCORE-P01 | Exact match with API key | AI not called; `isCorrect=true`; `needsReview=false` | `subjective-pipeline.test.ts` |
| TC-SCORE-P02 | Paraphrase with high-confidence AI | AI called once; auto-accept | same |
| TC-SCORE-P03 | Low-confidence AI | `needsReview=true`; `isCorrect=null` | same |
| TC-SCORE-P04 | Confident AI incorrect | `isCorrect=false`; no review | same |
| TC-SCORE-P05 | AI returns null | falls back to review | same |
| TC-SCORE-P06 | No API key + paraphrase | no AI call; review | same |
| TC-SCORE-P07 | No API key + clear typo | heuristic auto-pass | same |

---

## TC-AUTH — Authentication (Manual)

| ID | Case | Expected |
|----|------|----------|
| TC-AUTH-01 | Student login valid REG + published in-window assessment | Access JWT; redirect `/student` |
| TC-AUTH-02 | Student inactive / unknown REG | 401 |
| TC-AUTH-03 | No published in-window assessment for grade | 403 `NO_ASSESSMENT` |
| TC-AUTH-04 | Second login without `force` while session active | 409 `ACTIVE_SESSION` or `ACTIVE_ASSESSMENT` |
| TC-AUTH-05 | Force login with incomplete attempt | Prior incomplete discarded; new session |
| TC-AUTH-06 | Admin email/password correct, TOTP off | Session + `/admin` |
| TC-AUTH-07 | Admin TOTP enabled, no TD cookie | `TOTP_REQUIRED` then code |
| TC-AUTH-08 | Trusted device cookie within 24h | Skip TOTP |
| TC-AUTH-09 | Refresh cookie rotation | New access JWT; reuse of old refresh → family revoke |
| TC-AUTH-10 | Logout | Session revoked; `levelup_rt` cleared; TD cookie kept |
| TC-AUTH-11 | Auth rate limit burst | 429 after 20/min on `/api/auth` |

---

## TC-ATTEMPT — Attempt lifecycle (Manual)

| ID | Case | Expected |
|----|------|----------|
| TC-ATTEMPT-01 | Start first subject | `SubjectAttempt` created; `deadlineAt` set; questions ordered |
| TC-ATTEMPT-02 | Start with incomplete same subject | Discard (or finalize if expired) then fresh; `resumed=false` |
| TC-ATTEMPT-03 | Start after completed | 400 cannot restart |
| TC-ATTEMPT-04 | Start subject out of sequence | Blocked until prior subjects done |
| TC-ATTEMPT-05 | Answer advances index | Forward-only; duplicate answer 400 |
| TC-ATTEMPT-06 | Leave/reload before deadline | Client discard path; incomplete removed |
| TC-ATTEMPT-07 | Deadline expiry while on page | Auto-submit via `/current` or answer path |
| TC-ATTEMPT-08 | Deadline expiry while away | Sweeper (~15s) → `auto_submitted` |
| TC-ATTEMPT-09 | Fake auto-submit before deadline via `/submit` | Rejected |
| TC-ATTEMPT-10 | Discard after expiry | Finalize instead of discard |

---

## TC-ASSESS — Assessments admin (Manual)

| ID | Case | Expected |
|----|------|----------|
| TC-ASSESS-01 | Create assessment | Status `draft`; defaults applied |
| TC-ASSESS-02 | Publish | Status `published`; admin notification |
| TC-ASSESS-03 | Close then republish | Allowed; notify acting admin |
| TC-ASSESS-04 | Student sees only published + window + grade | List filtered |
| TC-ASSESS-05 | Outside window start | 403 `ASSESSMENT_NOT_STARTED` / `ASSESSMENT_ENDED` |
| TC-ASSESS-06 | Delete assessment | **Not implemented in current project.** |

---

## TC-ROSTER — Students / settings (Manual)

| ID | Case | Expected |
|----|------|----------|
| TC-ROSTER-01 | Create student valid REG | Persisted unique per school |
| TC-ROSTER-02 | Invalid REG pattern on admin write | Validation error |
| TC-ROSTER-03 | Import CSV upsert | Match `(schoolId, registrationId)` |
| TC-ROSTER-04 | Deactivate student | Login fails |
| TC-ROSTER-05 | Create grade/subject | Unique constraints |
| TC-ROSTER-06 | PATCH grade level / subject code | Immutable (not in schema) |

---

## TC-Q — Questions (Manual)

| ID | Case | Expected |
|----|------|----------|
| TC-Q-01 | Create MCQ / TF / numerical / text / image types | Stored active |
| TC-Q-02 | Upload image within limits | File under `UPLOAD_DIR`; URL served |
| TC-Q-03 | Import with assessment round context | Grade/subject match |
| TC-Q-04 | Inactive questions | Not drawn into new attempts |

---

## TC-REPORT — Reports & scoring ops (Manual)

| ID | Case | Expected |
|----|------|----------|
| TC-REPORT-01 | Dashboard KPIs | Counts from completed attempts |
| TC-REPORT-02 | List filters | Assessment/grade/subject/schoolName |
| TC-REPORT-03 | Excel export | XLSX stream; large exports need long nginx timeout |
| TC-REPORT-04 | Review queue | `needsReview` rows |
| TC-REPORT-05 | Manual score 0–1 | Clears review; default `isCorrect` if ≥ 0.7 |
| TC-REPORT-06 | Prune with wrong password | Rejected |
| TC-REPORT-07 | Prune with confirm | Attempt data wiped per route rules |

---

## TC-USER / TC-NOTIF (Manual)

| ID | Case | Expected |
|----|------|----------|
| TC-USER-01 | Create admin | Email unique; password ≥ 8 |
| TC-USER-02 | Cannot deactivate self | Blocked |
| TC-USER-03 | Reset password | Target `sessionVersion` bumped |
| TC-USER-04 | Avatar upload / delete | Local storage URL |
| TC-NOTIF-01 | Publish assessment | Acting admin notified |
| TC-NOTIF-02 | Student submit | Student + school admins notified |
| TC-NOTIF-03 | Mark read / read-all | `readAt` set; unread count drops |
| TC-NOTIF-04 | Student notification bell UI | **Not implemented in current project.** |

---

## TC-WEB — Frontend shell (Manual)

| ID | Case | Expected |
|----|------|----------|
| TC-WEB-01 | Deep link `/admin/reports` unauthenticated | Redirect `/admin/login` |
| TC-WEB-02 | Student hits `/admin` | Redirect `/admin/login` |
| TC-WEB-03 | Unknown path | Navigate `/login` |
| TC-WEB-04 | Theme toggle | Persists `levelup.theme` |
| TC-WEB-05 | Lazy route Suspense | “Loading…” fallback |

---

## Coverage gaps (no automated cases)

Objective scoring, all Express routes, Prisma migrations, web components, nginx/systemd deploy smoke: **manual only** in current project. See [TESTING_STRATEGY.md](./TESTING_STRATEGY.md).
