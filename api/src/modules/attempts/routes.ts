import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireStudent } from '../../middleware/auth.js';
import { scoreObjective, scoreSubjectiveText, scoreWithOpenRouter } from '../../lib/scoring.js';
import { env } from '../../config/env.js';
import { createNotification, notifySchoolAdmins } from '../../lib/notifications.js';
import { getTimerFunction, isRestartsExhausted } from '../../lib/timer-mode.js';

export const attemptsRouter = Router();

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isPaused(attempt: { pausedAt: Date | null; remainingMs: number | null }) {
  return attempt.pausedAt != null && attempt.remainingMs != null;
}

/** True when the running deadline has passed, or a paused attempt has no time left. */
function isTimeExpired(attempt: {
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

async function pauseAttemptRecord(attemptId: string) {
  const attempt = await prisma.subjectAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt || attempt.status !== 'in_progress') return null;
  if (isPaused(attempt)) {
    return attempt;
  }
  const remainingMs = Math.max(0, attempt.deadlineAt.getTime() - Date.now());
  return prisma.subjectAttempt.update({
    where: { id: attemptId },
    data: {
      remainingMs,
      pausedAt: new Date(),
    },
  });
}

/** Unpause: restore deadline from remainingMs, reshuffle unanswered questions only. */
async function resumeAttemptRecord(attemptId: string, opts?: { reshuffle?: boolean }) {
  const reshuffle = opts?.reshuffle !== false;
  const attempt = await prisma.subjectAttempt.findUnique({
    where: { id: attemptId },
    include: { responses: { select: { questionId: true } } },
  });
  if (!attempt || attempt.status !== 'in_progress') return attempt;
  if (!isPaused(attempt)) return attempt;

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

  return prisma.subjectAttempt.update({
    where: { id: attemptId },
    data: {
      deadlineAt: new Date(Date.now() + remaining),
      pausedAt: null,
      remainingMs: null,
      questionOrder,
      currentIndex,
    },
  });
}

/**
 * Void an in_progress attempt (start-over mode). Increments restart count once.
 * Idempotent if attempt already gone / not in_progress.
 */
async function abandonAttemptRecord(attemptId: string, studentId: string) {
  const attempt = await prisma.subjectAttempt.findFirst({
    where: { id: attemptId, studentId },
    include: { assessment: true },
  });
  if (!attempt) return { voided: false as const, restartCount: 0 };
  if (attempt.status !== 'in_progress') {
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

async function getPublishedAssessmentForStudent(studentId: string) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) throw new AppError(401, 'Unauthorized');
  const assessment = await prisma.assessment.findFirst({
    where: {
      schoolId: student.schoolId,
      gradeId: student.gradeId,
      status: 'published',
    },
    include: {
      subjects: { include: { subject: true }, orderBy: { sortOrder: 'asc' } },
      grade: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  if (!assessment) throw new AppError(404, 'No assessment available');
  return { student, assessment };
}

function stripCorrect(content: unknown, optionOrder?: string[]) {
  const c = (content ?? {}) as Record<string, unknown>;
  let options = (c.options as string[] | undefined) ?? undefined;
  if (options && optionOrder?.length) {
    options = optionOrder;
  }
  return {
    text: c.text,
    imageUrl: c.imageUrl,
    options,
    images: c.images,
  };
}

attemptsRouter.get('/dashboard', requireAuth, requireStudent, async (req: AuthedRequest, res, next) => {
  try {
    const timerFunction = getTimerFunction();
    const { student, assessment } = await getPublishedAssessmentForStudent(req.auth!.sub);
    const attempts = await prisma.subjectAttempt.findMany({
      where: { studentId: student.id, assessmentId: assessment.id },
      include: { subject: true },
    });
    const restarts = await prisma.subjectAttemptRestart.findMany({
      where: { studentId: student.id, assessmentId: assessment.id },
    });
    const restartBySubject = new Map(restarts.map((r) => [r.subjectId, r]));
    const attemptBySubject = new Map(attempts.map((a) => [a.subjectId, a]));
    const subjects = assessment.subjects.map((as) => {
      const attempt = attemptBySubject.get(as.subjectId);
      const restart = restartBySubject.get(as.subjectId);
      const restartCount = restart?.restartCount ?? 0;
      const restartsExhausted =
        timerFunction === 'start-over' && isRestartsExhausted(restartCount, assessment.maxRestarts);

      let state: 'locked' | 'available' | 'in_progress' | 'completed' | 'exhausted' = 'locked';
      if (attempt && (attempt.status === 'submitted' || attempt.status === 'auto_submitted')) {
        state = 'completed';
      } else if (restartsExhausted && !attempt) {
        state = 'exhausted';
      } else if (attempt && attempt.status === 'in_progress') {
        state = 'in_progress';
      } else {
        const idx = assessment.subjects.findIndex((s) => s.subjectId === as.subjectId);
        const prev = idx > 0 ? assessment.subjects[idx - 1] : null;
        if (!prev) state = 'available';
        else {
          const prevAttempt = attemptBySubject.get(prev.subjectId);
          if (prevAttempt && (prevAttempt.status === 'submitted' || prevAttempt.status === 'auto_submitted')) {
            state = 'available';
          }
        }
        if (state === 'available' && restartsExhausted) state = 'exhausted';
      }
      return {
        subject: as.subject,
        sortOrder: as.sortOrder,
        state,
        restartCount,
        maxRestarts: assessment.maxRestarts,
        restartsExhausted,
        attempt: attempt
          ? {
              id: attempt.id,
              status: attempt.status,
              score: assessment.showScoresToStudent ? attempt.score : undefined,
              maxScore: assessment.showScoresToStudent ? attempt.maxScore : undefined,
              currentIndex: attempt.currentIndex,
              deadlineAt: attempt.deadlineAt,
            }
          : null,
      };
    });

    const allDone = subjects.every((s) => s.state === 'completed');
    res.json({
      student: {
        id: student.id,
        name: student.name,
        registrationId: student.registrationId,
        status: student.status,
      },
      assessment: {
        id: assessment.id,
        name: assessment.name,
        grade: assessment.grade,
        instructions: assessment.instructions,
        timerMinutes: assessment.timerMinutes,
        warningMinutes: assessment.warningMinutes,
        showScoresToStudent: assessment.showScoresToStudent,
        questionsPerSubject: assessment.questionsPerSubject,
        maxRestarts: assessment.maxRestarts,
      },
      timerFunction,
      subjects,
      completed: allDone,
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

attemptsRouter.post(
  '/start',
  requireAuth,
  requireStudent,
  validateBody(z.object({ subjectId: z.string().uuid() })),
  async (req: AuthedRequest, res, next) => {
    try {
      const { student, assessment } = await getPublishedAssessmentForStudent(req.auth!.sub);
      const subjectLink = assessment.subjects.find((s) => s.subjectId === req.body.subjectId);
      if (!subjectLink) throw new AppError(400, 'Invalid subject');

      const existing = await prisma.subjectAttempt.findUnique({
        where: {
          studentId_assessmentId_subjectId: {
            studentId: student.id,
            assessmentId: assessment.id,
            subjectId: req.body.subjectId,
          },
        },
      });
      const timerFunction = getTimerFunction();

      if (existing && (existing.status === 'submitted' || existing.status === 'auto_submitted')) {
        throw new AppError(400, 'Subject already completed');
      }

      if (existing && existing.status === 'in_progress') {
        if (timerFunction === 'start-over') {
          // Fallback if disconnect beacon never landed
          await abandonAttemptRecord(existing.id, student.id);
          // fall through to quota check + fresh create
        } else if (timerFunction === 'pause-timer') {
          if (isTimeExpired(existing)) {
            await finalizeAttempt(existing.id, true);
            throw new AppError(400, 'Subject already completed');
          }
          const resumed = await resumeAttemptRecord(existing.id, { reshuffle: true });
          if (!resumed) throw new AppError(400, 'Subject already completed');
          return res.json({ attemptId: resumed.id, resumed: true });
        } else {
          // none — continue wall-clock attempt
          if (isTimeExpired(existing)) {
            await finalizeAttempt(existing.id, true);
            throw new AppError(400, 'Subject already completed');
          }
          if (isPaused(existing)) {
            const resumed = await resumeAttemptRecord(existing.id, { reshuffle: false });
            if (!resumed) throw new AppError(400, 'Subject already completed');
            return res.json({ attemptId: resumed.id, resumed: true });
          }
          return res.json({ attemptId: existing.id, resumed: true });
        }
      }

      if (timerFunction === 'start-over') {
        const restart = await prisma.subjectAttemptRestart.findUnique({
          where: {
            studentId_assessmentId_subjectId: {
              studentId: student.id,
              assessmentId: assessment.id,
              subjectId: req.body.subjectId,
            },
          },
        });
        if (isRestartsExhausted(restart?.restartCount ?? 0, assessment.maxRestarts)) {
          throw new AppError(
            403,
            'No restart attempts remaining for this subject.',
            'RESTARTS_EXHAUSTED',
          );
        }
      }

      const now = new Date();
      if (assessment.startsAt && assessment.startsAt > now) {
        throw new AppError(403, 'The assessment has not started yet.', 'ASSESSMENT_NOT_STARTED');
      }
      if (assessment.endsAt && assessment.endsAt < now) {
        throw new AppError(403, 'The assessment window has ended.', 'ASSESSMENT_ENDED');
      }

      const idx = assessment.subjects.findIndex((s) => s.subjectId === req.body.subjectId);
      if (idx > 0) {
        const prev = assessment.subjects[idx - 1];
        const prevAttempt = await prisma.subjectAttempt.findUnique({
          where: {
            studentId_assessmentId_subjectId: {
              studentId: student.id,
              assessmentId: assessment.id,
              subjectId: prev.subjectId,
            },
          },
        });
        if (!prevAttempt || (prevAttempt.status !== 'submitted' && prevAttempt.status !== 'auto_submitted')) {
          throw new AppError(400, 'Previous subject not completed');
        }
      }

      // Isolation: only this student's grade + the started subject (never cross-grade/subject).
      if (assessment.gradeId !== student.gradeId) {
        throw new AppError(403, 'Assessment grade mismatch');
      }
      let questions = await prisma.question.findMany({
        where: {
          schoolId: student.schoolId,
          gradeId: student.gradeId,
          subjectId: req.body.subjectId,
          status: 'active',
        },
      });
      if (questions.length === 0) throw new AppError(400, 'No questions available for this grade and subject');
      if (assessment.shuffleQuestions) questions = shuffle(questions);
      questions = questions.slice(0, assessment.questionsPerSubject);
      const questionOrder = questions.map((q) => q.id);

      const optionOrders: Record<string, string[]> = {};
      for (const q of questions) {
        const content = q.content as { options?: string[] };
        if (content.options?.length && assessment.shuffleOptions) {
          optionOrders[q.id] = shuffle(content.options);
        } else if (content.options?.length) {
          optionOrders[q.id] = content.options;
        }
      }

      const timerMinutes = subjectLink.timerMinutes ?? assessment.timerMinutes;
      const startedAt = new Date();
      const deadlineAt = new Date(startedAt.getTime() + timerMinutes * 60 * 1000);

      const attempt = await prisma.subjectAttempt.create({
        data: {
          schoolId: student.schoolId,
          assessmentId: assessment.id,
          studentId: student.id,
          subjectId: req.body.subjectId,
          status: 'in_progress',
          questionOrder,
          optionOrders,
          currentIndex: 0,
          startedAt,
          deadlineAt,
          maxScore: questionOrder.length,
        },
      });

      await prisma.student.update({
        where: { id: student.id },
        data: { status: 'in_progress', lastActivityAt: new Date() },
      });

      await createNotification({
        schoolId: student.schoolId,
        targetType: 'student',
        targetId: student.id,
        type: 'assessment_started',
        title: 'Subject started',
        body: `You started ${subjectLink.subject.name}.`,
      });

      res.status(201).json({ attemptId: attempt.id, resumed: false });
    } catch (err) {
      next(err);
    }
  },
);

attemptsRouter.get('/:attemptId/current', requireAuth, requireStudent, async (req: AuthedRequest, res, next) => {
  try {
    const timerFunction = getTimerFunction();
    let attempt = await prisma.subjectAttempt.findFirst({
      where: { id: req.params.attemptId, studentId: req.auth!.sub },
      include: { assessment: true, subject: true },
    });
    if (!attempt) throw new AppError(404, 'Attempt not found');

    // pause-timer: auto-resume + reshuffle unanswered. none: restore deadline only if paused.
    // start-over: do not treat pause as resume-with-progress (disconnect should have voided).
    if (attempt.status === 'in_progress' && isPaused(attempt) && timerFunction === 'pause-timer') {
      const resumed = await resumeAttemptRecord(attempt.id, { reshuffle: true });
      if (!resumed) {
        return res.json({ expired: true, submitted: true, autoSubmitted: true });
      }
      attempt = await prisma.subjectAttempt.findFirst({
        where: { id: resumed.id },
        include: { assessment: true, subject: true },
      });
      if (!attempt) throw new AppError(404, 'Attempt not found');
    } else if (attempt.status === 'in_progress' && isPaused(attempt) && timerFunction === 'none') {
      const resumed = await resumeAttemptRecord(attempt.id, { reshuffle: false });
      if (!resumed) {
        return res.json({ expired: true, submitted: true, autoSubmitted: true });
      }
      attempt = await prisma.subjectAttempt.findFirst({
        where: { id: resumed.id },
        include: { assessment: true, subject: true },
      });
      if (!attempt) throw new AppError(404, 'Attempt not found');
    }

    if (attempt.status === 'in_progress' && isTimeExpired(attempt)) {
      await autoSubmitAttempt(attempt.id, true);
      return res.json({ expired: true, submitted: true, autoSubmitted: true });
    }

    if (attempt.status !== 'in_progress') {
      return res.json({
        completed: true,
        score: attempt.assessment.showScoresToStudent ? attempt.score : undefined,
        maxScore: attempt.assessment.showScoresToStudent ? attempt.maxScore : undefined,
        autoSubmitted: attempt.autoSubmitted,
      });
    }

    const questionId = attempt.questionOrder[attempt.currentIndex];
    if (!questionId) {
      return res.json({ completed: true });
    }
    const question = await prisma.question.findUnique({ where: { id: questionId } });
    if (!question) throw new AppError(500, 'Question missing');

    const optionOrders = (attempt.optionOrders ?? {}) as Record<string, string[]>;
    const paused = isPaused(attempt);
    res.json({
      attempt: {
        id: attempt.id,
        subject: attempt.subject,
        currentIndex: attempt.currentIndex,
        total: attempt.questionOrder.length,
        deadlineAt: attempt.deadlineAt,
        warningMinutes: attempt.assessment.warningMinutes,
        startedAt: attempt.startedAt,
        paused,
        remainingMs: paused ? attempt.remainingMs : null,
        tabSwitchCount: attempt.tabSwitchCount,
      },
      question: {
        id: question.id,
        type: question.type,
        content: stripCorrect(question.content, optionOrders[question.id]),
      },
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

async function handleDisconnect(req: AuthedRequest, res: import('express').Response) {
  const timerFunction = getTimerFunction();
  const attempt = await prisma.subjectAttempt.findFirst({
    where: { id: req.params.attemptId, studentId: req.auth!.sub },
  });
  if (!attempt) {
    // Already voided / gone — ok for keepalive
    return res.json({ ok: true, voided: false, ignored: true });
  }
  if (attempt.status !== 'in_progress') return res.json({ ok: true, paused: false });

  if (timerFunction === 'none') {
    return res.json({ ok: true, ignored: true, mode: 'none' });
  }

  if (timerFunction === 'start-over') {
    const result = await abandonAttemptRecord(attempt.id, req.auth!.sub);
    return res.json({ ok: true, ...result, mode: 'start-over' });
  }

  // pause-timer
  if (!isPaused(attempt) && isTimeExpired(attempt)) {
    await finalizeAttempt(attempt.id, true);
    return res.json({ ok: true, expired: true, autoSubmitted: true, mode: 'pause-timer' });
  }

  const paused = await pauseAttemptRecord(attempt.id);
  return res.json({
    ok: true,
    paused: true,
    remainingMs: paused?.remainingMs ?? attempt.remainingMs,
    mode: 'pause-timer',
  });
}

attemptsRouter.post('/:attemptId/disconnect', requireAuth, requireStudent, async (req: AuthedRequest, res, next) => {
  try {
    await handleDisconnect(req, res);
  } catch (err) {
    next(err);
  }
});

/** Alias — behaviour depends on TIMER_FUNCTION */
attemptsRouter.post('/:attemptId/pause', requireAuth, requireStudent, async (req: AuthedRequest, res, next) => {
  try {
    await handleDisconnect(req, res);
  } catch (err) {
    next(err);
  }
});

attemptsRouter.post('/:attemptId/resume', requireAuth, requireStudent, async (req: AuthedRequest, res, next) => {
  try {
    if (getTimerFunction() !== 'pause-timer') {
      return res.json({ ok: true, resumed: false, ignored: true });
    }
    const attempt = await prisma.subjectAttempt.findFirst({
      where: { id: req.params.attemptId, studentId: req.auth!.sub },
    });
    if (!attempt) throw new AppError(404, 'Attempt not found');
    if (attempt.status !== 'in_progress') return res.json({ ok: true, resumed: false });

    const resumed = await resumeAttemptRecord(attempt.id, { reshuffle: true });
    if (!resumed) {
      return res.json({ ok: true, expired: true, autoSubmitted: true });
    }
    res.json({
      ok: true,
      resumed: true,
      deadlineAt: resumed.deadlineAt,
      currentIndex: resumed.currentIndex,
      tabSwitchCount: resumed.tabSwitchCount,
    });
  } catch (err) {
    next(err);
  }
});

attemptsRouter.post(
  '/:attemptId/answer',
  requireAuth,
  requireStudent,
  validateBody(
    z.object({
      answer: z.unknown(),
      timeSpentMs: z.number().int().nonnegative().optional().default(0),
      browser: z.string().optional(),
      device: z.string().optional(),
      networkState: z.string().optional(),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const attempt = await prisma.subjectAttempt.findFirst({
        where: { id: req.params.attemptId, studentId: req.auth!.sub },
        include: { assessment: true },
      });
      if (!attempt || attempt.status !== 'in_progress') throw new AppError(400, 'Attempt not active');

      if (isPaused(attempt) && getTimerFunction() === 'pause-timer') {
        const resumed = await resumeAttemptRecord(attempt.id, { reshuffle: true });
        if (!resumed) {
          return res.json({ expired: true, submitted: true, autoSubmitted: true });
        }
        Object.assign(attempt, resumed);
      } else if (isPaused(attempt) && getTimerFunction() === 'none') {
        const resumed = await resumeAttemptRecord(attempt.id, { reshuffle: false });
        if (!resumed) {
          return res.json({ expired: true, submitted: true, autoSubmitted: true });
        }
        Object.assign(attempt, resumed);
      }

      if (isTimeExpired(attempt)) {
        await autoSubmitAttempt(attempt.id, true);
        return res.json({ expired: true, submitted: true, autoSubmitted: true });
      }

      const questionId = attempt.questionOrder[attempt.currentIndex];
      if (!questionId) throw new AppError(400, 'No current question');
      const question = await prisma.question.findUnique({ where: { id: questionId } });
      if (!question) throw new AppError(500, 'Question missing');

      const existing = await prisma.attemptResponse.findUnique({
        where: { attemptId_questionId: { attemptId: attempt.id, questionId } },
      });
      if (existing) throw new AppError(400, 'Already answered');

      let { isCorrect, needsReview } = scoreObjective(question.type, question.correctAnswer, req.body.answer);
      let aiScore: number | null = null;
      let aiFeedback: string | null = null;

      if (needsReview && (question.type === 'short_text' || question.type === 'long_text')) {
        const content = question.content as { text?: string };
        const graded = await scoreSubjectiveText({
          apiKey: env.OPENROUTER_API_KEY,
          model: env.OPENROUTER_MODEL,
          questionText: content.text ?? '',
          questionType: question.type,
          correctAnswer: question.correctAnswer,
          studentAnswer: req.body.answer,
        });
        isCorrect = graded.isCorrect;
        needsReview = graded.needsReview;
        aiScore = graded.aiScore;
        aiFeedback = graded.aiFeedback;
      } else if (needsReview && env.OPENROUTER_API_KEY) {
        // Other subjective types (if any) — legacy OpenRouter path
        const content = question.content as { text?: string };
        const ai = await scoreWithOpenRouter({
          apiKey: env.OPENROUTER_API_KEY,
          model: env.OPENROUTER_MODEL,
          questionText: content.text ?? '',
          questionType: question.type,
          correctAnswer: question.correctAnswer,
          studentAnswer: req.body.answer,
        });
        if (ai) {
          aiScore = ai.score;
          aiFeedback = ai.feedback;
          isCorrect = ai.score >= 0.65;
          needsReview = ai.score > 0.35 && ai.score < 0.65;
          if (ai.score <= 0.35) isCorrect = false;
        }
      }

      await prisma.attemptResponse.create({
        data: {
          attemptId: attempt.id,
          questionId,
          answer: req.body.answer as object,
          isCorrect,
          needsReview,
          aiScore,
          aiFeedback,
          timeSpentMs: req.body.timeSpentMs,
          browser: req.body.browser,
          device: req.body.device,
          networkState: req.body.networkState,
          ipAddress: req.ip,
        },
      });

      const nextIndex = attempt.currentIndex + 1;
      const finished = nextIndex >= attempt.questionOrder.length;

      if (finished) {
        await finalizeAttempt(attempt.id, false);
        await prisma.student.update({
          where: { id: req.auth!.sub },
          data: { lastActivityAt: new Date() },
        });
        return res.json({ saved: true, subjectComplete: true });
      }

      await prisma.subjectAttempt.update({
        where: { id: attempt.id },
        data: { currentIndex: nextIndex },
      });
      await prisma.student.update({
        where: { id: req.auth!.sub },
        data: { lastActivityAt: new Date() },
      });

      res.json({ saved: true, subjectComplete: false, nextIndex });
    } catch (err) {
      next(err);
    }
  },
);

attemptsRouter.post(
  '/:attemptId/submit',
  requireAuth,
  requireStudent,
  validateBody(z.object({ auto: z.boolean().optional() }).default({})),
  async (req: AuthedRequest, res, next) => {
    try {
      const attempt = await prisma.subjectAttempt.findFirst({
        where: { id: req.params.attemptId, studentId: req.auth!.sub },
      });
      if (!attempt) throw new AppError(404, 'Attempt not found');
      if (attempt.status !== 'in_progress') return res.json({ ok: true });
      const auto = Boolean(req.body?.auto);
      await finalizeAttempt(attempt.id, auto);
      res.json({ ok: true, autoSubmitted: auto });
    } catch (err) {
      next(err);
    }
  },
);

attemptsRouter.post(
  '/:attemptId/event',
  requireAuth,
  requireStudent,
  validateBody(z.object({ type: z.string(), meta: z.record(z.unknown()).optional() })),
  async (req: AuthedRequest, res, next) => {
    try {
      const attempt = await prisma.subjectAttempt.findFirst({
        where: { id: req.params.attemptId, studentId: req.auth!.sub },
      });
      if (!attempt) throw new AppError(404, 'Attempt not found');

      let tabSwitchCount = attempt.tabSwitchCount;
      if (req.body.type === 'tab_blur' && attempt.status === 'in_progress') {
        const updated = await prisma.subjectAttempt.update({
          where: { id: attempt.id },
          data: { tabSwitchCount: { increment: 1 } },
        });
        tabSwitchCount = updated.tabSwitchCount;
      }

      await notifySchoolAdmins({
        schoolId: attempt.schoolId,
        type: 'anti_cheat',
        title: `Student event: ${req.body.type}`,
        body: `Attempt ${attempt.id}`,
        payload: {
          attemptId: attempt.id,
          studentId: req.auth!.sub,
          tabSwitchCount,
          ...req.body.meta,
        },
      });
      res.json({ ok: true, tabSwitchCount });
    } catch (err) {
      next(err);
    }
  },
);

async function autoSubmitAttempt(attemptId: string, auto: boolean) {
  return finalizeAttempt(attemptId, auto);
}

async function finalizeAttempt(attemptId: string, autoSubmitted: boolean) {
  const attempt = await prisma.subjectAttempt.findUnique({
    where: { id: attemptId },
    include: { responses: true, assessment: true, student: true, subject: true },
  });
  if (!attempt || attempt.status !== 'in_progress') return;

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
