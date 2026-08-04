import { prisma } from './prisma.js';
import { AppError } from './errors.js';
import { isPaused } from './attempt-lifecycle.js';

export type AssessmentWindowFields = {
  startsAt: Date | null;
  endsAt: Date | null;
};

export function isAssessmentInWindow(a: AssessmentWindowFields, now = new Date()): boolean {
  if (a.startsAt && a.startsAt > now) return false;
  if (a.endsAt && a.endsAt < now) return false;
  return true;
}

/** Published + in-window assessments for a student's school/grade. */
export async function listActiveAssessmentsForStudent(studentId: string) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) throw new AppError(401, 'Unauthorized');

  const now = new Date();
  const assessments = await prisma.assessment.findMany({
    where: {
      schoolId: student.schoolId,
      gradeId: student.gradeId,
      status: 'published',
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    include: {
      subjects: { include: { subject: true }, orderBy: { sortOrder: 'asc' } },
      grade: true,
    },
  });

  // startsAt asc (nulls last), then createdAt desc
  assessments.sort((a, b) => {
    if (a.startsAt && b.startsAt) {
      const byStart = a.startsAt.getTime() - b.startsAt.getTime();
      if (byStart !== 0) return byStart;
    } else if (a.startsAt && !b.startsAt) return -1;
    else if (!a.startsAt && b.startsAt) return 1;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  return { student, assessments, now };
}

export async function getActiveAssessmentForStudent(studentId: string, assessmentId: string) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) throw new AppError(401, 'Unauthorized');

  const assessment = await prisma.assessment.findFirst({
    where: {
      id: assessmentId,
      schoolId: student.schoolId,
      gradeId: student.gradeId,
      status: 'published',
    },
    include: {
      subjects: { include: { subject: true }, orderBy: { sortOrder: 'asc' } },
      grade: true,
    },
  });
  if (!assessment) throw new AppError(404, 'Assessment not found');

  const now = new Date();
  if (!isAssessmentInWindow(assessment, now)) {
    if (assessment.startsAt && assessment.startsAt > now) {
      throw new AppError(403, 'The assessment has not started yet.', 'ASSESSMENT_NOT_STARTED');
    }
    throw new AppError(403, 'The assessment window has ended.', 'ASSESSMENT_ENDED');
  }

  return { student, assessment, now };
}

export type AssessmentListStatus = 'available' | 'in_progress' | 'paused' | 'completed';

export function rollupAssessmentStatus(
  subjectStates: Array<'locked' | 'available' | 'in_progress' | 'paused' | 'completed' | 'exhausted'>,
): AssessmentListStatus {
  if (subjectStates.length === 0) return 'completed';
  if (subjectStates.every((s) => s === 'completed')) return 'completed';
  if (subjectStates.some((s) => s === 'paused')) return 'paused';
  if (subjectStates.some((s) => s === 'in_progress' || s === 'completed' || s === 'exhausted')) {
    return 'in_progress';
  }
  return 'available';
}

/** Lightweight subject state for list rollup (no restart exhaustion nuance needed for status). */
export function attemptToSimpleState(
  attempt:
    | { status: string; pausedAt: Date | null; remainingMs: number | null }
    | null
    | undefined,
): 'available' | 'in_progress' | 'paused' | 'completed' {
  if (!attempt) return 'available';
  if (attempt.status === 'submitted' || attempt.status === 'auto_submitted') return 'completed';
  if (isPaused(attempt)) return 'paused';
  if (attempt.status === 'in_progress') return 'in_progress';
  return 'available';
}
