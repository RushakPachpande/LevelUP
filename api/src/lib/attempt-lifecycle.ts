import { prisma } from './prisma.js';
import { createNotification, notifySchoolAdmins } from './notifications.js';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function isTimeExpired(attempt: { deadlineAt: Date }) {
  return attempt.deadlineAt.getTime() <= Date.now();
}

/** Delete an incomplete attempt and its answers. No restart quota. */
export async function discardIncompleteAttempt(attemptId: string, studentId?: string) {
  const attempt = await prisma.subjectAttempt.findFirst({
    where: {
      id: attemptId,
      ...(studentId ? { studentId } : {}),
    },
  });
  if (!attempt) return { discarded: false as const };
  if (attempt.status !== 'in_progress' && attempt.status !== 'paused') {
    return { discarded: false as const };
  }

  await prisma.subjectAttempt.delete({ where: { id: attempt.id } });
  return { discarded: true as const };
}

/** Discard all unfinished attempts for a student (e.g. forced session takeover). */
export async function discardAllIncompleteAttemptsForStudent(studentId: string) {
  const incomplete = await prisma.subjectAttempt.findMany({
    where: {
      studentId,
      status: { in: ['in_progress', 'paused'] },
    },
    select: { id: true },
  });
  let discarded = 0;
  for (const row of incomplete) {
    const result = await discardIncompleteAttempt(row.id, studentId);
    if (result.discarded) discarded += 1;
  }
  return { discarded };
}

export async function studentHasIncompleteAttempt(studentId: string) {
  const count = await prisma.subjectAttempt.count({
    where: {
      studentId,
      status: { in: ['in_progress', 'paused'] },
    },
  });
  return count > 0;
}

export async function finalizeAttempt(attemptId: string, autoSubmitted: boolean) {
  const attempt = await prisma.subjectAttempt.findUnique({
    where: { id: attemptId },
    include: { responses: true, assessment: true, student: true, subject: true },
  });
  if (!attempt || (attempt.status !== 'in_progress' && attempt.status !== 'paused')) return;

  const answered = attempt.responses.length;
  const unanswered = attempt.questionOrder.length - answered;
  // Binary grading: each response is correct (1) or not (0). No fractional scores.
  const score = attempt.responses.reduce((sum, r) => sum + (r.isCorrect ? 1 : 0), 0);

  await prisma.subjectAttempt.update({
    where: { id: attemptId },
    data: {
      status: autoSubmitted ? 'auto_submitted' : 'submitted',
      submittedAt: new Date(),
      autoSubmitted,
      unansweredCount: Math.max(0, unanswered),
      score,
      maxScore: attempt.questionOrder.length,
    },
  });

  await createNotification({
    schoolId: attempt.schoolId,
    targetType: 'student',
    targetId: attempt.studentId,
    type: 'assessment_submitted',
    title: autoSubmitted ? 'Subject auto-submitted' : 'Subject submitted',
    body: `${attempt.subject.name} has been submitted.`,
  });

  await notifySchoolAdmins({
    schoolId: attempt.schoolId,
    type: 'assessment_submitted',
    title: `${attempt.student.name} submitted ${attempt.subject.name}`,
    body: autoSubmitted ? 'Auto-submitted when time expired.' : 'Subject attempt submitted.',
    payload: { attemptId: attempt.id, studentId: attempt.studentId },
  });

  const allSubjects = await prisma.assessmentSubject.findMany({
    where: { assessmentId: attempt.assessmentId },
  });
  const allAttempts = await prisma.subjectAttempt.findMany({
    where: { studentId: attempt.studentId, assessmentId: attempt.assessmentId },
  });
  const done = allSubjects.every((s) =>
    allAttempts.some(
      (a) => a.subjectId === s.subjectId && (a.status === 'submitted' || a.status === 'auto_submitted'),
    ),
  );
  if (done) {
    await prisma.student.update({
      where: { id: attempt.studentId },
      data: { status: 'completed', lastActivityAt: new Date() },
    });
    await createNotification({
      schoolId: attempt.schoolId,
      targetType: 'student',
      targetId: attempt.studentId,
      type: 'assessment_completed',
      title: 'Assessment completed',
      body: 'You have completed all subjects. Thank you!',
    });
    await notifySchoolAdmins({
      schoolId: attempt.schoolId,
      type: 'assessment_completed',
      title: `${attempt.student.name} completed the assessment`,
      body: attempt.assessment.name,
      payload: { studentId: attempt.studentId, assessmentId: attempt.assessmentId },
    });
  }
}

/**
 * Admin re-attempt: delete a subject attempt (any status) and cascade answers.
 * Resets student status so they are not left as completed.
 */
export async function deleteSubjectAttemptForReattempt(schoolId: string, attemptId: string) {
  const attempt = await prisma.subjectAttempt.findFirst({
    where: { id: attemptId, schoolId },
    include: {
      student: { select: { id: true, name: true } },
      subject: { select: { id: true, name: true } },
      assessment: { select: { id: true, name: true } },
    },
  });
  if (!attempt) return null;

  const result = await prisma.$transaction(async (tx) => {
    await tx.subjectAttempt.delete({ where: { id: attempt.id } });
    const remaining = await tx.subjectAttempt.count({ where: { studentId: attempt.studentId } });
    const studentStatus = remaining === 0 ? ('not_started' as const) : ('in_progress' as const);
    await tx.student.update({
      where: { id: attempt.studentId },
      data: { status: studentStatus, lastActivityAt: new Date() },
    });
    return { studentStatus };
  });

  return {
    deletedAttemptId: attempt.id,
    studentId: attempt.studentId,
    studentStatus: result.studentStatus,
    studentName: attempt.student.name,
    subjectName: attempt.subject.name,
    assessmentName: attempt.assessment.name,
  };
}

export { shuffle };
