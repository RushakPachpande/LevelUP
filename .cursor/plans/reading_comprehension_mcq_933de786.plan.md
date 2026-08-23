---
name: Reading comprehension MCQ
overview: Add a shared passage entity plus scored comprehension MCQs, draw them as an atomic block after regular questions, and render a readable sticky-passage quiz layout while keeping per-question scoring identical to existing single-choice MCQs.
todos:
  - id: schema-migration
    content: Add Passage model, Question.passageId/sortOrder, comprehension_mcq enum; new Prisma migration
    status: completed
  - id: api-draw-current
    content: Atomic group draw, standalones-then-passages order, /current passage payload, scoring + question validation/import
    status: completed
  - id: admin-authoring
    content: Question type, passage attach/create UI, four-option A–D form, reports context
    status: completed
  - id: student-quiz-ui
    content: Sticky readable passage + one MCQ layout (desktop split, mobile stack) with A–D labels
    status: completed
isProject: false
---

# Reading comprehension question type

## How it will work

Students still **submit one answer at a time** (existing quiz). Regular items come first. Any selected comprehension set is **moved to the end**. The passage stays on screen in a scrollable panel while each related MCQ is shown underneath (or beside it on wide screens). Each item is scored independently like `single_mcq`.

```mermaid
flowchart LR
  start[Attempt start]
  draw[Draw N items without splitting a passage]
  order[Reorder: standalones then passage groups]
  quizN[One question at a time]
  quizC[Sticky passage plus one MCQ]
  start --> draw --> order --> quizN
  order --> quizC
```

**Feedback after submit:** the live quiz does **not** show the key or explanation today (`/answer` returns `{ saved, subjectComplete }` only). This feature will **match that**: server scores each comprehension MCQ; students are not shown A–D keys or explanations. Staff still see expected answers in reports. Optional `explanation` can be stored on create for later use, but will not be shown on the student quiz in this slice.

---

## Data model (new migration only)

Update [`api/prisma/schema.prisma`](api/prisma/schema.prisma):

- Add `QuestionType.comprehension_mcq`.
- Add `Passage`: `id`, `schoolId`, `gradeId`, `subjectId`, optional `title`, `body` (text, validate ≤ ~1000 words / ~8000 chars on write), timestamps, indexes matching questions.
- Add on `Question`: `passageId` (nullable FK), `sortOrder` (int, default 0) for authoring order inside a passage.

Rules:

- `comprehension_mcq` **must** have `passageId` and live on the same school/grade/subject as the passage.
- Standalone types must have `passageId = null`.
- A passage is never drawn unless **all** of its **active** child questions fit in remaining quota (atomic group).
- Child content: `{ text, options }` with **exactly 4** options; `correctAnswer` is the winning option **string** (same as `single_mcq`).

Scoring: treat `comprehension_mcq` like `single_mcq` in [`api/src/lib/scoring/objective.ts`](api/src/lib/scoring/objective.ts) (string match). No new attempt tables.

---

## Attempt draw and `/current` payload

Change selection in [`api/src/modules/attempts/routes.ts`](api/src/modules/attempts/routes.ts) (today: shuffle all rows, `slice(0, questionsPerSubject)`):

1. Split bank into **standalones** vs **passage groups**.
2. If `shuffleQuestions`: shuffle standalones; shuffle **group order**; shuffle **questions inside each group**. If shuffle is off: keep DB/`sortOrder`.
3. Fill quota by taking **units** (one standalone or one whole group) until `N` items; **skip** a group that does not fit remaining slots.
4. **Partition**: all selected standalones first (their relative order), then all selected groups (group order preserved from the draw).
5. Option shuffle unchanged per question.

`GET /current` should add (stripped of secrets):

```ts
passage?: { id: string; title?: string | null; body: string }
passageMeta?: { indexInPassage: number; totalInPassage: number }
```

`stripCorrect` stays; passage `body` is not secret. Progress in the header remains global `currentIndex + 1 / total`.

---

## Student quiz UI

Update [`levelup-client/src/pages/assessment.tsx`](levelup-client/src/pages/assessment.tsx):

- Widen the main column when `passage` is present (e.g. `max-w-5xl` / `max-w-6xl`).
- **Desktop:** two columns — left: passage (readable `prose`/`whitespace-pre-wrap`, max-height + internal scroll, sticky under the timer header). Right: stem + four options.
- **Mobile:** passage stacked **above** the question in a capped scroll area so the MCQ stays reachable without losing the text.
- Label options **A–D** (visual only; submit still sends option **text**).
- Progress hint e.g. `Passage question 2 of 4` in addition to `Q 7/10`.
- Keep submit-and-advance, no back navigation.

Render `comprehension_mcq` with the same radio control as `single_mcq`.

---

## Admin authoring

[`levelup-admin/src/lib/question-types.ts`](levelup-admin/src/lib/question-types.ts): add `{ value: 'comprehension_mcq', label: 'Reading comprehension' }`.

[`levelup-admin/src/pages/admin/questions.tsx`](levelup-admin/src/pages/admin/questions.tsx):

- When type is reading comprehension: textarea for **passage** (create new or pick an existing passage for this grade/subject so Q2+ share the same block), then **question stem** + **exactly 4** options with one correct radio.
- List/table: show type label; optional grouping hint (passage title / truncated body).
- Save: `POST` passage if new, then `POST /api/questions` with `passageId`.

API [`api/src/modules/questions/routes.ts`](api/src/modules/questions/routes.ts):

- CRUD for passages (staff, school-scoped) **or** accept `passage` inline on question create/patch and upsert server-side.
- Validate type/passage pairing, 4 options, one correct, word limit.
- Import: add `passageTitle` + `passageBody` columns; rows with the same body (or title+body) in one file share one `Passage`. Type `comprehension_mcq` requires those columns and exactly four options.

---

## Reports and other call sites

- Admin reports already show `question.content.text` + `correctAnswer`; include passage body when present so reviewers see context ([`levelup-admin/src/pages/admin/reports.tsx`](levelup-admin/src/pages/admin/reports.tsx) + reports API include).
- Prisma client regen after migration; any `QuestionType` switch/exhaustiveness in seeds can stay as-is unless we add a sample passage in seed (optional, not required).

---

## Out of scope (this slice)

- Showing correct answers/explanations to students after each submit.
- Putting all MCQs for a passage on a single page (you chose sticky + one-at-a-time; “all at once” is implemented as **one block at the end**, not one screen).
- Changing `maxScore` semantics: still one point per question row.
