import { AttemptStatus, Prisma } from '@prisma/client';
import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';

export type ReportListType = 'students' | 'grade' | 'assessment' | 'subject' | 'question';

const DONE: AttemptStatus[] = ['submitted', 'auto_submitted'];

export function scorePct(score: number | null | undefined, maxScore: number | null | undefined): number | null {
  if (score == null || !maxScore) return null;
  return Math.round((score / maxScore) * 1000) / 10;
}

export function passFail(
  score: number | null | undefined,
  maxScore: number | null | undefined,
  passingScore: number,
): 'pass' | 'fail' | null {
  const pct = scorePct(score, maxScore);
  if (pct == null) return null;
  return pct >= passingScore ? 'pass' : 'fail';
}

function durationMs(startedAt: Date, submittedAt: Date | null): number | null {
  if (!submittedAt) return null;
  return submittedAt.getTime() - startedAt.getTime();
}

export async function getFilters(schoolId: string, assessmentId?: string) {
  const [grades, assessments] = await Promise.all([
    prisma.grade.findMany({
      where: { schoolId, isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, label: true, level: true },
    }),
    prisma.assessment.findMany({
      where: { schoolId },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, name: true, gradeId: true, status: true },
    }),
  ]);

  let subjects: { id: string; name: string; code: string; sortOrder: number }[] = [];
  if (assessmentId) {
    const links = await prisma.assessmentSubject.findMany({
      where: { assessmentId },
      include: { subject: true },
      orderBy: { sortOrder: 'asc' },
    });
    subjects = links.map((l) => ({
      id: l.subject.id,
      name: l.subject.name,
      code: l.subject.code,
      sortOrder: l.sortOrder,
    }));
  } else {
    subjects = await prisma.subject.findMany({
      where: { schoolId, isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, code: true, sortOrder: true },
    });
  }

  return { grades, assessments, subjects };
}

export async function listReports(
  schoolId: string,
  params: {
    type: ReportListType;
    gradeId?: string;
    assessmentId?: string;
    subjectId?: string;
    q?: string;
    page?: number;
    limit?: number;
  },
) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 20));
  const skip = (page - 1) * limit;
  const q = params.q?.trim();

  switch (params.type) {
    case 'students':
      return listStudents(schoolId, { gradeId: params.gradeId, q, skip, limit, page });
    case 'grade':
      if (!params.gradeId) throw new AppError(400, 'gradeId is required');
      return listByGrade(schoolId, params.gradeId, { q, skip, limit, page });
    case 'assessment':
      if (!params.assessmentId) throw new AppError(400, 'assessmentId is required');
      return listByAssessment(schoolId, params.assessmentId, { q, skip, limit, page });
    case 'subject':
      if (!params.assessmentId || !params.subjectId) {
        throw new AppError(400, 'assessmentId and subjectId are required');
      }
      return listBySubject(schoolId, params.assessmentId, params.subjectId, { q, skip, limit, page });
    case 'question':
      return listByQuestion(schoolId, {
        assessmentId: params.assessmentId,
        gradeId: params.gradeId,
        subjectId: params.subjectId,
        q,
        skip,
        limit,
        page,
      });
    default:
      throw new AppError(400, 'Invalid report type');
  }
}

async function listStudents(
  schoolId: string,
  opts: { gradeId?: string; q?: string; skip: number; limit: number; page: number },
) {
  const where: Prisma.StudentWhereInput = {
    schoolId,
    ...(opts.gradeId ? { gradeId: opts.gradeId } : {}),
    ...(opts.q
      ? {
          OR: [
            { name: { contains: opts.q, mode: 'insensitive' } },
            { registrationId: { contains: opts.q, mode: 'insensitive' } },
            { email: { contains: opts.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, students] = await Promise.all([
    prisma.student.count({ where }),
    prisma.student.findMany({
      where,
      include: { grade: true },
      orderBy: { name: 'asc' },
      skip: opts.skip,
      take: opts.limit,
    }),
  ]);

  const rows = await Promise.all(
    students.map(async (s) => {
      const attempts = await prisma.subjectAttempt.findMany({
        where: { studentId: s.id, status: { in: DONE } },
        select: { id: true, assessmentId: true },
      });
      const subjectsCompleted = attempts.length;
      return {
        id: s.id,
        registrationId: s.registrationId,
        name: s.name,
        email: s.email,
        phone: s.phone,
        grade: s.grade,
        status: s.status,
        isActive: s.isActive,
        subjectsCompleted,
        lastActivityAt: s.lastActivityAt,
      };
    }),
  );

  return { type: 'students' as const, rows, total, page: opts.page, limit: opts.limit };
}

async function listByGrade(
  schoolId: string,
  gradeId: string,
  opts: { q?: string; skip: number; limit: number; page: number },
) {
  const grade = await prisma.grade.findFirst({ where: { id: gradeId, schoolId } });
  if (!grade) throw new AppError(404, 'Grade not found');

  const where: Prisma.StudentWhereInput = {
    schoolId,
    gradeId,
    ...(opts.q
      ? {
          OR: [
            { name: { contains: opts.q, mode: 'insensitive' } },
            { registrationId: { contains: opts.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, students, statusGroups] = await Promise.all([
    prisma.student.count({ where }),
    prisma.student.findMany({
      where,
      include: { grade: true },
      orderBy: { name: 'asc' },
      skip: opts.skip,
      take: opts.limit,
    }),
    prisma.student.groupBy({
      by: ['status'],
      where: { schoolId, gradeId },
      _count: { _all: true },
    }),
  ]);

  const assessment = await prisma.assessment.findFirst({
    where: { schoolId, gradeId, status: 'published' },
    include: { subjects: true },
    orderBy: { createdAt: 'desc' },
  });
  const totalSubjects = assessment?.subjects.length ?? 0;
  const passingScore = assessment?.passingScore ?? 40;

  const rows = await Promise.all(
    students.map(async (s) => {
      const attempts = await prisma.subjectAttempt.findMany({
        where: {
          studentId: s.id,
          ...(assessment ? { assessmentId: assessment.id } : {}),
          status: { in: DONE },
        },
      });
      const scoreSum = attempts.reduce((a, t) => a + (t.score ?? 0), 0);
      const maxSum = attempts.reduce((a, t) => a + (t.maxScore ?? 0), 0);
      const pct = scorePct(scoreSum, maxSum);
      return {
        id: s.id,
        registrationId: s.registrationId,
        name: s.name,
        status: s.status,
        subjectsCompleted: attempts.length,
        totalSubjects,
        overallPct: pct,
        result: passFail(scoreSum, maxSum, passingScore),
      };
    }),
  );

  return {
    type: 'grade' as const,
    grade,
    summary: {
      totalStudents: await prisma.student.count({ where: { schoolId, gradeId } }),
      byStatus: Object.fromEntries(statusGroups.map((g) => [g.status, g._count._all])),
      assessmentId: assessment?.id ?? null,
      assessmentName: assessment?.name ?? null,
    },
    rows,
    total,
    page: opts.page,
    limit: opts.limit,
  };
}

async function listByAssessment(
  schoolId: string,
  assessmentId: string,
  opts: { q?: string; skip: number; limit: number; page: number },
) {
  const assessment = await prisma.assessment.findFirst({
    where: { id: assessmentId, schoolId },
    include: { subjects: true, grade: true },
  });
  if (!assessment) throw new AppError(404, 'Assessment not found');
  const totalSubjects = assessment.subjects.length;
  const passingScore = assessment.passingScore;

  const attempts = await prisma.subjectAttempt.findMany({
    where: { schoolId, assessmentId },
    include: { student: { include: { grade: true } } },
  });

  const byStudent = new Map<
    string,
    {
      student: (typeof attempts)[0]['student'];
      attempts: typeof attempts;
    }
  >();
  for (const a of attempts) {
    const existing = byStudent.get(a.studentId);
    if (existing) existing.attempts.push(a);
    else byStudent.set(a.studentId, { student: a.student, attempts: [a] });
  }

  let rows = [...byStudent.values()].map(({ student, attempts: atts }) => {
    const done = atts.filter((a) => DONE.includes(a.status));
    const scoreSum = done.reduce((s, a) => s + (a.score ?? 0), 0);
    const maxSum = done.reduce((s, a) => s + (a.maxScore ?? 0), 0);
    const inProgress = atts.some((a) => a.status === 'in_progress');
    return {
      id: student.id,
      registrationId: student.registrationId,
      name: student.name,
      grade: student.grade,
      subjectsCompleted: done.length,
      totalSubjects,
      overallPct: scorePct(scoreSum, maxSum),
      result: passFail(scoreSum, maxSum, passingScore),
      status: student.status,
      inProgress,
    };
  });

  if (opts.q) {
    const needle = opts.q.toLowerCase();
    rows = rows.filter(
      (r) =>
        r.name.toLowerCase().includes(needle) ||
        r.registrationId.toLowerCase().includes(needle),
    );
  }

  rows.sort((a, b) => (b.overallPct ?? -1) - (a.overallPct ?? -1));
  const total = rows.length;
  const pageRows = rows.slice(opts.skip, opts.skip + opts.limit);

  return {
    type: 'assessment' as const,
    assessment: {
      id: assessment.id,
      name: assessment.name,
      grade: assessment.grade,
      passingScore: assessment.passingScore,
      totalSubjects,
    },
    rows: pageRows,
    total,
    page: opts.page,
    limit: opts.limit,
  };
}

async function listBySubject(
  schoolId: string,
  assessmentId: string,
  subjectId: string,
  opts: { q?: string; skip: number; limit: number; page: number },
) {
  const assessment = await prisma.assessment.findFirst({
    where: { id: assessmentId, schoolId },
  });
  if (!assessment) throw new AppError(404, 'Assessment not found');

  const subject = await prisma.subject.findFirst({ where: { id: subjectId, schoolId } });
  if (!subject) throw new AppError(404, 'Subject not found');

  const where: Prisma.SubjectAttemptWhereInput = {
    schoolId,
    assessmentId,
    subjectId,
    ...(opts.q
      ? {
          student: {
            OR: [
              { name: { contains: opts.q, mode: 'insensitive' } },
              { registrationId: { contains: opts.q, mode: 'insensitive' } },
            ],
          },
        }
      : {}),
  };

  const [total, attempts] = await Promise.all([
    prisma.subjectAttempt.count({ where }),
    prisma.subjectAttempt.findMany({
      where,
      include: { student: { include: { grade: true } } },
      orderBy: [{ score: 'desc' }, { submittedAt: 'desc' }],
      skip: opts.skip,
      take: opts.limit,
    }),
  ]);

  const rows = attempts.map((a) => {
    const pct = scorePct(a.score, a.maxScore);
    const dur = durationMs(a.startedAt, a.submittedAt);
    return {
      attemptId: a.id,
      studentId: a.student.id,
      registrationId: a.student.registrationId,
      name: a.student.name,
      grade: a.student.grade,
      status: a.status,
      score: a.score,
      maxScore: a.maxScore,
      pct,
      result: DONE.includes(a.status) ? passFail(a.score, a.maxScore, assessment.passingScore) : null,
      autoSubmitted: a.autoSubmitted,
      unansweredCount: a.unansweredCount,
      startedAt: a.startedAt,
      submittedAt: a.submittedAt,
      durationMs: dur,
      durationMinutes: dur != null ? Math.round((dur / 60000) * 10) / 10 : null,
    };
  });

  return {
    type: 'subject' as const,
    assessment: { id: assessment.id, name: assessment.name, passingScore: assessment.passingScore },
    subject: { id: subject.id, name: subject.name, code: subject.code },
    rows,
    total,
    page: opts.page,
    limit: opts.limit,
  };
}

async function listByQuestion(
  schoolId: string,
  opts: {
    assessmentId?: string;
    gradeId?: string;
    subjectId?: string;
    q?: string;
    skip: number;
    limit: number;
    page: number;
  },
) {
  const questionWhere: Prisma.QuestionWhereInput = {
    schoolId,
    ...(opts.gradeId ? { gradeId: opts.gradeId } : {}),
    ...(opts.subjectId ? { subjectId: opts.subjectId } : {}),
  };

  if (opts.assessmentId) {
    const assessment = await prisma.assessment.findFirst({
      where: { id: opts.assessmentId, schoolId },
    });
    if (!assessment) throw new AppError(404, 'Assessment not found');
    questionWhere.gradeId = assessment.gradeId;
  }

  const questions = await prisma.question.findMany({
    where: questionWhere,
    include: { grade: true, subject: true },
    orderBy: { updatedAt: 'desc' },
  });

  let filtered = questions;
  if (opts.q) {
    const needle = opts.q.toLowerCase();
    filtered = questions.filter((q) => {
      const text = ((q.content as { text?: string })?.text ?? '').toLowerCase();
      return text.includes(needle);
    });
  }

  const attemptFilter: Prisma.SubjectAttemptWhereInput = {
    schoolId,
    status: { in: DONE },
    ...(opts.assessmentId ? { assessmentId: opts.assessmentId } : {}),
    ...(opts.subjectId ? { subjectId: opts.subjectId } : {}),
  };

  const stats = await Promise.all(
    filtered.map(async (q) => {
      const responses = await prisma.attemptResponse.findMany({
        where: {
          questionId: q.id,
          attempt: attemptFilter,
        },
        select: { isCorrect: true, timeSpentMs: true, needsReview: true },
      });
      const attempts = responses.length;
      const correctCount = responses.filter((r) => r.isCorrect === true).length;
      const needsReviewCount = responses.filter((r) => r.needsReview).length;
      const avgTimeMs = attempts
        ? Math.round(responses.reduce((s, r) => s + r.timeSpentMs, 0) / attempts)
        : null;
      const content = q.content as { text?: string };
      return {
        id: q.id,
        text: content.text ?? '',
        type: q.type,
        grade: q.grade,
        subject: q.subject,
        attempts,
        correctCount,
        accuracyPct: attempts ? Math.round((correctCount / attempts) * 1000) / 10 : null,
        avgTimeMs,
        needsReviewCount,
      };
    }),
  );

  stats.sort((a, b) => (b.attempts || 0) - (a.attempts || 0));
  const total = stats.length;
  const rows = stats.slice(opts.skip, opts.skip + opts.limit);

  return { type: 'question' as const, rows, total, page: opts.page, limit: opts.limit };
}

export async function getStudentReport(schoolId: string, studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, schoolId },
    include: { grade: true },
  });
  if (!student) throw new AppError(404, 'Student not found');

  const attempts = await prisma.subjectAttempt.findMany({
    where: { studentId: student.id },
    include: {
      subject: true,
      assessment: true,
      responses: { include: { question: true }, orderBy: { answeredAt: 'asc' } },
    },
    orderBy: { startedAt: 'asc' },
  });

  const enriched = attempts.map((a) => {
    const pct = scorePct(a.score, a.maxScore);
    const dur = durationMs(a.startedAt, a.submittedAt);
    return {
      ...a,
      pct,
      result: DONE.includes(a.status) ? passFail(a.score, a.maxScore, a.assessment.passingScore) : null,
      durationMs: dur,
      durationMinutes: dur != null ? Math.round((dur / 60000) * 10) / 10 : null,
      responses: a.responses.map((r) => ({
        ...r,
        questionText: (r.question.content as { text?: string })?.text ?? '',
      })),
    };
  });

  const byAssessment = new Map<string, typeof enriched>();
  for (const a of enriched) {
    const list = byAssessment.get(a.assessmentId) ?? [];
    list.push(a);
    byAssessment.set(a.assessmentId, list);
  }

  const assessmentSummaries = [...byAssessment.entries()].map(([assessmentId, atts]) => {
    const assessment = atts[0].assessment;
    const done = atts.filter((a) => DONE.includes(a.status));
    const scoreSum = done.reduce((s, a) => s + (a.score ?? 0), 0);
    const maxSum = done.reduce((s, a) => s + (a.maxScore ?? 0), 0);
    return {
      assessmentId,
      name: assessment.name,
      passingScore: assessment.passingScore,
      subjectsCompleted: done.length,
      overallPct: scorePct(scoreSum, maxSum),
      result: passFail(scoreSum, maxSum, assessment.passingScore),
    };
  });

  return { student, attempts: enriched, assessmentSummaries };
}

export async function listAssessmentAttempts(
  schoolId: string,
  opts: { assessmentId: string; subjectId?: string; q?: string },
) {
  const assessment = await prisma.assessment.findFirst({
    where: { id: opts.assessmentId, schoolId },
    include: {
      subjects: {
        include: { subject: { select: { id: true, name: true } } },
        orderBy: { sortOrder: 'asc' },
      },
    },
  });
  if (!assessment) throw new AppError(404, 'Assessment not found');

  const q = opts.q?.trim();
  const attempts = await prisma.subjectAttempt.findMany({
    where: {
      schoolId,
      assessmentId: opts.assessmentId,
      ...(opts.subjectId ? { subjectId: opts.subjectId } : {}),
      ...(q
        ? {
            student: {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { registrationId: { contains: q, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    },
    include: {
      student: { select: { id: true, name: true, registrationId: true } },
      subject: { select: { id: true, name: true } },
    },
  });

  const subjectOrder = new Map(assessment.subjects.map((s, i) => [s.subjectId, i]));
  attempts.sort((a, b) => {
    const ao = subjectOrder.get(a.subjectId) ?? 999;
    const bo = subjectOrder.get(b.subjectId) ?? 999;
    if (ao !== bo) return ao - bo;
    return a.student.name.localeCompare(b.student.name);
  });

  return {
    assessment: {
      id: assessment.id,
      name: assessment.name,
      status: assessment.status,
      subjects: assessment.subjects.map((s) => ({
        id: s.subject.id,
        name: s.subject.name,
        sortOrder: s.sortOrder,
      })),
    },
    attempts: attempts.map((a) => ({
      id: a.id,
      status: a.status,
      autoSubmitted: a.autoSubmitted,
      score: a.score,
      maxScore: a.maxScore,
      startedAt: a.startedAt,
      submittedAt: a.submittedAt,
      student: a.student,
      subject: a.subject,
    })),
  };
}

export function roundScore(n: number | null | undefined): number | null {
  if (n == null) return null;
  return Math.round(n);
}

export function exportScorePct(
  score: number | null | undefined,
  maxScore: number | null | undefined,
): number | null {
  if (score == null || !maxScore) return null;
  return Math.round((score / maxScore) * 100);
}

export type ExportColumn = { header: string; key: string; width: number; hidden?: boolean };
export type ExportFilters = {
  assessmentId?: string;
  gradeId?: string;
  subjectId?: string;
};

const FIXED_EXPORT_COLUMNS: ExportColumn[] = [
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
  { header: 'Correct', key: 'score', width: 10 },
  { header: 'Total', key: 'maxScore', width: 12 },
  { header: 'Correct %', key: 'scorePct', width: 10 },
  { header: 'Result', key: 'result', width: 10 },
];

/** Trailing meta columns — last in the sheet and hidden by default. */
const TRAILING_EXPORT_COLUMNS: ExportColumn[] = [
  { header: 'Browser', key: 'browser', width: 14, hidden: true },
  { header: 'Device', key: 'device', width: 16, hidden: true },
  { header: 'IP Address', key: 'ipAddress', width: 16, hidden: true },
];

function toWorksheetColumns(columns: ExportColumn[]) {
  return columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
    ...(c.hidden ? { hidden: true } : {}),
  }));
}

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

/** `YYYY-MM-DD HH:MM:SS` in IST so Excel columns stay sortable. */
function formatIst(date: Date | null | undefined): string {
  if (!date) return '';
  const parts = Object.fromEntries(
    IST_FORMATTER.formatToParts(date).map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day} ${hour}:${parts.minute}:${parts.second}`;
}

function formatDuration(ms: number | null): string {
  if (ms == null || ms < 0) return '';
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** Flatten stored answer / correctAnswer JSON into a single readable cell value. */
function formatAnswerValue(value: unknown): string {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map((v) => formatAnswerValue(v)).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const candidate = obj.text ?? obj.value ?? obj.label ?? obj.answer ?? obj.url;
    if (candidate != null) return formatAnswerValue(candidate);
    return JSON.stringify(value);
  }
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  return String(value);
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

/** Excel sheet names: max 31 chars; no \ / * ? : [ ] */
function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/*?:\[\]]/g, ' ').replace(/\s+/g, ' ').trim() || 'Subject';
  return cleaned.slice(0, 31);
}

/** Safe segment for download filenames */
function sanitizeFilePart(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .trim();
  return (cleaned || 'All').slice(0, 80);
}

function uniqueSheetNames(rawNames: string[]): string[] {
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

function buildExportFileName(assessmentName: string, gradeLabel: string): string {
  return `${sanitizeFilePart(assessmentName)}_${sanitizeFilePart(gradeLabel)}_reports.xlsx`;
}

/** Light name resolution from filters only (before heavy attempt load). */
async function resolveExportNamePartsFromFilters(
  schoolId: string,
  filters: { assessmentId?: string; gradeId?: string },
): Promise<{ assessmentName: string; gradeLabel: string }> {
  let assessmentName = 'All';
  let gradeLabel = 'All';

  if (filters.assessmentId) {
    const assessment = await prisma.assessment.findFirst({
      where: { id: filters.assessmentId, schoolId },
      select: { name: true },
    });
    if (assessment) assessmentName = assessment.name;
  }

  if (filters.gradeId) {
    const grade = await prisma.grade.findFirst({
      where: { id: filters.gradeId, schoolId },
      select: { label: true },
    });
    if (grade) gradeLabel = grade.label;
  }

  return { assessmentName, gradeLabel };
}

function refineExportNamesFromAttempts(
  assessmentName: string,
  gradeLabel: string,
  attempts: { assessment: { name: string }; student: { grade: { label: string } } }[],
): { assessmentName: string; gradeLabel: string } {
  let nextAssessment = assessmentName;
  let nextGrade = gradeLabel;
  if (assessmentName === 'All' && attempts.length) {
    const names = [...new Set(attempts.map((a) => a.assessment.name))];
    if (names.length === 1) nextAssessment = names[0]!;
  }
  if (gradeLabel === 'All' && attempts.length) {
    const labels = [...new Set(attempts.map((a) => a.student.grade.label))];
    if (labels.length === 1) nextGrade = labels[0]!;
  }
  return { assessmentName: nextAssessment, gradeLabel: nextGrade };
}

type ExportAttemptRow = {
  subjectId: string;
  score: number | null;
  maxScore: number | null;
  startedAt: Date;
  submittedAt: Date | null;
  autoSubmitted: boolean;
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
  subject: { id: string; name: string };
  assessment: { name: string; passingScore: number };
  responses: {
    questionId: string;
    answer: unknown;
    isCorrect: boolean | null;
    timeSpentMs: number;
    browser: string | null;
    device: string | null;
    ipAddress: string | null;
    question: { id: string; content: unknown; correctAnswer: unknown };
  }[];
};

async function loadExportAttempts(
  schoolId: string,
  filters: ExportFilters,
): Promise<ExportAttemptRow[]> {
  return prisma.subjectAttempt.findMany({
    where: {
      schoolId,
      status: { in: DONE },
      ...(filters.assessmentId ? { assessmentId: filters.assessmentId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.gradeId ? { student: { gradeId: filters.gradeId } } : {}),
    },
    select: {
      subjectId: true,
      score: true,
      maxScore: true,
      startedAt: true,
      submittedAt: true,
      autoSubmitted: true,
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
      subject: { select: { id: true, name: true } },
      assessment: { select: { name: true, passingScore: true } },
      responses: {
        select: {
          questionId: true,
          answer: true,
          isCorrect: true,
          timeSpentMs: true,
          browser: true,
          device: true,
          ipAddress: true,
          question: { select: { id: true, content: true, correctAnswer: true } },
        },
      },
    },
    orderBy: [{ subject: { name: 'asc' } }, { student: { name: 'asc' } }],
  });
}

function buildSubjectSheetSpec(subjectAttempts: ExportAttemptRow[]): {
  columns: ExportColumn[];
  rows: Record<string, unknown>[];
  questionIds: string[];
} {
  const questionIds: string[] = [];
  const textById = new Map<string, string>();
  const correctById = new Map<string, string>();
  const seen = new Set<string>();

  const rememberQuestion = (r: ExportAttemptRow['responses'][number]) => {
    if (!textById.has(r.questionId)) {
      textById.set(r.questionId, questionText(r.question.content) || r.questionId);
    }
    if (!correctById.has(r.questionId)) {
      correctById.set(r.questionId, formatAnswerValue(r.question.correctAnswer));
    }
  };

  for (const a of subjectAttempts) {
    const order =
      a.questionOrder.length > 0 ? a.questionOrder : a.responses.map((r) => r.questionId);
    for (const qid of order) {
      if (seen.has(qid)) continue;
      seen.add(qid);
      questionIds.push(qid);
    }
    for (const r of a.responses) rememberQuestion(r);
  }

  for (const a of subjectAttempts) {
    for (const r of a.responses) {
      if (!seen.has(r.questionId)) {
        seen.add(r.questionId);
        questionIds.push(r.questionId);
      }
      rememberQuestion(r);
    }
  }

  const questionColumns: ExportColumn[] = [];
  questionIds.forEach((qid, i) => {
    const n = i + 1;
    questionColumns.push(
      { header: `Q${n} Question Text`, key: `q_${qid}_text`, width: 40 },
      { header: `Q${n} Student Answer`, key: `q_${qid}_answer`, width: 24 },
      { header: `Q${n} Correct Answer`, key: `q_${qid}_correct`, width: 24 },
      { header: `Q${n} Time Taken (s)`, key: `q_${qid}_time`, width: 14 },
    );
  });

  const columns = [...FIXED_EXPORT_COLUMNS, ...questionColumns, ...TRAILING_EXPORT_COLUMNS];
  const rows = subjectAttempts.map((a) => {
    const pf = passFail(a.score, a.maxScore, a.assessment.passingScore);
    const byQ = new Map(a.responses.map((r) => [r.questionId, r]));
    const row: Record<string, unknown> = {
      registrationId: a.student.registrationId,
      studentName: a.student.name,
      email: a.student.email,
      phone: a.student.phone,
      school: a.student.schoolName || a.student.school.name,
      grade: a.student.grade.label,
      subject: a.subject.name,
      assessment: a.assessment.name,
      startedAt: formatIst(a.startedAt),
      endedAt: formatIst(a.submittedAt),
      duration: formatDuration(durationMs(a.startedAt, a.submittedAt)),
      autoSubmitted: a.autoSubmitted ? 'Yes' : 'No',
      score: roundScore(a.score),
      maxScore: roundScore(a.maxScore),
      scorePct: exportScorePct(a.score, a.maxScore),
      result: resultLabel(pf),
    };
    for (const qid of questionIds) {
      const r = byQ.get(qid);
      row[`q_${qid}_text`] = textById.get(qid) ?? '';
      row[`q_${qid}_answer`] = r ? formatAnswerValue(r.answer) : '';
      row[`q_${qid}_correct`] = correctById.get(qid) ?? '';
      row[`q_${qid}_time`] = r ? Math.round(r.timeSpentMs / 1000) : '';
    }
    row.browser = firstNonEmpty(a.responses.map((r) => r.browser));
    row.device = firstNonEmpty(a.responses.map((r) => r.device));
    row.ipAddress = firstNonEmpty(a.responses.map((r) => r.ipAddress));
    return row;
  });

  return { columns, rows, questionIds };
}

/**
 * Stream Excel export to the response. Sets Content-Disposition / Content-Type
 * after loading slim attempt data, then writes via WorkbookWriter (no full in-memory workbook).
 */
export async function streamExportWorkbook(
  schoolId: string,
  filters: ExportFilters,
  res: Response,
): Promise<void> {
  let names = await resolveExportNamePartsFromFilters(schoolId, filters);
  const attempts = await loadExportAttempts(schoolId, filters);
  names = refineExportNamesFromAttempts(names.assessmentName, names.gradeLabel, attempts);

  const fileName = buildExportFileName(names.assessmentName, names.gradeLabel);
  const safeFileName = fileName.replace(/"/g, '');

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);

  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res });

  const frozenHeaderViews: Array<Partial<ExcelJS.WorksheetView>> = [{ state: 'frozen', ySplit: 1 }];

  if (!attempts.length) {
    const emptyName = sanitizeSheetName(`${names.assessmentName}_${names.gradeLabel}_reports`);
    const ws = workbook.addWorksheet(emptyName, { views: frozenHeaderViews });
    ws.columns = toWorksheetColumns([...FIXED_EXPORT_COLUMNS, ...TRAILING_EXPORT_COLUMNS]);
    await ws.commit();
    await workbook.commit();
    return;
  }

  const bySubject = new Map<string, { name: string; attempts: ExportAttemptRow[] }>();
  for (const a of attempts) {
    const entry = bySubject.get(a.subjectId);
    if (entry) entry.attempts.push(a);
    else bySubject.set(a.subjectId, { name: a.subject.name, attempts: [a] });
  }

  const subjectEntries = [...bySubject.values()];
  const sheetNames = uniqueSheetNames(subjectEntries.map((s) => s.name));

  for (let idx = 0; idx < subjectEntries.length; idx++) {
    const subject = subjectEntries[idx]!;
    const { columns, rows } = buildSubjectSheetSpec(subject.attempts);
    const ws = workbook.addWorksheet(sheetNames[idx]!, { views: frozenHeaderViews });
    ws.columns = toWorksheetColumns(columns);
    for (const row of rows) {
      ws.addRow(row).commit();
    }
    await ws.commit();
  }

  await workbook.commit();
}
