import { AttemptStatus, QuestionType } from '@prisma/client';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { prisma } from '../../lib/prisma.js';
import { passFail, roundScore, exportScorePct } from './service.js';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface ExportFilters {
  assessmentId?: string;
  gradeId?: string;
  subjectId?: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DONE: AttemptStatus[] = ['submitted', 'auto_submitted'];

const CHUNK_BASE = 2000; // target response-rows per DB round-trip
const MIN_CHUNK = 25;
const MAX_CHUNK = 200;

// ---------------------------------------------------------------------------
// Formatters — exported so tests can lock them
// ---------------------------------------------------------------------------

const IST_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export function formatIst(date: Date | null | undefined): string {
  if (!date) return '';
  const parts = Object.fromEntries(
    IST_FORMATTER.formatToParts(date).map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day} ${hour}:${parts.minute}:${parts.second}`;
}

export function formatDuration(ms: number | null): string {
  if (ms == null || ms < 0) return '';
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function formatAnswerValue(value: unknown): string {
  if (value == null) return '';
  if (Array.isArray(value))
    return value
      .map((v) => formatAnswerValue(v))
      .filter(Boolean)
      .join(', ');
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const candidate = obj.text ?? obj.value ?? obj.label ?? obj.answer ?? obj.url;
    if (candidate != null) return formatAnswerValue(candidate);
    return JSON.stringify(value);
  }
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  return String(value);
}

export function sanitizeSheetName(name: string): string {
  const cleaned = name
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Subject';
  return cleaned.slice(0, 31);
}

export function sanitizeFilePart(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .trim();
  return (cleaned || 'All').slice(0, 80);
}

export function uniqueSheetNames(rawNames: string[]): string[] {
  const used = new Map<string, number>();
  return rawNames.map((raw) => {
    const base = sanitizeSheetName(raw);
    const count = (used.get(base) ?? 0) + 1;
    used.set(base, count);
    if (count === 1) return base;
    const suffix = ` (${count})`;
    return `${base.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
  });
}

export function buildExportFileName(assessmentName: string, gradeLabel: string): string {
  return `${sanitizeFilePart(assessmentName)}_${sanitizeFilePart(gradeLabel)}_reports.xlsx`;
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

function durationMs(startedAt: Date, submittedAt: Date | null): number | null {
  if (!submittedAt) return null;
  return submittedAt.getTime() - startedAt.getTime();
}

function questionText(content: unknown): string {
  const text = (content as { text?: string } | null)?.text ?? '';
  return text.replace(/\s+/g, ' ').trim();
}

function firstNonEmpty(values: (string | null | undefined)[]): string {
  for (const v of values) {
    if (v && v.trim()) return v.trim();
  }
  return '';
}

function resultLabel(result: 'pass' | 'fail' | null): string {
  if (result === 'pass') return 'Pass';
  if (result === 'fail') return 'Fail';
  return '';
}

function questionTypeFriendly(type: QuestionType): string {
  const labels: Record<QuestionType, string> = {
    single_mcq: 'Single MCQ',
    multiple_mcq: 'Multiple MCQ',
    true_false: 'True / False',
    numerical: 'Numerical',
    short_text: 'Short Text',
    long_text: 'Long Text',
    image_mcq: 'Image MCQ',
    image_selection: 'Image Selection',
  };
  return labels[type] ?? type;
}

// ---------------------------------------------------------------------------
// Fills — three reused objects keeps the xlsx style table tiny
// ---------------------------------------------------------------------------

const FILL_CORRECT: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF92D050' },
};
const FILL_WRONG: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFF6B6B' },
};
const FILL_PENDING: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFC000' },
};

// ---------------------------------------------------------------------------
// Column definitions
// ---------------------------------------------------------------------------

interface ColDef {
  header: string;
  key: string;
  width: number;
  hidden?: boolean;
}

const SUMMARY_FIXED_COLS: ColDef[] = [
  { header: 'Registration ID', key: 'registrationId', width: 16 },
  { header: 'Student Name', key: 'studentName', width: 20 },
  { header: 'Email', key: 'email', width: 24 },
  { header: 'Phone', key: 'phone', width: 14 },
  { header: 'School', key: 'school', width: 24 },
  { header: 'Grade', key: 'grade', width: 12 },
  { header: 'Subject', key: 'subject', width: 18 },
  { header: 'Assessment', key: 'assessment', width: 22 },
  { header: 'Started At (IST)', key: 'startedAt', width: 22 },
  { header: 'Ended At (IST)', key: 'endedAt', width: 22 },
  { header: 'Total Duration', key: 'duration', width: 14 },
  { header: 'Auto Submitted', key: 'autoSubmitted', width: 14 },
  { header: 'Correct', key: 'correct', width: 10 },
  { header: 'Total', key: 'total', width: 10 },
  { header: 'Unanswered', key: 'unanswered', width: 12 },
  { header: 'Wrong', key: 'wrong', width: 10 },
  { header: 'Pending Review', key: 'pendingReview', width: 14 },
  { header: 'Correct %', key: 'scorePct', width: 10 },
  { header: 'Result', key: 'result', width: 10 },
];

const SUMMARY_TRAILING_COLS: ColDef[] = [
  { header: 'Browser', key: 'browser', width: 14, hidden: true },
  { header: 'Device', key: 'device', width: 16, hidden: true },
  { header: 'IP Address', key: 'ipAddress', width: 16, hidden: true },
];

const KEY_COLS: ColDef[] = [
  { header: 'Key #', key: 'keyNum', width: 8 },
  { header: 'Subject', key: 'subject', width: 18 },
  { header: 'Question Text', key: 'questionText', width: 50 },
  { header: 'Type', key: 'type', width: 16 },
  { header: 'Correct Answer', key: 'correctAnswer', width: 24 },
  { header: 'Served', key: 'served', width: 10 },
  { header: 'Correct', key: 'correct', width: 10 },
  { header: 'Correct %', key: 'correctPct', width: 10 },
  { header: 'Wrong', key: 'wrong', width: 10 },
  { header: 'Pending Review', key: 'pending', width: 14 },
  { header: 'Avg Time (s)', key: 'avgTime', width: 12 },
];

const RESPONSES_COLS: ColDef[] = [
  { header: 'Registration ID', key: 'registrationId', width: 16 },
  { header: 'Student Name', key: 'studentName', width: 20 },
  { header: 'Subject', key: 'subject', width: 18 },
  { header: 'Slot', key: 'slot', width: 8 },
  { header: 'Key #', key: 'keyNum', width: 8 },
  { header: 'Answer', key: 'answer', width: 24 },
  { header: 'Correct', key: 'correct', width: 10 },
  { header: 'Time (s)', key: 'timeSeconds', width: 10 },
];

const FIXED_COL_COUNT = SUMMARY_FIXED_COLS.length; // slot fills start after this

function toWsColumns(cols: ColDef[]) {
  return cols.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
    ...(c.hidden ? { hidden: true } : {}),
  }));
}

function buildSummaryColumns(k: number): ColDef[] {
  const slotCols: ColDef[] = Array.from({ length: k }, (_, i) => ({
    header: `Q${i + 1}`,
    key: `slot_${i + 1}`,
    width: 20,
  }));
  return [...SUMMARY_FIXED_COLS, ...slotCols, ...SUMMARY_TRAILING_COLS];
}

// ---------------------------------------------------------------------------
// Query helpers
// ---------------------------------------------------------------------------

function buildAttemptWhere(schoolId: string, filters: ExportFilters) {
  return {
    schoolId,
    status: { in: DONE },
    ...(filters.assessmentId ? { assessmentId: filters.assessmentId } : {}),
    ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
    ...(filters.gradeId ? { student: { gradeId: filters.gradeId } } : {}),
  };
}

interface OrderRow {
  id: string;
  subjectId: string;
  questionOrder: string[];
  subject: { name: string };
}

/** One cheap query that gives us attempt IDs, question orders, and subject names. */
async function loadOrderRows(schoolId: string, filters: ExportFilters): Promise<OrderRow[]> {
  return prisma.subjectAttempt.findMany({
    where: buildAttemptWhere(schoolId, filters),
    select: {
      id: true,
      subjectId: true,
      questionOrder: true,
      subject: { select: { name: true } },
    },
    orderBy: [{ subject: { name: 'asc' } }, { student: { name: 'asc' } }],
  });
}

interface QuestionMetaRow {
  id: string;
  content: unknown;
  type: QuestionType;
  correctAnswer: unknown;
}

async function loadQuestionMeta(ids: string[]): Promise<QuestionMetaRow[]> {
  if (!ids.length) return [];
  return prisma.question.findMany({
    where: { id: { in: ids } },
    select: { id: true, content: true, type: true, correctAnswer: true },
  }) as Promise<QuestionMetaRow[]>;
}

interface QuestionStatEntry {
  correct: number;
  wrong: number;
  pending: number;
  served: number;
  avgTimeSec: number;
}

async function loadQuestionStats(
  attemptIds: string[],
): Promise<Map<string, QuestionStatEntry>> {
  if (!attemptIds.length) return new Map();

  const where = { attemptId: { in: attemptIds } };

  const [correctnessBuckets, timeAgg] = await Promise.all([
    prisma.attemptResponse.groupBy({
      by: ['questionId', 'isCorrect'],
      _count: { _all: true },
      where,
    }),
    prisma.attemptResponse.groupBy({
      by: ['questionId'],
      _avg: { timeSpentMs: true },
      _count: { _all: true },
      where,
    }),
  ]);

  const statsMap = new Map<string, QuestionStatEntry>();

  for (const bucket of correctnessBuckets) {
    const entry = statsMap.get(bucket.questionId) ?? {
      correct: 0,
      wrong: 0,
      pending: 0,
      served: 0,
      avgTimeSec: 0,
    };
    const count = bucket._count._all;
    if (bucket.isCorrect === true) entry.correct += count;
    else if (bucket.isCorrect === false) entry.wrong += count;
    else entry.pending += count;
    statsMap.set(bucket.questionId, entry);
  }

  for (const row of timeAgg) {
    const entry = statsMap.get(row.questionId) ?? {
      correct: 0,
      wrong: 0,
      pending: 0,
      served: 0,
      avgTimeSec: 0,
    };
    entry.served = row._count._all;
    entry.avgTimeSec = Math.round((row._avg.timeSpentMs ?? 0) / 1000);
    statsMap.set(row.questionId, entry);
  }

  return statsMap;
}

interface SlimAttempt {
  id: string;
  subjectId: string;
  score: number | null;
  maxScore: number | null;
  startedAt: Date;
  submittedAt: Date | null;
  autoSubmitted: boolean;
  unansweredCount: number;
  questionOrder: string[];
  student: {
    registrationId: string;
    name: string;
    email: string | null;
    phone: string | null;
    schoolName: string | null;
    grade: { label: string };
    school: { name: string };
  };
  subject: { name: string };
  assessment: { name: string; passingScore: number };
  responses: {
    questionId: string;
    answer: unknown;
    isCorrect: boolean | null;
    needsReview: boolean;
    timeSpentMs: number;
    browser: string | null;
    device: string | null;
    ipAddress: string | null;
  }[];
}

async function loadAttemptChunk(ids: string[]): Promise<SlimAttempt[]> {
  const raw = await prisma.subjectAttempt.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      subjectId: true,
      score: true,
      maxScore: true,
      startedAt: true,
      submittedAt: true,
      autoSubmitted: true,
      unansweredCount: true,
      questionOrder: true,
      student: {
        select: {
          registrationId: true,
          name: true,
          email: true,
          phone: true,
          schoolName: true,
          grade: { select: { label: true } },
          school: { select: { name: true } },
        },
      },
      subject: { select: { name: true } },
      assessment: { select: { name: true, passingScore: true } },
      responses: {
        select: {
          questionId: true,
          answer: true,
          isCorrect: true,
          needsReview: true,
          timeSpentMs: true,
          browser: true,
          device: true,
          ipAddress: true,
        },
      },
    },
  });

  // Restore original ordering (findMany with IN loses it)
  const orderMap = new Map(ids.map((id, i) => [id, i]));
  return (raw as SlimAttempt[]).sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0));
}

async function resolveExportNames(
  schoolId: string,
  filters: ExportFilters,
): Promise<{ assessmentName: string; gradeLabel: string }> {
  let assessmentName = 'All';
  let gradeLabel = 'All';

  const [assessment, grade] = await Promise.all([
    filters.assessmentId
      ? prisma.assessment.findFirst({
          where: { id: filters.assessmentId, schoolId },
          select: { name: true },
        })
      : Promise.resolve(null),
    filters.gradeId
      ? prisma.grade.findFirst({
          where: { id: filters.gradeId, schoolId },
          select: { label: true },
        })
      : Promise.resolve(null),
  ]);

  if (assessment) assessmentName = assessment.name;
  if (grade) gradeLabel = grade.label;

  return { assessmentName, gradeLabel };
}

// ---------------------------------------------------------------------------
// Key map: stable Key # per question within each subject
// ---------------------------------------------------------------------------

function buildKeyMap(subjectQids: Map<string, string[]>): Map<string, number> {
  const keyByQid = new Map<string, number>();
  for (const qids of subjectQids.values()) {
    qids.forEach((qid, i) => keyByQid.set(qid, i + 1));
  }
  return keyByQid;
}

// ---------------------------------------------------------------------------
// Row builders
// ---------------------------------------------------------------------------

function buildSummaryRow(
  attempt: SlimAttempt,
  k: number,
  keyByQid: Map<string, number>,
): Record<string, unknown> {
  const pf = passFail(attempt.score, attempt.maxScore, attempt.assessment.passingScore);
  const byQ = new Map(attempt.responses.map((r) => [r.questionId, r]));
  const pendingCount = attempt.responses.filter((r) => r.needsReview).length;
  const correctVal = roundScore(attempt.score) ?? 0;
  const totalVal = roundScore(attempt.maxScore) ?? 0;
  const wrongVal = Math.max(0, totalVal - correctVal - attempt.unansweredCount - pendingCount);

  const row: Record<string, unknown> = {
    registrationId: attempt.student.registrationId,
    studentName: attempt.student.name,
    email: attempt.student.email,
    phone: attempt.student.phone,
    school: attempt.student.schoolName || attempt.student.school.name,
    grade: attempt.student.grade.label,
    subject: attempt.subject.name,
    assessment: attempt.assessment.name,
    startedAt: formatIst(attempt.startedAt),
    endedAt: formatIst(attempt.submittedAt),
    duration: formatDuration(durationMs(attempt.startedAt, attempt.submittedAt)),
    autoSubmitted: attempt.autoSubmitted ? 'Yes' : 'No',
    correct: correctVal,
    total: totalVal,
    unanswered: attempt.unansweredCount,
    wrong: wrongVal,
    pendingReview: pendingCount,
    scorePct: exportScorePct(attempt.score, attempt.maxScore),
    result: resultLabel(pf),
  };

  for (let slot = 1; slot <= k; slot++) {
    const qid = attempt.questionOrder[slot - 1];
    if (!qid) {
      row[`slot_${slot}`] = '';
      continue;
    }
    const keyNum = keyByQid.get(qid) ?? '?';
    const resp = byQ.get(qid);
    row[`slot_${slot}`] = resp ? `K${keyNum}: ${formatAnswerValue(resp.answer)}` : `K${keyNum}: -`;
  }

  row.browser = firstNonEmpty(attempt.responses.map((r) => r.browser));
  row.device = firstNonEmpty(attempt.responses.map((r) => r.device));
  row.ipAddress = firstNonEmpty(attempt.responses.map((r) => r.ipAddress));

  return row;
}

function applySummaryFills(
  row: ExcelJS.Row,
  attempt: SlimAttempt,
  k: number,
  keyByQid: Map<string, number>,
): void {
  const byQ = new Map(attempt.responses.map((r) => [r.questionId, r]));
  for (let slot = 1; slot <= k; slot++) {
    const qid = attempt.questionOrder[slot - 1];
    if (!qid) continue;
    const resp = byQ.get(qid);
    if (!resp) continue;
    const cell = row.getCell(FIXED_COL_COUNT + slot);
    if (resp.needsReview) {
      cell.fill = FILL_PENDING;
    } else if (resp.isCorrect === true) {
      cell.fill = FILL_CORRECT;
    } else if (resp.isCorrect === false) {
      cell.fill = FILL_WRONG;
    }
  }
}

function buildResponseRow(
  attempt: SlimAttempt,
  slotIndex: number,
  qid: string,
  keyByQid: Map<string, number>,
): Record<string, unknown> {
  const byQ = new Map(attempt.responses.map((r) => [r.questionId, r]));
  const resp = byQ.get(qid);
  const keyNum = keyByQid.get(qid) ?? '?';

  let correctLabel = '';
  if (!resp) correctLabel = 'Unanswered';
  else if (resp.needsReview) correctLabel = 'Pending';
  else if (resp.isCorrect === true) correctLabel = '\u2713';
  else if (resp.isCorrect === false) correctLabel = '\u2717';

  return {
    registrationId: attempt.student.registrationId,
    studentName: attempt.student.name,
    subject: attempt.subject.name,
    slot: `Q${slotIndex + 1}`,
    keyNum,
    answer: resp ? formatAnswerValue(resp.answer) : '',
    correct: correctLabel,
    timeSeconds: resp ? Math.round(resp.timeSpentMs / 1000) : '',
  };
}

// ---------------------------------------------------------------------------
// Main export function
// ---------------------------------------------------------------------------

export async function streamExportWorkbook(
  schoolId: string,
  filters: ExportFilters,
  res: Response,
  includeDetail: boolean,
): Promise<void> {
  // === METADATA PHASE — all queries run before any response header is set ===

  const orderRows = await loadOrderRows(schoolId, filters);

  // Group attempt IDs and question orders by subject (preserves sort order)
  const idsBySubject = new Map<string, string[]>();
  const ordersBySubject = new Map<string, string[][]>();
  const subjectNames = new Map<string, string>();

  for (const row of orderRows) {
    if (!idsBySubject.has(row.subjectId)) {
      idsBySubject.set(row.subjectId, []);
      ordersBySubject.set(row.subjectId, []);
      subjectNames.set(row.subjectId, row.subject.name);
    }
    idsBySubject.get(row.subjectId)!.push(row.id);
    ordersBySubject.get(row.subjectId)!.push(row.questionOrder);
  }

  // Unique question ids across all subjects
  const allQids = new Set<string>();
  for (const orders of ordersBySubject.values()) {
    for (const order of orders) {
      for (const qid of order) allQids.add(qid);
    }
  }

  // Build canonical question id list per subject (sorted for stable key numbers)
  const qidsBySubject = new Map<string, string[]>();
  for (const [subjectId, orders] of ordersBySubject) {
    const pool = new Set<string>();
    for (const order of orders) {
      for (const qid of order) pool.add(qid);
    }
    qidsBySubject.set(subjectId, [...pool].sort());
  }

  const attemptIds = orderRows.map((r) => r.id);

  const [names, questionMetaArr, statsMap] = await Promise.all([
    resolveExportNames(schoolId, filters),
    loadQuestionMeta([...allQids]),
    loadQuestionStats(attemptIds),
  ]);

  const metaById = new Map(questionMetaArr.map((q) => [q.id, q]));
  const keyByQid = buildKeyMap(qidsBySubject);

  // Subject entries in alphabetical order (insertion order preserved by Map)
  const subjectEntries = [...idsBySubject.keys()].map((sid) => ({
    subjectId: sid,
    subjectName: subjectNames.get(sid)!,
    ids: idsBySubject.get(sid)!,
    k: Math.max(0, ...ordersBySubject.get(sid)!.map((o) => o.length)),
  }));

  // Unique sheet names for Summary sheets
  const summarySheetNames = uniqueSheetNames(subjectEntries.map((s) => s.subjectName));

  // === SET HEADERS (after all metadata loaded — failures before this point
  //     return a proper JSON error with CORS headers) ===

  const fileName = buildExportFileName(names.assessmentName, names.gradeLabel);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader('Content-Disposition', `attachment; filename="${fileName.replace(/"/g, '')}"`);

  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res });

  // Freeze first two columns (Registration ID + Student Name) and header row
  const summaryViews: Array<Partial<ExcelJS.WorksheetView>> = [
    { state: 'frozen', xSplit: 2, ySplit: 1 },
  ];
  const keyViews: Array<Partial<ExcelJS.WorksheetView>> = [{ state: 'frozen', ySplit: 1 }];

  // === PASS 1: Summary sheet per subject ===

  if (!subjectEntries.length) {
    const emptyWs = workbook.addWorksheet('No Data', { views: summaryViews });
    emptyWs.columns = toWsColumns([...SUMMARY_FIXED_COLS, ...SUMMARY_TRAILING_COLS]);
    await emptyWs.commit();
    await workbook.commit();
    return;
  }

  for (let si = 0; si < subjectEntries.length; si++) {
    const { subjectId, ids, k } = subjectEntries[si]!;
    const sheetName = summarySheetNames[si]!;
    const ws = workbook.addWorksheet(sheetName, { views: summaryViews });
    ws.columns = toWsColumns(buildSummaryColumns(k));

    const chunkSize = Math.min(MAX_CHUNK, Math.max(MIN_CHUNK, Math.floor(CHUNK_BASE / (k || 1))));

    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = await loadAttemptChunk(ids.slice(i, i + chunkSize));
      for (const attempt of chunk) {
        const dataRow = buildSummaryRow(attempt, k, keyByQid);
        const wsRow = ws.addRow(dataRow);
        applySummaryFills(wsRow, attempt, k, keyByQid);
        wsRow.commit();
      }
    }

    await ws.commit();
  }

  // === Question Key sheet ===

  const keyWs = workbook.addWorksheet('Question Key', { views: keyViews });
  keyWs.columns = toWsColumns(KEY_COLS);

  for (const { subjectId, subjectName } of subjectEntries) {
    const qids = qidsBySubject.get(subjectId) ?? [];
    for (const qid of qids) {
      const meta = metaById.get(qid);
      const stats = statsMap.get(qid) ?? {
        correct: 0,
        wrong: 0,
        pending: 0,
        served: 0,
        avgTimeSec: 0,
      };
      const keyNum = keyByQid.get(qid) ?? 0;
      const correctPct =
        stats.served > 0 ? Math.round((stats.correct / stats.served) * 100) : null;

      keyWs
        .addRow({
          keyNum,
          subject: subjectName,
          questionText: meta ? questionText(meta.content) : qid,
          type: meta ? questionTypeFriendly(meta.type) : '',
          correctAnswer: meta ? formatAnswerValue(meta.correctAnswer) : '',
          served: stats.served,
          correct: stats.correct,
          correctPct,
          wrong: stats.wrong,
          pending: stats.pending,
          avgTime: stats.avgTimeSec,
        })
        .commit();
    }
  }

  await keyWs.commit();

  // === PASS 2: Responses sheet (opt-in, second chunked pass) ===

  if (includeDetail) {
    const respWs = workbook.addWorksheet('Responses', { views: keyViews });
    respWs.columns = toWsColumns(RESPONSES_COLS);

    for (const { subjectId, ids, k } of subjectEntries) {
      const chunkSize = Math.min(
        MAX_CHUNK,
        Math.max(MIN_CHUNK, Math.floor(CHUNK_BASE / (k || 1))),
      );
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = await loadAttemptChunk(ids.slice(i, i + chunkSize));
        for (const attempt of chunk) {
          for (let slotIndex = 0; slotIndex < attempt.questionOrder.length; slotIndex++) {
            const qid = attempt.questionOrder[slotIndex]!;
            respWs.addRow(buildResponseRow(attempt, slotIndex, qid, keyByQid)).commit();
          }
        }
      }
    }

    await respWs.commit();
  }

  await workbook.commit();
}
