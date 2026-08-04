---
name: Question Excel Template
overview: Replace the Sample CSV button with a guided Excel template (type dropdown, Option1–Option6 columns, no difficulty) and upgrade import so every question type maps to the same shapes the admin form / scoring already expect.
todos:
  - id: xlsx-sample
    content: "Rebuild GET /samples/xlsx: Instructions + Questions sheets, type dropdown, Option1-6, no difficulty, example rows"
    status: completed
  - id: typed-import
    content: Rewrite POST /import to map Option1-6 + type-aware correctAnswer/content (incl. multiple_mcq, numerical, image_selection)
    status: completed
  - id: ui-button
    content: Change admin Questions Sample CSV button to Sample Excel pointing at /samples/xlsx
    status: completed
isProject: false
---

# User-friendly question Excel template + typed import

## Current gaps

- Sample is CSV-only in the UI ([`web/src/pages/admin/questions.tsx`](web/src/pages/admin/questions.tsx)); XLSX sample exists but is bare.
- Import in [`api/src/modules/questions/routes.ts`](api/src/modules/questions/routes.ts) always stores `content: { text, options }` and a string `correctAnswer` — wrong for `multiple_mcq` (needs `string[]`), `numerical` (needs `number`), and `image_selection` (needs `content.images` + id array).
- `difficulty` is in the sample/import but unused in scoring ([`api/src/lib/scoring.ts`](api/src/lib/scoring.ts)) and absent from the admin UI.

## Template design (Excel-first)

**UI:** Change “Sample CSV” → **“Sample Excel”** linking to `{API_URL}/api/questions/samples/xlsx`. Keep import `accept` as `.csv,.xlsx,.xls` so old files still upload, but the promoted path is Excel.

**Workbook sheets:**

1. **Instructions** — short per-type fill rules (what to put in Option1–6 vs CorrectAnswer; leave options blank for numerical/text).
2. **Questions** — data entry sheet with Excel **list data-validation** on `type` (all 8 `QuestionType` values).
3. **Types** (hidden or narrow helper) — value + friendly label for the dropdown formula if needed.

**Questions columns (header row frozen):**

| Column | Purpose |
|--------|---------|
| `gradeLevel` | Grade level number (existing lookup) |
| `subjectCode` | Subject code (existing lookup) |
| `type` | Dropdown: `single_mcq`, `multiple_mcq`, `true_false`, `numerical`, `short_text`, `long_text`, `image_mcq`, `image_selection` |
| `text` | Question stem |
| `option1` … `option6` | Separate option cells (no pipe-joined `options` column) |
| `correctAnswer` | Type-specific (see below) |
| `stemImageUrl` | Optional public URL → `content.imageUrl` (useful for `image_mcq`; ignored otherwise) |

**Remove `difficulty`** from the sample. Import ignores it if present and always stores Prisma default `medium`.

**Sample rows:** several example rows (at least one MCQ, one multi-select, one true/false, one numerical, one short text) so the sheet teaches by example.

### Per-type fill rules (encoded in Instructions + import validation)

- **single_mcq / image_mcq:** fill ≥2 of Option1–6; `correctAnswer` = exact text of one option; optional `stemImageUrl`.
- **multiple_mcq:** same options; `correctAnswer` = pipe-separated option texts matching selected options (`A|C`).
- **true_false:** Option1/2 default to `True`/`False` if blank; `correctAnswer` = `True` or `False`.
- **numerical:** leave options blank; `correctAnswer` = number.
- **short_text / long_text:** leave options blank; `correctAnswer` = reference answer string.
- **image_selection:** Option1–6 = **image URLs** (labels auto-assigned `a`…`f`); `correctAnswer` = pipe-separated ids (`a|c`) or 1-based indices (`1|3`). Rows missing URLs fail with a clear row error. (Bulk image upload from Excel is out of scope; URLs match how the form already stores `content.images[].url`.)

```mermaid
flowchart LR
  xlsx[Sample Excel] --> fill[Admin fills rows]
  fill --> import[POST /api/questions/import]
  import --> map[Type-aware mapper]
  map --> db[(Question content + correctAnswer)]
```

## Import rewrite ([`api/src/modules/questions/routes.ts`](api/src/modules/questions/routes.ts))

1. Parse header-flexible rows: prefer `option1`…`option6`; if legacy `options` pipe column exists, still accept it for backward compatibility.
2. Validate `type` against Prisma `QuestionType` enum; reject unknown with `Row N: Invalid type`.
3. Build payload like the admin form:
   - Collect non-empty Option1–6 → `options: string[]`
   - `multiple_mcq`: `correctAnswer` split on `|` → `string[]`
   - `numerical`: `Number(correctAnswer)` (reject NaN)
   - `image_selection`: map options to `{ id, label, url }` with ids `a`…; parse correct ids/indices → `string[]`; store `content: { text, images }` (no `options`)
   - others: string `correctAnswer` (trim); choice types require ≥2 options and that correct values exist in the option list
4. Drop writing `difficulty` from the sheet (omit field → Prisma default).
5. Keep CSV parsing for the same new columns (no difficulty; Option1–6) so import remains consistent; **do not** advertise Sample CSV in the UI.

## Frontend ([`web/src/pages/admin/questions.tsx`](web/src/pages/admin/questions.tsx))

- Button label/href: Sample Excel → `/api/questions/samples/xlsx`.
- No other UI changes required unless import toast should mention “check Instructions sheet” (optional one-line helper under the button).

## Out of scope

- Schema/migration changes (difficulty column stays in DB unused).
- Removing CSV sample endpoint (can leave or slim to match new columns; UI will not link it).
- Embedding binary images in the workbook.