# Background Jobs

## Attempt sweeper

**Source:** [`api/src/lib/attempt-sweeper.ts`](../../api/src/lib/attempt-sweeper.ts)  
**Started from:** [`api/src/index.ts`](../../api/src/index.ts) via `startAttemptSweeper()` after listen  
**Finalize helper:** [`api/src/lib/attempt-lifecycle.ts`](../../api/src/lib/attempt-lifecycle.ts) `finalizeAttempt(id, true)`

### Schedule

| Setting | Value |
|---------|-------|
| Interval | `SWEEP_INTERVAL_MS = 15_000` (15 seconds) |
| Overlap guard | Module flag `running`; skips tick if previous still running |
| Timer | `setInterval`; `unref()` when available so tests can exit |

### Each tick (`sweepOnce`)

1. Query up to **100** `SubjectAttempt` rows where:
   - `status: 'in_progress'`
   - `deadlineAt <= now`
2. For each id: `await finalizeAttempt(row.id, true)` (auto-submit)
3. Debug log if any: `[attempt-sweeper] expired=N`
4. Errors logged: `[attempt-sweeper] tick failed`

### What finalize does on auto-submit

From `finalizeAttempt(attemptId, autoSubmitted=true)`:

- Only proceeds if status is `in_progress` or `paused`
- Computes score from responses (`manualScore` → `aiScore` → `isCorrect ? 1 : 0`)
- Sets `status: 'auto_submitted'`, `submittedAt`, `autoSubmitted: true`, `unansweredCount`, `score`, `maxScore`
- Notifications to student + school admins (`assessment_submitted`)
- If all assessment subjects submitted/auto_submitted → student `status: 'completed'` + completion notifications

### What the sweeper does **not** do

- Does not process `paused` attempts in the query (only `in_progress`)
- Does not discard incomplete attempts
- Does not clean expired auth sessions or trusted devices
- Does not prune report data

**Note:** Expired attempts are also finalized inline when students hit discard/current/answer/submit paths via `isTimeExpired` + `finalizeAttempt`.

### Control API

| Function | Behavior |
|----------|----------|
| `startAttemptSweeper()` | No-op if already started; runs immediate `sweepOnce` then interval |
| `stopAttemptSweeper()` | Clears interval |

## Report export (request-scoped, not a job queue)

[`api/src/modules/reports/service.ts`](../../api/src/modules/reports/service.ts) `streamExportWorkbook` streams Excel via `ExcelJS.stream.xlsx.WorkbookWriter` on the HTTP response. Long-running but **synchronous to the request**; relies on server timeouts in `index.ts` (10 minutes).

**Not implemented in current project:** background export jobs, job status polling, email-when-ready.

## Other background systems

**Not implemented in current project:**

- Email / SMS / push delivery workers
- Redis / Bull / Agenda / cron packages
- Scheduled assessment open/close jobs (window checked at request time)
- File cleanup / orphan upload GC
- Session expiry sweeper

## Related

- [SERVICES.md](./SERVICES.md) attempt lifecycle
- [ENDPOINT_DOCUMENTATION.md](./ENDPOINT_DOCUMENTATION.md) attempts + reports export
