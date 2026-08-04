import { prisma } from './prisma.js';
import { createNotification, notifySchoolAdmins } from './notifications.js';
import { getTimerFunction, isRestartsExhausted } from './timer-mode.js';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function isPaused(attempt: {
  status?: string;
  pausedAt: Date | null;
  remainingMs: number | null;
}) {
  if (attempt.status === 'paused') return true;
  return attempt.pausedAt != null && attempt.remainingMs != null;
}

export function isTimeExpired(attempt: {
  status?: string;
  pausedAt: Date | null;
  remainingMs: number | null;
  deadlineAt: Date;
}) {
  if (getTimerFunction() === 'none') {
    return attempt.deadlineAt.getTime() <= Date.now();
  }
  if (isPaused(attempt)) return (attempt.remainingMs ?? 0) <= 0;
  return attempt.deadlineAt.getTime() <= Date.now();
}

export async function pauseAttemptRecord(attemptId: string) {
  const attempt = await prisma.subjectAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt) return null;
  if (attempt.status !== 'in_progress' && attempt.status !== 'paused') return null;
  if (isPaused(attempt) && attempt.status === 'paused') return attempt;

  const remainingMs = isPaused(attempt)
    ? Math.max(0, attempt.remainingMs ?? 0)
    : Math.max(0, attempt.deadlineAt.getTime() - Date.now());

  return prisma.subjectAttempt.update({
    where: { id: attemptId },
    data: {
      remainingMs,
      pausedAt: new Date(),
      status: 'paused',
    },
  });
}

export async function resumeAttemptRecord(attemptId: string, opts?: { reshuffle?: boolean }) {
  const reshuffle = opts?.reshuffle !== false;
  const attempt = await prisma.subjectAttempt.findUnique({
    where: { id: attemptId },
    include: { responses: { select: { questionId: true } } },
  });
  if (!attempt) return attempt;
  if (attempt.status !== 'in_progress' && attempt.status !== 'paused') return attempt;
  if (!isPaused(attempt)) {
    // Ensure heartbeat fresh when already running
    return prisma.subjectAttempt.update({
      where: { id: attemptId },
      data: { lastHeartbeat: new Date(), status: 'in_progress' },
    });
  }

  const remaining = Math.max(0, attempt.remainingMs ?? 0);
  if (remaining <= 0) {
    await finalizeAttempt(attempt.id, true);
    return null;
  }

  let questionOrder = attempt.questionOrder;
  let currentIndex = attempt.currentIndex;
  if (reshuffle) {
    const answeredIds = new Set(attempt.responses.map((r) => r.questionId));
    const answeredInOrder = attempt.questionOrder.filter((id) => answeredIds.has(id));
    const unanswered = attempt.questionOrder.filter((id) => !answeredIds.has(id));
    questionOrder = [...answeredInOrder, ...shuffle(unanswered)];
    currentIndex =
      answeredInOrder.length < questionOrder.length
        ? answeredInOrder.length
        : Math.min(answeredInOrder.length, Math.max(0, questionOrder.length - 1));
  }

  const now = new Date();
  return prisma.subjectAttempt.update({
    where: { id: attemptId },
    data: {
      deadlineAt: new Date(now.getTime() + remaining),
      pausedAt: null,
      remainingMs: null,
      questionOrder,
      currentIndex,
      status: 'in_progress',
      lastHeartbeat: now,
    },
  });
}

export async function abandonAttemptRecord(attemptId: string, studentId?: string) {
  const attempt = await prisma.subjectAttempt.findFirst({
    where: {
      id: attemptId,
      ...(studentId ? { studentId } : {}),
    },
    include: { assessment: true },
  });
  if (!attempt) return { voided: false as const, restartCount: 0 };
  if (attempt.status !== 'in_progress' && attempt.status !== 'paused') {
    return { voided: false as const, restartCount: 0 };
  }

  const maxRestarts = attempt.assessment.maxRestarts;
  await prisma.subjectAttemptRestart.upsert({
    where: {
      studentId_assessmentId_subjectId: {
        studentId: attempt.studentId,
        assessmentId: attempt.assessmentId,
        subjectId: attempt.subjectId,
      },
    },
    create: {
      schoolId: attempt.schoolId,
      assessmentId: attempt.assessmentId,
      studentId: attempt.studentId,
      subjectId: attempt.subjectId,
      restartCount: 1,
      exhaustedAt: isRestartsExhausted(1, maxRestarts) ? new Date() : null,
    },
    update: {
      restartCount: { increment: 1 },
    },
  });

  const fresh = await prisma.subjectAttemptRestart.findUniqueOrThrow({
    where: {
      studentId_assessmentId_subjectId: {
        studentId: attempt.studentId,
        assessmentId: attempt.assessmentId,
        subjectId: attempt.subjectId,
      },
    },
  });
  const count = fresh.restartCount;
  if (isRestartsExhausted(count, maxRestarts) && !fresh.exhaustedAt) {
    await prisma.subjectAttemptRestart.update({
      where: { id: fresh.id },
      data: { exhaustedAt: new Date() },
    });
  }

  await prisma.subjectAttempt.delete({ where: { id: attempt.id } });

  return { voided: true as const, restartCount: count };
}

/** Ignore disconnect beacons shortly after start (Strict Mode remount, flaky unload). */
export const DISCONNECT_GRACE_MS = 10_000;

export type DisconnectResult = {
  ok: true;
  mode: string;
  ignored?: boolean;
  reason?: string;
  voided?: boolean;
  paused?: boolean;
  remainingMs?: number | null;
  restartCount?: number;
  expired?: boolean;
  autoSubmitted?: boolean;
};

/** Apply TIMER_FUNCTION disconnect strategy. Idempotent. */
export async function applyDisconnectStrategy(attemptId: string): Promise<DisconnectResult> {
  const timerFunction = getTimerFunction();
  const attempt = await prisma.subjectAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt) {
    return { ok: true, mode: timerFunction, ignored: true, voided: false };
  }

  // Already paused / terminal — nothing to do for disconnect
  if (attempt.status === 'paused') {
    return { ok: true, mode: timerFunction, ignored: true, paused: true, remainingMs: attempt.remainingMs };
  }
  if (attempt.status !== 'in_progress') {
    return { ok: true, mode: timerFunction, ignored: true };
  }

  if (timerFunction === 'none') {
    return { ok: true, mode: 'none', ignored: true };
  }

  // Grace: do not void/pause brand-new attempts on accidental early beacons
  if (Date.now() - attempt.startedAt.getTime() < DISCONNECT_GRACE_MS) {
    return { ok: true, mode: timerFunction, ignored: true, reason: 'grace' };
  }

  if (timerFunction === 'start-over') {
    const result = await abandonAttemptRecord(attempt.id);
    return { ok: true, mode: 'start-over', ...result };
  }

  // pause-timer
  if (isTimeExpired(attempt)) {
    await finalizeAttempt(attempt.id, true);
    return { ok: true, mode: 'pause-timer', expired: true, autoSubmitted: true };
  }

  const paused = await pauseAttemptRecord(attempt.id);
  return {
    ok: true,
    mode: 'pause-timer',
    paused: true,
    remainingMs: paused?.remainingMs ?? attempt.remainingMs,
  };
}

export async function finalizeAttempt(attemptId: string, autoSubmitted: boolean) {
  const attempt = await prisma.subjectAttempt.findUnique({
    where: { id: attemptId },
    include: { responses: true, assessment: true, student: true, subject: true },
  });
  // Allow finalize from in_progress or paused (timer hit zero while paused)
  if (!attempt || (attempt.status !== 'in_progress' && attempt.status !== 'paused')) return;

  const answered = attempt.responses.length;
  const unanswered = attempt.questionOrder.length - answered;
  const score = attempt.responses.reduce((sum, r) => {
    if (r.manualScore != null) return sum + r.manualScore;
    if (r.aiScore != null) return sum + r.aiScore;
    if (r.isCorrect) return sum + 1;
    return sum;
  }, 0);

  await prisma.subjectAttempt.update({
    where: { id: attemptId },
    data: {
      status: autoSubmitted ? 'auto_submitted' : 'submitted',
      submittedAt: new Date(),
      autoSubmitted,
      unansweredCount: Math.max(0, unanswered),
      score,
      maxScore: attempt.questionOrder.length,
      pausedAt: null,
      remainingMs: null,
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

export { shuffle };
