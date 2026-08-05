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

export type ExportColumn = { header: string; key: string; width: number };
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
  { header: 'Grade', key: 'grade', width: 12 },
  { header: 'Assessment', key: 'assessment', width: 22 },
  { header: 'Started At', key: 'startedAt', width: 22 },
  { header: 'Ended At', key: 'endedAt', width: 22 },
  { header: 'Auto Submitted', key: 'autoSubmitted', width: 14 },
  { header: 'Score', key: 'score', width: 10 },
  { header: 'Max Score', key: 'maxScore', width: 12 },
  { header: 'Score %', key: 'scorePct', width: 10 },
  { header: 'Result', key: 'result', width: 10 },
];

const STEM_MAX = 40;

function truncateStem(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= STEM_MAX) return t;
  return `${t.slice(0, STEM_MAX - 1)}…`;
}

function correctnessLabel(isCorrect: boolean | null): string {
  if (isCorrect === true) return 'Correct';
  if (isCorrect === false) return 'Incorrect';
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
    grade: { label: string };
  };
  subject: { id: string; name: string };
  assessment: { name: string; passingScore: number };
  responses: {
    questionId: string;
    isCorrect: boolean | null;
    timeSpentMs: number;
    question: { id: string; content: unknown };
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
          grade: { select: { label: true } },
        },
      },
      subject: { select: { id: true, name: true } },
      assessment: { select: { name: true, passingScore: true } },
      responses: {
        select: {
          questionId: true,
          isCorrect: true,
          timeSpentMs: true,
          question: { select: { id: true, content: true } },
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
  const stemById = new Map<string, string>();
  const seen = new Set<string>();

  for (const a of subjectAttempts) {
    const order =
      a.questionOrder.length > 0 ? a.questionOrder : a.responses.map((r) => r.questionId);
    for (const qid of order) {
      if (seen.has(qid)) continue;
      seen.add(qid);
      questionIds.push(qid);
    }
    for (const r of a.responses) {
      if (!stemById.has(r.questionId)) {
        const text = (r.question.content as { text?: string })?.text ?? '';
        stemById.set(r.questionId, text || r.questionId);
      }
    }
  }

  for (const a of subjectAttempts) {
    for (const r of a.responses) {
      if (seen.has(r.questionId)) continue;
      seen.add(r.questionId);
      questionIds.push(r.questionId);
      if (!stemById.has(r.questionId)) {
        const text = (r.question.content as { text?: string })?.text ?? '';
        stemById.set(r.questionId, text || r.questionId);
      }
    }
  }

  const questionColumns: ExportColumn[] = [];
  questionIds.forEach((qid, i) => {
    const n = i + 1;
    const stem = truncateStem(stemById.get(qid) ?? `Question ${n}`);
    questionColumns.push(
      { header: `Q${n}: ${stem}`, key: `q_${qid}_result`, width: 24 },
      { header: `Q${n} Time (s)`, key: `q_${qid}_time`, width: 12 },
    );
  });

  const columns = [...FIXED_EXPORT_COLUMNS, ...questionColumns];
  const rows = subjectAttempts.map((a) => {
    const pf = passFail(a.score, a.maxScore, a.assessment.passingScore);
    const byQ = new Map(a.responses.map((r) => [r.questionId, r]));
    const row: Record<string, unknown> = {
      registrationId: a.student.registrationId,
      studentName: a.student.name,
      email: a.student.email,
      phone: a.student.phone,
      grade: a.student.grade.label,
      assessment: a.assessment.name,
      startedAt: a.startedAt.toISOString(),
      endedAt: a.submittedAt?.toISOString() ?? '',
      autoSubmitted: a.autoSubmitted ? 'Yes' : 'No',
      score: roundScore(a.score),
      maxScore: roundScore(a.maxScore),
      scorePct: exportScorePct(a.score, a.maxScore),
      result: resultLabel(pf),
    };
    for (const qid of questionIds) {
      const r = byQ.get(qid);
      row[`q_${qid}_result`] = r ? correctnessLabel(r.isCorrect) : '';
      row[`q_${qid}_time`] = r ? Math.round(r.timeSpentMs / 1000) : '';
    }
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

  if (!attempts.length) {
    const emptyName = sanitizeSheetName(`${names.assessmentName}_${names.gradeLabel}_reports`);
    const ws = workbook.addWorksheet(emptyName);
    ws.columns = FIXED_EXPORT_COLUMNS.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width,
    }));
    ws.views = [{ state: 'frozen', ySplit: 1 }];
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
    const ws = workbook.addWorksheet(sheetNames[idx]!);
    ws.columns = columns.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width,
    }));
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    for (const row of rows) {
      ws.addRow(row).commit();
    }
    await ws.commit();
  }

  await workbook.commit();
}
