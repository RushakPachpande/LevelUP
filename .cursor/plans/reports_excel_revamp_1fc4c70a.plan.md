---
name: Reports Excel Revamp
overview: Revamp the admin reports Excel export into one sheet per subject with a single row per student attempt, question columns for Correct/Incorrect plus time in seconds, human-readable headers, integer scores (half-up), and Excel-only (remove CSV).
todos:
  - id: export-builder
    content: Rewrite buildExportRows → per-subject wide rows (Correct/Incorrect + time s, rounded scores, friendly field map)
    status: completed
  - id: xlsx-route
    content: Update GET /export to multi-sheet ExcelJS; remove CSV path
    status: completed
  - id: ui-excel-only
    content: Remove Export CSV from reports.tsx; Excel-only download
    status: completed
isProject: false
---

# Reports Excel export revamp

## Decisions locked in

- **Per question:** two columns — Result (`Correct` / `Incorrect` / blank if `isCorrect == null`) and Time (seconds).
- **Export CSV removed** from UI and API; Excel only.
- **Score rounding:** half-up via `Math.round` (2.1–2.4 → 2, 2.5–2.9 → 3). Apply to `subjectScore`, `subjectMaxScore`, and `subjectPct` (pct becomes a whole number, not one decimal).
- **Time:** `Math.round(timeSpentMs / 1000)` per question.

## Current → target shape

Today ([`api/src/modules/reports/service.ts`](api/src/modules/reports/service.ts) `buildExportRows` + [`routes.ts`](api/src/modules/reports/routes.ts)): one `"Report"` sheet, **one row per question response**, camelCase headers, `timeSpentMs`, raw float scores.

Target workbook:

```mermaid
flowchart TB
  export[GET /api/reports/export]
  export --> group[Group completed attempts by subject]
  group --> sheet1[Sheet: Math]
  group --> sheet2[Sheet: Science]
  sheet1 --> rows["One row per student subject-attempt"]
  rows --> idCols[Student + attempt summary columns]
  rows --> qCols["Q1 Result | Q1 Time s | Q2 Result | ..."]
```

- **Sheets:** one worksheet per distinct subject in the filtered result set. Sheet name = subject `name` (trim to 31 chars; disambiguate duplicates with ` (2)` etc.).
- **Row grain:** one row per completed `SubjectAttempt` (not per response).
- **Question columns:** union of question IDs for that subject across included attempts, ordered by first-seen `questionOrder` (fallback: response order). Header uses truncated stem text, e.g. `Q1: What is 2+2?` and `Q1 Time (s)` (cap stem ~40 chars so Excel stays readable).
- **Drop:** `questionId`, `needsReview`, and the old long-format fields (`questionType`, `questionText`, `selectedAnswer`, `correctAnswer`, `isCorrect`, `timeSpentMs`, repeated `subject` column since the sheet is the subject).

### Fixed columns (friendly headers)

| Header | Source |
|--------|--------|
| Registration ID | `student.registrationId` |
| Student Name | `student.name` |
| Email | `student.email` |
| Phone | `student.phone` |
| Grade | `grade.label` |
| Assessment | `assessment.name` |
| Started At | `startedAt` ISO |
| Ended At | `submittedAt` ISO or blank |
| Auto Submitted | Yes / No |
| Score | `Math.round(score)` |
| Max Score | `Math.round(maxScore)` |
| Score % | `Math.round(pct)` (recompute from raw then round, or round existing one-decimal) |
| Result | Pass / Fail / blank |

Then dynamic pairs: `Qn: <stem>` → Correct/Incorrect/blank; `Qn Time (s)` → integer seconds.

Empty filter result → empty workbook (no sheets) or a single empty sheet named `Report` with headers only — use **one empty sheet `Report`** so the file still opens cleanly.

## Implementation

### 1. Rewrite export builder — [`api/src/modules/reports/service.ts`](api/src/modules/reports/service.ts)

- Replace `buildExportRows` with something like `buildExportWorkbookData(schoolId, filters)` that:
  1. Loads the same completed attempts + responses + questions (keep existing filters).
  2. Groups by `subjectId`.
  3. For each subject, builds column keys + row objects (internal keys OK; map to display headers when writing).
  4. Exposes a small `roundScore(n: number | null): number | null` helper; update `scorePct` for export to return an integer (`Math.round((score/max)*100)`), and keep list-UI `scorePct` behavior unchanged if the UI still wants one decimal — **split helpers** if needed so list views are not broken (today list uses the same `scorePct`; prefer a dedicated `exportScorePct` / `roundScore` used only by export).
- Result cell: `isCorrect === true` → `"Correct"`; `false` → `"Incorrect"`; `null` → `""`.

### 2. Excel writer — [`api/src/modules/reports/routes.ts`](api/src/modules/reports/routes.ts)

- Drop `csv-stringify` usage on this route (remove import if unused elsewhere in file).
- Ignore or reject `format=csv` (always write xlsx; optional `400` if `format=csv` for clarity).
- For each subject group: `wb.addWorksheet(safeName)`, set columns with **display headers**, add rows, freeze header row, modest column widths (identity ~18, question stems ~24, time ~12).
- Content-Type / filename stay `report.xlsx`.

### 3. Frontend — [`web/src/pages/admin/reports.tsx`](web/src/pages/admin/reports.tsx)

- Remove **Export CSV** button.
- Simplify `download` to always request Excel (drop `format` param or hardcode `xlsx`).
- Toast: `Exported Excel`.

## Out of scope

- Schema/migrations.
- Changing on-screen report tables / review queue.
- Changing how scores are stored in DB (export-only rounding).
