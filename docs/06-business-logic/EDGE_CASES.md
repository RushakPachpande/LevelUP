# Edge Cases — LevelUP

> Unusual but handled (or explicitly unhandled) paths from source inspection.

---

## Authentication

| Edge case | Behavior | Source |
|-----------|----------|--------|
| Student ID wrong case | Matches (mode insensitive) | auth student login |
| Student login with weird characters | Allowed if min length 1 (pattern not applied) | auth vs registration-id |
| Student active but no published windowed assessment | 403 `NO_ASSESSMENT` | auth + assessment-access |
| Force login while mid-quiz elsewhere | Prior sessions revoked; incomplete attempts discarded | auth + lifecycle |
| Admin TOTP + valid trusted device | Skips TOTP; does not mint new device | auth login |
| rememberDevice without verifying TOTP this request | No new device (e.g. TD skip path) | auth login |
| Logout | Keeps `levelup_td` | auth logout comment |
| Refresh reuse after theft/replay | Family revoked; `REFRESH_REUSE` | auth-sessions |
| Access JWT after refresh rotation | Still accepted until access TTL if `replacedById` set | middleware comment |
| Admin list users across schools | Returns all users | users GET |
| Password reset by another admin | Victim `sessionVersion++` → kick | users reset |

---

## Assessments & windows

| Edge case | Behavior | Source |
|-----------|----------|--------|
| `startsAt`/`endsAt` null | Open-ended window | isAssessmentInWindow |
| List vs detail window | List filters; detail re-checks with codes | assessment-access |
| Closed then republish | Allowed | publish route |
| Publish when already published | Idempotent return | publish route |
| Assessment ends while student mid-attempt | `/current`/`/answer` do not re-check endsAt | attempts routes |
| Empty subject list on assessment | Rollup status `completed` | rollupAssessmentStatus |
| Create assessment without subjectIds | All active subjects attached | assessments create |

---

## Attempts & timer

| Edge case | Behavior | Source |
|-----------|----------|--------|
| Restart after early leave | Discard old + new attempt (new shuffle) | start |
| Restart after expiry | Finalize then 400 already completed | start |
| Discard when expired | Auto-finalize instead | discard |
| F5 / reload during quiz | Client discard (unless expired) | quiz-session + assessment |
| React Strict Mode double mount | 500ms grace avoids false discard | quiz-session |
| Sweeper lag | Up to ~15s (+ backlog of 100/tick) | attempt-sweeper |
| `paused` attempts | Not swept; still finalized on request paths | sweeper vs lifecycle |
| Concurrent double start same subject | Unique constraint risk — no special handler in routes | schema unique |
| Empty answer submitted | Server accepts `answer: unknown` | answer route |
| `warningMinutes` | Returned but UI tones ignore it | assessment.tsx |
| `/submit` from student UI | Not called by listed pages | assessment.tsx |
| `resumed: true` | Never returned | start handler |
| Fake `auto: true` before deadline | `{ ok: false, remainingMs }` | submit |
| Show scores false | Scores omitted from student payloads | current/dashboard |

---

## Scoring

| Edge case | Behavior | Source |
|-----------|----------|--------|
| No OpenRouter key | Subjective → needsReview (unless heuristic ≥0.95) | pipeline |
| OpenRouter HTTP error | null → fallback needsReview | openrouter-grader |
| Malformed AI JSON | One retry then null | openrouter-grader |
| Low AI confidence | needsReview true; score kept | pipeline |
| Partial aiScore fractions | Sum into attempt score; maxScore = N questions | finalize |
| Objective null correctAnswer | needsReview | objective.ts |
| Manual score after AI | manualScore wins in aggregation | finalize + reports |

---

## Roster / questions / import

| Edge case | Behavior | Source |
|-----------|----------|--------|
| Student import duplicate reg ID | Update existing | students import |
| Question import context mismatch | Block entire import | questions import |
| Question import row error after context OK | Prior creates remain (no full transaction rollback) | questions import |
| Hard DELETE student/question | API yes, UI no | routes vs pages |
| Assessment delete | Not implemented | assessments routes |
| Google Drive share URL in media | UI resolves to thumbnail | media.ts |
| Inactive grade/subject on question write | Rejected by assert | questions routes |

---

## Reports / prune

| Edge case | Behavior | Source |
|-----------|----------|--------|
| Large export | Server timeouts extended to 10 minutes | index.ts |
| Prune | Does not delete students/questions/assessments | prune handler |
| Dashboard `averageTimeMinutes` | API returns; dashboard UI omits tile | reports vs dashboard.tsx |
| Grade list without published assessment | Grade report uses latest published for grade — edge if none (service behavior) | reports service |

---

## Notifications / theme / storage

| Edge case | Behavior | Source |
|-----------|----------|--------|
| Publish notification | Only acting admin, not all admins | assessments routes |
| Student notifications | Created but no student bell UI | lifecycle vs components |
| Theme system mode | Stored; toggle sets explicit light/dark | theme.tsx |
| STORAGE_PROVIDER=s3 | Uploads throw | storage.ts |
| Missing upload file on delete | Local delete ignores missing | storage.ts |

---

## Seed / demo

| Edge case | Behavior | Source |
|-----------|----------|--------|
| seed reset | Deletes attempts/users/students/etc then recreates DEMO school | seed.ts |
| Demo passwords / reg IDs | Documented in seed (Admin@123, REGxxxx) | seed.ts |

---

## Documented non-cases (absent)

| Case | Status |
|------|--------|
| Resume with heartbeat | Not implemented in current project. |
| Tab blur penalties | Not implemented in current project. |
| Email bounce handling | Not implemented in current project. |
| Payment webhook races | Not implemented in current project. |
| Analytics identity merge | Not implemented in current project. |
