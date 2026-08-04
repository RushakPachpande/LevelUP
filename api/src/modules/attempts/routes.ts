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
import {
  abandonAttemptRecord,
  applyDisconnectStrategy,
  DISCONNECT_GRACE_MS,
  finalizeAttempt,
  isPaused,
  isTimeExpired,
  resumeAttemptRecord,
  shuffle,
} from '../../lib/attempt-lifecycle.js';
import {
  attemptToSimpleState,
  getActiveAssessmentForStudent,
  listActiveAssessmentsForStudent,
  rollupAssessmentStatus,
} from '../../lib/assessment-access.js';

export const attemptsRouter = Router();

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

type SubjectState = 'locked' | 'available' | 'in_progress' | 'paused' | 'completed' | 'exhausted';

function buildSubjectStates(
  assessment: {
    id: string;
    maxRestarts: number | null;
    showScoresToStudent: boolean;
    subjects: { subjectId: string; sortOrder: number; subject: unknown }[];
  },
  attempts: Array<{
    id: string;
    subjectId: string;
    status: string;
    score: number | null;
    maxScore: number | null;
    currentIndex: number;
    deadlineAt: Date;
    pausedAt: Date | null;
    remainingMs: number | null;
  }>,
  restarts: Array<{ subjectId: string; restartCount: number }>,
  timerFunction: string,
) {
  const restartBySubject = new Map(restarts.map((r) => [r.subjectId, r]));
  const attemptBySubject = new Map(attempts.map((a) => [a.subjectId, a]));

  return assessment.subjects.map((as) => {
    const attempt = attemptBySubject.get(as.subjectId);
    const restart = restartBySubject.get(as.subjectId);
    const restartCount = restart?.restartCount ?? 0;
    const restartsExhausted =
      timerFunction === 'start-over' && isRestartsExhausted(restartCount, assessment.maxRestarts);

    let state: SubjectState = 'locked';
    if (attempt && (attempt.status === 'submitted' || attempt.status === 'auto_submitted')) {
      state = 'completed';
    } else if (restartsExhausted && !attempt) {
      state = 'exhausted';
    } else if (attempt && (attempt.status === 'paused' || isPaused(attempt))) {
      state = 'paused';
    } else if (attempt && attempt.status === 'in_progress') {
      state = 'in_progress';
    } else {
      const idx = assessment.subjects.findIndex((s) => s.subjectId === as.subjectId);
      const prev = idx > 0 ? assessment.subjects[idx - 1] : null;
      if (!prev) state = 'available';
      else {
        const prevAttempt = attemptBySubject.get(prev.subjectId);
        if (
          prevAttempt &&
          (prevAttempt.status === 'submitted' || prevAttempt.status === 'auto_submitted')
        ) {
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
            paused: isPaused(attempt),
            remainingMs: isPaused(attempt) ? attempt.remainingMs : null,
          }
        : null,
    };
  });
}

attemptsRouter.get('/dashboard', requireAuth, requireStudent, async (req: AuthedRequest, res, next) => {
  try {
    const { student, assessments } = await listActiveAssessmentsForStudent(req.auth!.sub);
    const assessmentIds = assessments.map((a) => a.id);

    const attempts =
      assessmentIds.length === 0
        ? []
        : await prisma.subjectAttempt.findMany({
            where: { studentId: student.id, assessmentId: { in: assessmentIds } },
          });

    const attemptsByAssessment = new Map<string, typeof attempts>();
    for (const a of attempts) {
      const list = attemptsByAssessment.get(a.assessmentId) ?? [];
      list.push(a);
      attemptsByAssessment.set(a.assessmentId, list);
    }

    const summaries = assessments.map((assessment) => {
      const assAttempts = attemptsByAssessment.get(assessment.id) ?? [];
      const bySubject = new Map(assAttempts.map((a) => [a.subjectId, a]));
      const subjectStates = assessment.subjects.map((as) =>
        attemptToSimpleState(bySubject.get(as.subjectId)),
      );
      const completedSubjectCount = subjectStates.filter((s) => s === 'completed').length;

      return {
        id: assessment.id,
        name: assessment.name,
        instructions: assessment.instructions,
        timerMinutes: assessment.timerMinutes,
        startsAt: assessment.startsAt,
        endsAt: assessment.endsAt,
        grade: assessment.grade,
        subjectCount: assessment.subjects.length,
        completedSubjectCount,
        status: rollupAssessmentStatus(subjectStates),
      };
    });

    res.json({
      student: {
        id: student.id,
        name: student.name,
        registrationId: student.registrationId,
        status: student.status,
      },
      assessments: summaries,
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

attemptsRouter.get(
  '/dashboard/:assessmentId',
  requireAuth,
  requireStudent,
  async (req: AuthedRequest, res, next) => {
    try {
      const timerFunction = getTimerFunction();
      const { student, assessment } = await getActiveAssessmentForStudent(
        req.auth!.sub,
        req.params.assessmentId,
      );
      const attempts = await prisma.subjectAttempt.findMany({
        where: { studentId: student.id, assessmentId: assessment.id },
        include: { subject: true },
      });
      const restarts = await prisma.subjectAttemptRestart.findMany({
        where: { studentId: student.id, assessmentId: assessment.id },
      });
      const subjects = buildSubjectStates(assessment, attempts, restarts, timerFunction);
      const allDone = subjects.length > 0 && subjects.every((s) => s.state === 'completed');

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
          startsAt: assessment.startsAt,
          endsAt: assessment.endsAt,
        },
        timerFunction,
        heartbeatIntervalMs: env.HEARTBEAT_INTERVAL_MS,
        heartbeatTimeoutMs: env.HEARTBEAT_TIMEOUT_MS,
        subjects,
        completed: allDone,
        serverNow: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  },
);

attemptsRouter.post(
  '/start',
  requireAuth,
  requireStudent,
  validateBody(
    z.object({
      assessmentId: z.string().uuid(),
      subjectId: z.string().uuid(),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const { student, assessment } = await getActiveAssessmentForStudent(
        req.auth!.sub,
        req.body.assessmentId,
      );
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

      const canResumeOrVoid =
        existing &&
        (existing.status === 'in_progress' || existing.status === 'paused' || isPaused(existing));

      if (canResumeOrVoid) {
        if (timerFunction === 'start-over') {
          const hbAnchor = existing.lastHeartbeat ?? existing.startedAt;
          const hbAgeMs = Date.now() - hbAnchor.getTime();
          const stillLive =
            !isTimeExpired(existing) &&
            hbAgeMs < Math.max(env.HEARTBEAT_TIMEOUT_MS, DISCONNECT_GRACE_MS);

          if (stillLive && !isPaused(existing) && existing.status === 'in_progress') {
            // Fresh heartbeat — continue same attempt (do not burn a restart)
            await prisma.subjectAttempt.update({
              where: { id: existing.id },
              data: { lastHeartbeat: new Date() },
            });
            return res.json({ attemptId: existing.id, resumed: true });
          }

          // Stale / disconnected leftover — void then create fresh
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
          await prisma.subjectAttempt.update({
            where: { id: existing.id },
            data: { lastHeartbeat: new Date(), status: 'in_progress' },
          });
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
        if (
          !prevAttempt ||
          (prevAttempt.status !== 'submitted' && prevAttempt.status !== 'auto_submitted')
        ) {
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
      if (questions.length === 0) {
        throw new AppError(400, 'No questions available for this grade and subject');
      }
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
          lastHeartbeat: startedAt,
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
    const pausedLike = attempt.status === 'paused' || isPaused(attempt);
    if (pausedLike && timerFunction === 'pause-timer') {
      const resumed = await resumeAttemptRecord(attempt.id, { reshuffle: true });
      if (!resumed) {
        return res.json({
          expired: true,
          submitted: true,
          autoSubmitted: true,
          attempt: { assessmentId: attempt.assessmentId },
        });
      }
      attempt = await prisma.subjectAttempt.findFirst({
        where: { id: resumed.id },
        include: { assessment: true, subject: true },
      });
      if (!attempt) throw new AppError(404, 'Attempt not found');
    } else if (pausedLike && timerFunction === 'none') {
      const resumed = await resumeAttemptRecord(attempt.id, { reshuffle: false });
      if (!resumed) {
        return res.json({
          expired: true,
          submitted: true,
          autoSubmitted: true,
          attempt: { assessmentId: attempt.assessmentId },
        });
      }
      attempt = await prisma.subjectAttempt.findFirst({
        where: { id: resumed.id },
        include: { assessment: true, subject: true },
      });
      if (!attempt) throw new AppError(404, 'Attempt not found');
    }

    if (
      (attempt.status === 'in_progress' || attempt.status === 'paused') &&
      isTimeExpired(attempt)
    ) {
      await finalizeAttempt(attempt.id, true);
      return res.json({
        expired: true,
        submitted: true,
        autoSubmitted: true,
        attempt: { assessmentId: attempt.assessmentId },
      });
    }

    if (attempt.status !== 'in_progress') {
      return res.json({
        completed: true,
        status: attempt.status,
        score: attempt.assessment.showScoresToStudent ? attempt.score : undefined,
        maxScore: attempt.assessment.showScoresToStudent ? attempt.maxScore : undefined,
        autoSubmitted: attempt.autoSubmitted,
        attempt: { assessmentId: attempt.assessmentId },
      });
    }

    const questionId = attempt.questionOrder[attempt.currentIndex];
    if (!questionId) {
      return res.json({ completed: true, attempt: { assessmentId: attempt.assessmentId } });
    }
    const question = await prisma.question.findUnique({ where: { id: questionId } });
    if (!question) throw new AppError(500, 'Question missing');

    const optionOrders = (attempt.optionOrders ?? {}) as Record<string, string[]>;
    const paused = isPaused(attempt);
    const remainingMs = paused
      ? attempt.remainingMs
      : Math.max(0, attempt.deadlineAt.getTime() - Date.now());
    res.json({
      attempt: {
        id: attempt.id,
        assessmentId: attempt.assessmentId,
        subject: attempt.subject,
        status: attempt.status,
        currentIndex: attempt.currentIndex,
        total: attempt.questionOrder.length,
        deadlineAt: attempt.deadlineAt,
        warningMinutes: attempt.assessment.warningMinutes,
        startedAt: attempt.startedAt,
        paused,
        remainingMs,
        tabSwitchCount: attempt.tabSwitchCount,
      },
      question: {
        id: question.id,
        type: question.type,
        content: stripCorrect(question.content, optionOrders[question.id]),
      },
      heartbeatIntervalMs: env.HEARTBEAT_INTERVAL_MS,
      heartbeatTimeoutMs: env.HEARTBEAT_TIMEOUT_MS,
      timerFunction,
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

async function handleDisconnect(req: AuthedRequest, res: import('express').Response) {
  const attempt = await prisma.subjectAttempt.findFirst({
    where: {
      id: req.params.attemptId,
      studentId: req.auth!.sub,
      status: { in: ['in_progress', 'paused'] },
    },
  });
  if (!attempt) {
    return res.json({ ok: true, mode: getTimerFunction(), ignored: true, voided: false });
  }
  const result = await applyDisconnectStrategy(attempt.id);
  return res.json(result);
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

/** Touch lastHeartbeat while attempt is actively running (in_progress, not paused). */
attemptsRouter.post('/:attemptId/heartbeat', requireAuth, requireStudent, async (req: AuthedRequest, res, next) => {
  try {
    const attempt = await prisma.subjectAttempt.findFirst({
      where: { id: req.params.attemptId, studentId: req.auth!.sub },
    });
    if (!attempt) {
      return res.json({
        ok: false,
        status: 'voided',
        serverNow: new Date().toISOString(),
      });
    }

    if (attempt.status === 'in_progress' && !isPaused(attempt)) {
      if (isTimeExpired(attempt)) {
        await finalizeAttempt(attempt.id, true);
        return res.json({
          ok: true,
          status: 'auto_submitted',
          expired: true,
          autoSubmitted: true,
          serverNow: new Date().toISOString(),
        });
      }
      const now = new Date();
      const updated = await prisma.subjectAttempt.update({
        where: { id: attempt.id },
        data: { lastHeartbeat: now },
      });
      const remainingMs = Math.max(0, updated.deadlineAt.getTime() - now.getTime());
      return res.json({
        ok: true,
        status: updated.status,
        serverNow: now.toISOString(),
        deadlineAt: updated.deadlineAt.toISOString(),
        remainingMs,
        heartbeatIntervalMs: env.HEARTBEAT_INTERVAL_MS,
        heartbeatTimeoutMs: env.HEARTBEAT_TIMEOUT_MS,
      });
    }

    // Already paused / submitted / etc — return current status (no error storm)
    const remainingMs = isPaused(attempt)
      ? attempt.remainingMs
      : attempt.status === 'in_progress'
        ? Math.max(0, attempt.deadlineAt.getTime() - Date.now())
        : null;
    return res.json({
      ok: true,
      status: attempt.status,
      paused: isPaused(attempt),
      serverNow: new Date().toISOString(),
      deadlineAt: attempt.deadlineAt.toISOString(),
      remainingMs,
      expired:
        attempt.status === 'auto_submitted' ||
        ((attempt.status === 'in_progress' || attempt.status === 'paused') && isTimeExpired(attempt)),
      heartbeatIntervalMs: env.HEARTBEAT_INTERVAL_MS,
      heartbeatTimeoutMs: env.HEARTBEAT_TIMEOUT_MS,
    });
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
    if (attempt.status !== 'in_progress' && attempt.status !== 'paused') {
      return res.json({ ok: true, resumed: false });
    }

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
      if (
        !attempt ||
        (attempt.status !== 'in_progress' && attempt.status !== 'paused')
      ) {
        throw new AppError(400, 'Attempt not active');
      }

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
      } else if (isPaused(attempt)) {
        // start-over: answers rejected while paused/void pending
        throw new AppError(400, 'Attempt not active');
      }

      if (isTimeExpired(attempt)) {
        await finalizeAttempt(attempt.id, true);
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
      if (attempt.status !== 'in_progress' && attempt.status !== 'paused') {
        return res.json({ ok: true, status: attempt.status });
      }
      const auto = Boolean(req.body?.auto);
      // Client may only auto-submit after server confirmed expiry (via /current or heartbeat)
      if (auto && !isTimeExpired(attempt)) {
        return res.json({
          ok: false,
          expired: false,
          status: attempt.status,
          remainingMs: isPaused(attempt)
            ? attempt.remainingMs
            : Math.max(0, attempt.deadlineAt.getTime() - Date.now()),
          deadlineAt: attempt.deadlineAt,
          serverNow: new Date().toISOString(),
        });
      }
      await finalizeAttempt(attempt.id, auto);
      res.json({ ok: true, autoSubmitted: auto, expired: auto });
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

