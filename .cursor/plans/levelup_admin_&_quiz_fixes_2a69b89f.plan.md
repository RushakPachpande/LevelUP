---
name: LevelUP Admin & Quiz Fixes
overview: "Implement seven related improvements across API, admin (`levelup-admin`), and student app (`levelup-client`): password-gated deletes, per-assessment question scoping (fresh-start migration), mandatory answers, editable previous-question navigation, persistent 3-state student bulk selection, Excel import text fix, and removal of passage word limits."
todos:
  - id: shared-helpers
    content: Extract verifyAdminPassword + excelCellToString; add PasswordConfirmDialog component
    status: completed
  - id: schema-migration
    content: Add assessmentId (Question/Passage) and allowPrevious (Assessment) via new Prisma migration
    status: completed
  - id: question-scoping
    content: Persist and filter assessmentId in questions API, import, passages, and attempt question pool
    status: completed
  - id: import-text-fix
    content: Fix rich-text Excel parsing; reject [object Object]; update passage word-limit removal
    status: completed
  - id: attempt-navigation
    content: Mandatory answer validation; allowPrevious toggle; previous endpoint; editable answer upsert
    status: completed
  - id: password-deletes
    content: Password-gate all delete/deactivate endpoints; add delete UI on questions, students, assessments, users, settings
    status: completed
  - id: student-selection
    content: 3-state header checkbox, persistent selection, GET /students/ids for select-all-matching-filters
    status: completed
isProject: false
---

# LevelUP Admin & Assessment Improvements

## Architecture overview

```mermaid
flowchart LR
  subgraph admin [levelup-admin]
    DeleteUI[PasswordConfirmDialog]
    QuestionsUI[questions.tsx]
    StudentsUI[students.tsx]
    AssessUI[assessments.tsx]
  end
  subgraph api [api]
    VerifyPw[verifyAdminPassword]
    QRoutes[questions/routes]
    ARoutes[assessments/routes]
    SRoutes[students/routes]
    AttemptRoutes[attempts/routes]
  end
  subgraph client [levelup-client]
    Quiz[assessment.tsx]
  end
  DeleteUI --> VerifyPw
  QuestionsUI --> QRoutes
  StudentsUI --> SRoutes
  AssessUI --> ARoutes
  Quiz --> AttemptRoutes
```

Apps involved: **api**, **levelup-admin**, **levelup-client** (no `web/` app).

---

## 1. Password-gated delete buttons everywhere

### Current state
- Password confirmation exists only for **bulk student ops** and **reports prune** via duplicated `verifyAdminPassword` in [`api/src/modules/students/routes.ts`](api/src/modules/students/routes.ts) and [`api/src/modules/reports/routes.ts`](api/src/modules/reports/routes.ts).
- **Questions**: `DELETE /api/questions/:id` exists ([`routes.ts:776`](api/src/modules/questions/routes.ts)) but no admin UI and **no password**.
- **Students**: single deactivate uses plain `ConfirmDialog`; `DELETE /api/students/:id` has no password.
- **Assessments**: no delete endpoint — only publish/close.
- **Users / grades / subjects**: deactivate with plain confirm, no password.

### Plan

**Shared backend helper**
- Extract `verifyAdminPassword` to [`api/src/lib/verify-admin-password.ts`](api/src/lib/verify-admin-password.ts).
- Standard destructive body shape: `{ password: string, confirm: true }`.

**Shared admin component**
- Add [`levelup-admin/src/components/password-confirm-dialog.tsx`](levelup-admin/src/components/password-confirm-dialog.tsx) (password field, Enter-to-submit, 403 → "Invalid password", disabled until non-empty).
- Refactor existing bulk-student and reports prune dialogs to use it.

**API changes (password required before action)**

| Entity | Endpoint change | Notes |
|--------|-----------------|-------|
| Question | `DELETE /api/questions/:id` + optional `POST /api/questions/:id/deactivate` | Block hard delete if `AttemptResponse` rows exist; offer deactivate (`status: inactive`) instead |
| Student | `DELETE /api/students/:id`, `PATCH` deactivate, bulk endpoints | Add password to single-row deactivate/delete |
| Assessment | **New** `DELETE /api/assessments/:id` | Transaction: delete attempts/responses, cascade `AssessmentSubject`, then assessment. Block if published with attempts unless explicit force flag |
| User | `PATCH` deactivate | Add password body |
| Grade/Subject | `PATCH` deactivate in settings | Add password body |

**Admin UI — add destructive actions**

| Page | Action |
|------|--------|
| [`levelup-admin/src/pages/admin/questions.tsx`](levelup-admin/src/pages/admin/questions.tsx) | Row Delete (password dialog) |
| [`levelup-admin/src/pages/admin/students.tsx`](levelup-admin/src/pages/admin/students.tsx) | Upgrade single deactivate + add permanent delete to password dialog |
| [`levelup-admin/src/pages/admin/assessment-detail.tsx`](levelup-admin/src/pages/admin/assessment-detail.tsx) | Delete assessment (draft/closed only; warn if attempts exist) |
| [`levelup-admin/src/pages/admin/users.tsx`](levelup-admin/src/pages/admin/users.tsx) | Password-gated deactivate |
| [`levelup-admin/src/pages/admin/settings.tsx`](levelup-admin/src/pages/admin/settings.tsx) | Password-gated grade/subject deactivate |

Policy: **no destructive action executes until password verifies** (soft deactivate included per your requirement).

---

## 2. Scope questions to assessment (fresh-start migration)

### Root cause
[`Question`](api/prisma/schema.prisma) has `gradeId` + `subjectId` only. `assessmentId` is validated on create/import but **stripped before insert** ([`questions/routes.ts:692`](api/src/modules/questions/routes.ts)).

### Your choice: fresh start
- Add nullable `assessmentId` to `Question` and `Passage`.
- **New** creates/imports persist `assessmentId`.
- **Existing rows** (`assessmentId = NULL`) remain shared across all assessments with the same grade+subject until admins re-import per assessment.

### Schema migration (new migration only)
```prisma
// Question + Passage
assessmentId String? @map("assessment_id")
assessment   Assessment? @relation(...)
@@index([schoolId, assessmentId, gradeId, subjectId, status])
```

### Query/filter updates

| Operation | Filter |
|-----------|--------|
| Admin list (nested under assessment) | `assessmentId = :id OR assessmentId IS NULL` (legacy visible everywhere during transition) |
| Create / import / upload-image | Persist `assessmentId` |
| Passage list/create | Same scoping |
| Student attempt draw ([`attempts/routes.ts`](api/src/modules/attempts/routes.ts)) | Prefer `assessmentId = attempt.assessmentId`; include `NULL` legacy rows as fallback pool |

**Files to touch**
- [`api/prisma/schema.prisma`](api/prisma/schema.prisma) + new migration
- [`api/src/modules/questions/routes.ts`](api/src/modules/questions/routes.ts) — GET, POST, PATCH, import, passages
- [`api/src/modules/attempts/routes.ts`](api/src/modules/attempts/routes.ts) — question pool at start
- [`levelup-admin/src/pages/admin/questions.tsx`](levelup-admin/src/pages/admin/questions.tsx) — pass `assessmentId` in list query params

**Admin note**: show a small banner on questions page when legacy (NULL) questions are present: *"Some questions are shared across assessments. Re-import per assessment to isolate them."*

---

## 3. Mandatory answer before next question

### Current behavior
[`levelup-client/src/pages/assessment.tsx`](levelup-client/src/pages/assessment.tsx) allows empty submit; server accepts null/empty answers ([`attempts/routes.ts:510+`](api/src/modules/attempts/routes.ts)).

### Plan — always enforced (not admin-toggle)

**Server** — in `POST /:attemptId/answer`:
- Add `isAnswerProvided(type, answer)` helper (MCQ non-null, multi-select non-empty, numerical non-null, text non-empty trim, image selections non-empty).
- Reject with `400 Answer required` when empty.

**Client** — in `assessment.tsx`:
- Mirror validation in `hasValidAnswer`.
- Disable "Submit & next" when invalid; toast on click if somehow triggered.
- Keep server as source of truth.

---

## 4. Admin toggle: allow previous question (editable)

### Your choice: editable back-navigation

**Schema** — add to `Assessment`:
```prisma
allowPrevious Boolean @default(false) @map("allow_previous")
```

**Admin UI** — [`levelup-admin/src/pages/admin/assessments.tsx`](levelup-admin/src/pages/admin/assessments.tsx):
- Checkbox "Allow previous question" in create/edit form.
- Show in [`assessment-detail.tsx`](levelup-admin/src/pages/admin/assessment-detail.tsx) overview.

**API — attempt navigation**

| Change | Detail |
|--------|--------|
| `GET /:attemptId/current` | Return `allowPrevious`, `existingAnswer` (from `AttemptResponse` if any) |
| **New** `POST /:attemptId/previous` | If `assessment.allowPrevious` and `currentIndex > 0`, decrement `currentIndex` |
| `POST /:attemptId/answer` | If response exists → **update** (when `allowPrevious`); else create. Re-score on update. Still require valid answer (#3). Advance `currentIndex` after submit |

**Client** — [`levelup-client/src/pages/assessment.tsx`](levelup-client/src/pages/assessment.tsx):
- Pre-fill answer state from `existingAnswer` on load/refetch.
- Show **Previous** button when `allowPrevious && currentIndex > 0`.
- Button label stays "Submit & next" (or "Save & next" when updating a prior answer).

```mermaid
sequenceDiagram
  participant S as Student
  participant UI as assessment.tsx
  participant API as attempts/routes
  S->>UI: Click Previous
  UI->>API: POST /previous
  API-->>UI: currentIndex decremented
  UI->>API: GET /current
  API-->>UI: question + existingAnswer
  S->>UI: Edit answer, Submit
  UI->>API: POST /answer (upsert)
  API-->>UI: next question
```

---

## 5. Student table — persistent 3-state selection

### Current issues ([`students.tsx:136-138, 259-268`](levelup-admin/src/pages/admin/students.tsx))
- Selection cleared on page/search/filter change.
- Header checkbox toggles **current page only** (2-state).

### Plan

**Selection state model**
```ts
type SelectionMode = 'none' | 'page' | 'all';
// selectedIds: Set<string>  — explicit picks
// selectionMode tracks header checkbox cycle
```

**Header checkbox cycle (when no manual partial selection)**
1. **Unchecked → click** → select all rows on current page (`mode: 'page'`)
2. **Page selected → click** → select all matching current filters across all pages (`mode: 'all'`)
3. **All selected → click** → clear all (`mode: 'none'`)

**Manual row picks** → keep indeterminate `"-"` behavior (existing `somePageSelected` logic).

**Persist selection**
- Remove `page`, `limit`, `searchQ`, filter deps from the clear-selection effect.
- Clear only after successful bulk action or explicit Cancel on bulk bar.

**Select-all-across-pages API**
- New `GET /api/students/ids?q&gradeId&schoolName` returning `{ ids: string[], total: number }` (cap at 500 to match bulk limit; return warning if `total > 500`).
- When `mode === 'all'`, bulk actions send resolved ID list (or new bulk-by-filter endpoint if preferred).

**UI updates**
- Update header `aria-label` and bulk bar copy to reflect mode ("12 selected on this page" / "847 selected (all matching filters)" / partial).
- Disable bulk open if `total > 500` with explanatory toast.

---

## 6. Fix `[object Object]` question text on import

### Root cause
[`cellStr`](api/src/modules/questions/routes.ts) does not handle ExcelJS **rich-text** cells (`{ richText: [{ text: '...' }] }`). `String(value)` → `"[object Object]"`.

### Plan
- Create [`api/src/lib/excel-cell.ts`](api/src/lib/excel-cell.ts) with robust `excelCellToString(value)` handling:
  - `null` / primitives
  - `{ text }`, `{ result }` (formula)
  - `{ richText: [...] }` — join `.text` segments
  - `Date` → ISO string
  - Hyperlink objects
- Replace `cellStr` in questions import with shared helper.
- Reject `[object Object]` in `buildQuestionFromImportRow` as defense-in-depth.
- Optionally reuse in [`api/src/modules/students/routes.ts`](api/src/modules/students/routes.ts) student import (same bug class for names).

**Optional repair script** (manual, not auto-migrated): SQL/admin note to re-import affected rows; no automatic DB rewrite unless you request it later.

---

## 7. Remove word limits on question content

### Current limits
- **Question stem** (`content.text`): already unlimited — no API/UI cap.
- **Passage body**: enforced at **1000 words / 8000 chars** in [`api/src/lib/passage.ts`](api/src/lib/passage.ts) via `assertPassageBody`.

### Plan
- Remove `MAX_PASSAGE_WORDS` / `MAX_PASSAGE_CHARS` checks from `assertPassageBody` (keep non-empty requirement).
- Update admin placeholder in [`questions.tsx`](levelup-admin/src/pages/admin/questions.tsx) ("up to 1000 words" → neutral text).
- Update [`docs/06-business-logic/VALIDATION_RULES.md`](docs/06-business-logic/VALIDATION_RULES.md) if present.

No schema change needed (passage `body` is `String` / text in JSON).

---

## Deployment

Append to [`deploy/CHANGES.md`](deploy/CHANGES.md):

**Apps affected:** api, levelup-admin, levelup-client

1. `git pull`
2. `api/`: `npm ci` → `npx prisma migrate deploy` → restart API
3. `levelup-admin/`: `npm ci && npm run build` → re-serve
4. `levelup-client/`: `npm ci && npm run build` → re-serve

**Notes:** New Prisma migration adds `assessmentId`, `allowPrevious`. Legacy questions without `assessmentId` remain shared until re-imported per assessment.

---

## Implementation order (recommended)

1. Shared helpers (`verifyAdminPassword`, `excelCellToString`, `PasswordConfirmDialog`)
2. Schema migration (`assessmentId`, `allowPrevious`)
3. Question scoping + import fix + word-limit removal (API first, then admin)
4. Attempt flow (mandatory answer + previous navigation) — API then client
5. Delete buttons + password gating across admin
6. Student 3-state selection + IDs endpoint

This order avoids client/API drift during attempt changes and lets question scoping land before new imports.
