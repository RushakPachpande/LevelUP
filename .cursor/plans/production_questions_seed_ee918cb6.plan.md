---
name: Production questions seed
overview: Add a new Prisma seed script that hardcodes the 40 production mock-test questions transcribed from `questions/LevelUp_MockTest_G{5–8}.docx`, mapped to the existing Question schema—without changing the demo `seed.ts` yet.
todos:
  - id: transcribe-bank
    content: Hardcode all 40 Qs + keys from G5–G8 DOCX into typed data in seed-production.ts
    status: completed
  - id: seed-bootstrap
    content: Mirror demo seed wipe + school/grades/subjects/admin/students bootstrap
    status: completed
  - id: seed-questions-assessments
    content: "Insert questions and one 30-min mock assessment per grade (questionsPerSubject: 3)"
    status: completed
isProject: false
---

# Production mock-test seed script

## What the DOCX files contain

Four papers under [`questions/`](questions/): `LevelUp_MockTest_G5.docx` … `G8.docx`. No images. Answer keys are in the document body (comments XML is unused). Shared header: **10 marks, 30 minutes**, subjects **Mathematics · English · Science · Social Studies**.

| Grade | Math | English | Science | Social | Special |
|------:|-----:|--------:|-------:|-------:|---------|
| 5 | 3 | 2 | 3 | 2 | Q5 fill-in → `short_text` (`laughed`) |
| 6 | 2 | 3 | 3 | 2 | all MCQ |
| 7 | 3 | 2 | 3 | 2 | all MCQ |
| 8 | 2 | 2 | 3 | 3 | all MCQ |

Total: **40 questions**. 39 are A–D single choice; G5 Q5 is the only non-MCQ.

Correct answers come from each paper’s “Answer Key — Grade N” section. Option strings in DB will be the option text **without** the `A)` / `B)` prefix; `correctAnswer` must be the exact matching option string (or `"laughed"` for the short-text item)—same contract as [`api/src/modules/questions/routes.ts`](api/src/modules/questions/routes.ts) and [`api/src/lib/scoring/objective.ts`](api/src/lib/scoring/objective.ts).

Preserve Unicode from the papers (`−`, `₹`, superscripts like `3⁸`, curly quotes in stems).

Subject mapping to existing seed codes in [`api/prisma/seed.ts`](api/prisma/seed.ts):

- Mathematics → `mathematics`
- English → `english`
- Science → `science`
- Social Studies → `social_science` (keep code; display name can stay **Social Science** to match the app, or **Social Studies** to match the papers—default: keep **Social Science** / `social_science`)

## Approach (chosen)

**New file only:** [`api/prisma/seed-production.ts`](api/prisma/seed-production.ts)  
Do **not** replace or rewrite [`api/prisma/seed.ts`](api/prisma/seed.ts). No DOCX parser at runtime (no new dependency)—transcribe into typed TypeScript data so the bank is reviewable and deterministic.

Script shape (mirror demo seed, production bank):

1. Wipe same tables as demo seed (attempts → questions → users → school graph).
2. Create school, grades 5–8, four subjects, admin (`admin@levelup.local` / `Admin@123`), same demo students.
3. Insert the 40 hardcoded questions (`type`: `single_mcq` or `short_text`; `content: { text, options? }`; `correctAnswer`; `status: 'active'`).
4. Create **one published assessment per grade** aligned to the paper: name like `Grade N Mock Assessment`, `timerMinutes: 30`, `warningMinutes: 5`, `questionsPerSubject: 3` (banks have 2–3 per subject; attempt slice takes `min(available, 3)`, so each grade still yields all 10 items), `passingScore: 40`, shuffle on, instructions from the papers.

Optional npm script later (out of this pass unless you want it now): `"prisma:seed:production": "npx tsx prisma/seed-production.ts"`.

## Data encoding example

```ts
{
  gradeLevel: 5,
  subjectCode: 'mathematics',
  type: 'single_mcq',
  text: 'A bookshelf has 5 shelves. Each shelf holds 126 books. How many books does the bookshelf hold in total?',
  options: ['531', '630', '605', '720'],
  answer: '630',
}
```

G5 English fill-in:

```ts
{
  gradeLevel: 5,
  subjectCode: 'english',
  type: 'short_text',
  text: "Identify the verb in the sentence below...\n'The children laughed loudly at the funny clown.'\nThe verb is: ________",
  answer: 'laughed',
}
```

## Out of scope (further work after your review)

- Wiring this as the default Prisma seed / CI
- Runtime DOCX import
- Changing assessment `questionsPerSubject` model for uneven banks
- Replacing the random demo bank in `seed.ts`
