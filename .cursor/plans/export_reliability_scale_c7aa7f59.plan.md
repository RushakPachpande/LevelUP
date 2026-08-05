---
name: Export Reliability Scale
overview: Harden reports Excel export for 1000+ students with ~40+ questions per subject (variable, not fixed at 5), by streaming XLSX, slim Prisma selects, raised timeouts/CORS, and a non-dismissible blocking loader—keeping the existing sheet shape.
todos:
  - id: slim-stream-export
    content: Slim Prisma select + stream Excel via WorkbookWriter; safe error handling after headers; size for ~40+ Q columns/subject
    status: completed
  - id: timeouts-cors
    content: CORS exposedHeaders; nginx /api/reports/export timeout 600s; Node requestTimeout ~10m; hosting note
    status: completed
  - id: blocking-loader-ui
    content: Non-dismissible generating dialog after confirm; soft-warn if no assessment filter
    status: completed
isProject: false
---

# Reports export reliability at scale (~40+ Q/subject)

## Scale assumption (updated)

Do **not** size for ~5 questions per subject. Production assessments will have a **variable** question count, with planning capacity of **at least ~40 questions per subject per grade** (more or less as needed).

Rough load at full school export:

- ~1000 students × ~4 subjects × ~40 questions ≈ **4k completed attempts** and **~160k responses**
- Each subject sheet: fixed identity/score columns + **~80 question columns** (Correct/Incorrect + Time per Q); more if shuffled banks produce a larger union of question IDs across students

Streaming + slim selects are required; in-memory full `Workbook` + nested `question: true` will not hold at this width/depth.

```mermaid
flowchart LR
  ui[ConfirmDialog then blocking loader] --> api[GET /export]
  api --> slim[Slim Prisma select]
  slim --> stream[WorkbookWriter stream to res]
  stream --> dl[Browser download]
```

## Requirement check (unchanged)

Existing export shape in [`api/src/modules/reports/service.ts`](api/src/modules/reports/service.ts) stays:

- One sheet per subject; one row per completed subject attempt
- Per question: `Correct` / `Incorrect` / blank + time in seconds
- Friendly headers; no `questionId` / `needsReview`
- Half-up score rounding; Excel only
- Filename `{assessment}_{grade}_reports.xlsx`

No shape redesign. Seed still uses 5 Q/subject for local demos — **out of scope** (export path must work for 40+ regardless of seed).

**Default:** unfiltered export remains allowed; soft-warn in UI when Assessment is not selected.

## Backend

### 1. Slim query + stream write — [`service.ts`](api/src/modules/reports/service.ts) / [`routes.ts`](api/src/modules/reports/routes.ts)

- Replace nested `include: { question: true }` with a **narrow `select`**: student identity + grade label, assessment name/passingScore, subject id/name, attempt scores/times/`questionOrder`, responses `{ questionId, isCorrect, timeSpentMs }`, questions only `{ id, content }` (stem text only).
- Resolve `fileName` first (light name resolution) **before** heavy row work.
- Set response headers immediately, then write with **`ExcelJS.stream.xlsx.WorkbookWriter({ stream: res })`**: one worksheet per subject, add rows as built, `commit()` each sheet. Avoid building all sheets as in-memory row maps then `new ExcelJS.Workbook()`.
- Refactor so `buildExportWorkbookData` either streams directly or yields per-subject `{ name, columns, rows }` without holding a full workbook; route must not buffer the entire XLSX in RAM before `write(res)`.
- On errors **before** headers: `next(err)`. After headers started: log and `res.destroy()` (no JSON `next` body).
- Keep `roundScore`, `exportScorePct`, Correct/Incorrect/blank, seconds helpers unchanged.
- Column construction already unions question IDs across attempts — keep that; expect **wide** sheets (~40–80+ Q pairs) without special caps.

### 2. Timeouts and CORS

- [`api/src/app.ts`](api/src/app.ts): `exposedHeaders: ['Content-Disposition']` on `cors(...)`.
- [`deploy/nginx/api.levelup.conf.example`](deploy/nginx/api.levelup.conf.example): **`location` for `/api/reports/export`** with `proxy_read_timeout` / `proxy_send_timeout` **600s**; leave default 120s elsewhere.
- [`api/src/index.ts`](api/src/index.ts): server `requestTimeout` / `headersTimeout` ≈ **10 minutes** so Node does not kill long GETs.
- One-line note in [`docs/PRODUCTION-HOSTING.md`](docs/PRODUCTION-HOSTING.md) about the raised export timeout.

## Frontend — blocking loader

In [`web/src/pages/admin/reports.tsx`](web/src/pages/admin/reports.tsx):

1. Keep confirm (“Export Excel report?”); description soft-warns when no assessment filter.
2. On confirm → **non-dismissible** `AlertDialog`: no Cancel; block Escape / outside click; spinner + “Generating report… This can take several minutes for large classes. Please keep this tab open.”
3. Close only when fetch finishes; then download + toast (or error toast).
4. Keep parsing `Content-Disposition` (works after CORS fix).

Reuse existing AlertDialog / ConfirmDialog primitives; no new dependency.

## Out of scope

- Background job queue / Redis
- Changing on-screen report tables
- Schema/migrations
- Changing seed `QUESTIONS_PER_SUBJECT` (demo can stay small)
- Changing how scores are stored
