---
name: Students AI Dashboard
overview: Add student edit with strict RegID validation, redesign the student dashboard UI, and harden OpenRouter-based semantic grading for short/long text so paraphrases and minor typos score correctly at scale.
todos:
  - id: student-edit-regid
    content: RegID validation + Students edit Dialog (name/email/phone/grade/status/regId)
    status: completed
  - id: student-dashboard-ui
    content: "Restyle /student dashboard: header, assessment panel, subject rounds, skeletons"
    status: completed
  - id: ai-text-scoring
    content: Heuristic + improved OpenRouter prompt + pass/fail/review bands for short/long text
    status: completed
  - id: docs-openrouter
    content: Note OPENROUTER_API_KEY requirement for subjective auto-grade in HOW-TO-RUN
    status: completed
isProject: false
---

# Student Edit, Dashboard UI, AI Text Grading

## Defaults locked

- **Student edit:** Admin Students page gets an **Edit** dialog (same Dialog pattern as [users.tsx](web/src/pages/admin/users.tsx)): name, RegID, email, phone, grade, status. Create form uses the same RegID rules.
- **RegID:** `^[A-Za-z0-9_-]{1,25}$` — letters, digits, `_`, `-` only; max 25; no spaces. Shared Zod + client validation; duplicate → clear `409` (“Registration ID already exists”).
- **Admin users:** Already editable; no RegID. Scope is **students** only.
- **AI grading:** Keep OpenRouter ([`scoring.ts`](api/src/lib/scoring.ts)); improve prompt + add a cheap local heuristic before AI; band scores so clear yes/no auto-resolve and only uncertain ones hit the review queue. `OPENROUTER_API_KEY` remains required for auto-grading; without it, subjective answers stay `needsReview` (existing behavior).

```mermaid
flowchart TD
  Answer[Student submits text] --> Heuristic[Local semantic-ish check]
  Heuristic -->|strong match| AutoPass[isCorrect true]
  Heuristic -->|weak/no match| AI[OpenRouter grade]
  AI -->|score ge 0.65| AutoPass
  AI -->|score le 0.35| AutoFail[isCorrect false]
  AI -->|middle or AI fail| Review[needsReview queue]
```

## 1. Student editing + RegID rules

**Shared validation** (API + web):
- Add helper e.g. [`api/src/lib/registration-id.ts`](api/src/lib/registration-id.ts) / [`web/src/lib/registration-id.ts`](web/src/lib/registration-id.ts):
  - `REG_ID_PATTERN = /^[A-Za-z0-9_-]{1,25}$/`
  - trim; reject empty / invalid with message listing allowed characters.

**API** ([`api/src/modules/students/routes.ts`](api/src/modules/students/routes.ts)):
- Tighten Zod: `registrationId` with `.regex(...)` / `.max(25)`.
- On create/PATCH: validate + trim before write; map unique conflict to `"Registration ID already exists"`.

**Web** ([`web/src/pages/admin/students.tsx`](web/src/pages/admin/students.tsx)):
- Row **Edit** → Dialog: RegID, name, email, phone, grade, active/inactive (no self-concept; block nothing except invalid RegID).
- Create sheet: same pattern/maxLength/helper text under RegID.
- Wire PATCH for full profile update (not only `isActive`).

## 2. Student dashboard polish (`/student`)

File: [`web/src/pages/student-dashboard.tsx`](web/src/pages/student-dashboard.tsx). Keep existing API; restyle only.

- Full-bleed soft atmospheric background (token gradients / subtle pattern — not purple-glow cliché).
- Sticky header bar: brand, greeting, grade · RegID, theme / bell / avatar / logout.
- Hero assessment panel: name as primary title, instructions, timer chip, completion CTA when done.
- Subject rounds as a clear vertical list or responsive grid with:
  - Subject name, state badge (locked / available / in progress / completed) with distinct tones
  - Optional score line when allowed
  - Primary Start/Resume button; locked subjects muted with short “Complete previous subject” copy
- Loading skeletons + error RetryBlock (match admin patterns).
- Lucide icons on Start/Resume/Complete; preserve ConfirmDialog logout.
- Mobile-first spacing; use existing Card/Button/Badge tokens and `font-display`.

## 3. AI / semantic text evaluation

**Today:** short/long always `needsReview`; AI runs only if `OPENROUTER_API_KEY` and then `score >= 0.7` auto-passes ([`attempts/routes.ts`](api/src/modules/attempts/routes.ts) ~332–350). Prompt is too thin for paraphrases/typos.

**Changes in [`api/src/lib/scoring.ts`](api/src/lib/scoring.ts):**

1. **`scoreTextHeuristic(expected, student)`** (no network):
   - Normalize: lower-case, strip punctuation, collapse whitespace.
   - Pass if expected phrase is contained in student answer (or reverse for short expected keywords), or Levenshtein similarity on normalized strings ≥ ~0.85 (covers “Photosyntheses” vs “Photosynthesis”).
   - Return `{ score, reason }` or null if inconclusive.

2. **Stronger OpenRouter system prompt**:
   - Grade meaning, not exact wording; accept synonyms/paraphrase; tolerate minor spelling errors; score 0–1; reject off-topic; reply JSON only `{"score":n,"feedback":"..."}`.
   - Include question type hint (short vs long) for stricter vs freer answers.

3. **Pipeline in answer submit** (same file / attempts route):
   - Heuristic strong pass (≥ 0.85) → `isCorrect: true`, `needsReview: false`, store `aiScore` as heuristic score or tag feedback `"Matched expected answer (local)"`.
   - Else if API key → OpenRouter.
   - Bands: `≥ 0.65` pass, `≤ 0.35` fail (clear incorrect), else `needsReview: true` (ambiguous → admin queue).
   - Log/keep `aiFeedback` for reports.

4. **Ops:** Document in [`HOW-TO-RUN.md`](HOW-TO-RUN.md) that subjective auto-grading needs `OPENROUTER_API_KEY` (and optional `OPENROUTER_MODEL`). No new provider.

Review queue UI stays for the middle band and AI outages.

## Implementation order

1. RegID helper + students API/UI edit dialog  
2. Student dashboard restyle  
3. Heuristic + OpenRouter prompt + scoring bands in attempts path  
4. HOW-TO-RUN note for OpenRouter

## Out of scope

- Bulk re-grade of historical responses  
- Changing objective MCQ scoring  
- Student self-serve profile edit  
- New AI vendor beyond OpenRouter
