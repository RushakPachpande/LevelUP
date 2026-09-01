import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireStudent } from '../../middleware/auth.js';
import {
  applyAiGradingResult,
  gradeSubjectiveAnswer,
  scoreObjective,
  scoreWithOpenRouter,
} from '../../lib/scoring.js';
import { env } from '../../config/env.js';
import { createNotification } from '../../lib/notifications.js';
import {
  discardIncompleteAttempt,
  finalizeAttempt,
  isTimeExpired,
  shuffle,
} from '../../lib/attempt-lifecycle.js';
import { selectAttemptQuestions } from '../../lib/select-attempt-questions.js';
import { attemptQuestionWhere } from '../../lib/question-scope.js';
import { isAnswerProvided } from '../../lib/answer-validation.js';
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

type SubjectState = 'locked' | 'available' | 'in_progress' | 'completed';

function buildSubjectStates(
  assessment: {
    id: string;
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
  }>,
) {
  const attemptBySubject = new Map(attempts.map((a) => [a.subjectId, a]));

  return assessment.subjects.map((as) => {
    const attempt = attemptBySubject.get(as.subjectId);

    let state: SubjectState = 'locked';
    if (attempt && (attempt.status === 'submitted' || attempt.status === 'auto_submitted')) {
      state = 'completed';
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
    }

    return {
      subject: as.subject,
      sortOrder: as.sortOrder,
      state,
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
      const { student, assessment } = await getActiveAssessmentForStudent(
        req.auth!.sub,
        req.params.assessmentId,
      );
      const attempts = await prisma.subjectAttempt.findMany({
        where: { studentId: student.id, assessmentId: assessment.id },
        include: { subject: true },
      });
      const subjects = buildSubjectStates(assessment, attempts);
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
          startsAt: assessment.startsAt,
          endsAt: assessment.endsAt,
        },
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

      if (existing && (existing.status === 'submitted' || existing.status === 'auto_submitted')) {
        throw new AppError(400, 'Subject already completed');
      }

      if (existing && (existing.status === 'in_progress' || existing.status === 'paused')) {
        if (isTimeExpired(existing)) {
          await finalizeAttempt(existing.id, true);
          throw new AppError(400, 'Subject already completed');
        }
        // Left early and returned before expiry — discard and start fresh
        await discardIncompleteAttempt(existing.id, student.id);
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

      if (assessment.gradeId !== student.gradeId) {
        throw new AppError(403, 'Assessment grade mismatch');
      }
      let questions = await prisma.question.findMany({
        where: attemptQuestionWhere({
          schoolId: student.schoolId,
          gradeId: student.gradeId,
          subjectId: req.body.subjectId,
          assessmentId: assessment.id,
        }),
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      if (questions.length === 0) {
        throw new AppError(400, 'No questions available for this grade and subject');
      }
      questions = selectAttemptQuestions(
        questions,
        assessment.questionsPerSubject,
        assessment.shuffleQuestions,
        shuffle,
      );
      if (questions.length === 0) {
        throw new AppError(400, 'No questions available that fit this assessment quota');
      }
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

/** Discard incomplete attempt (e.g. browser reload). Does not auto-submit. */
attemptsRouter.post(
  '/:attemptId/discard',
  requireAuth,
  requireStudent,
  async (req: AuthedRequest, res, next) => {
    try {
      const attempt = await prisma.subjectAttempt.findFirst({
        where: { id: req.params.attemptId, studentId: req.auth!.sub },
      });
      if (!attempt) {
        return res.json({ ok: true, discarded: false });
      }
      if (attempt.status === 'submitted' || attempt.status === 'auto_submitted') {
        return res.json({ ok: true, discarded: false, completed: true });
      }
      // If already expired, finalize instead of discarding (preserve timer semantics)
      if (
        (attempt.status === 'in_progress' || attempt.status === 'paused') &&
        isTimeExpired(attempt)
      ) {
        await finalizeAttempt(attempt.id, true);
        return res.json({
          ok: true,
          discarded: false,
          expired: true,
          autoSubmitted: true,
          assessmentId: attempt.assessmentId,
        });
      }
      const result = await discardIncompleteAttempt(attempt.id, req.auth!.sub);
      res.json({ ok: true, ...result, assessmentId: attempt.assessmentId });
    } catch (err) {
      next(err);
    }
  },
);

attemptsRouter.get('/:attemptId/current', requireAuth, requireStudent, async (req: AuthedRequest, res, next) => {
  try {
    const attempt = await prisma.subjectAttempt.findFirst({
      where: { id: req.params.attemptId, studentId: req.auth!.sub },
      include: { assessment: true, subject: true },
    });
    if (!attempt) throw new AppError(404, 'Attempt not found');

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
    const question = await prisma.question.findUnique({
      where: { id: questionId },
      include: { passage: true },
    });
    if (!question) throw new AppError(500, 'Question missing');

    const optionOrders = (attempt.optionOrders ?? {}) as Record<string, string[]>;
    const remainingMs = Math.max(0, attempt.deadlineAt.getTime() - Date.now());
    const siblingIds = question.passageId
      ? (
          await prisma.question.findMany({
            where: { id: { in: attempt.questionOrder }, passageId: question.passageId },
            select: { id: true },
          })
        ).map((q) => q.id)
      : [];
    const orderedSiblings = attempt.questionOrder.filter((id) => siblingIds.includes(id));
    const existingResponse = await prisma.attemptResponse.findUnique({
      where: { attemptId_questionId: { attemptId: attempt.id, questionId } },
    });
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
        remainingMs,
        allowPrevious: attempt.assessment.allowPrevious,
      },
      question: {
        id: question.id,
        type: question.type,
        content: stripCorrect(question.content, optionOrders[question.id]),
      },
      existingAnswer: existingResponse?.answer ?? null,
      hasExistingAnswer: !!existingResponse,
      passage: question.passage
        ? { id: question.passage.id, title: question.passage.title, body: question.passage.body }
        : undefined,
      passageMeta: question.passage
        ? {
            indexInPassage: orderedSiblings.indexOf(question.id) + 1,
            totalInPassage: orderedSiblings.length,
          }
        : undefined,
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

attemptsRouter.post('/:attemptId/previous', requireAuth, requireStudent, async (req: AuthedRequest, res, next) => {
  try {
    const attempt = await prisma.subjectAttempt.findFirst({
      where: { id: req.params.attemptId, studentId: req.auth!.sub },
      include: { assessment: true },
    });
    if (!attempt || attempt.status !== 'in_progress') {
      throw new AppError(400, 'Attempt not active');
    }
    if (!attempt.assessment.allowPrevious) {
      throw new AppError(400, 'Previous question navigation is not allowed for this assessment');
    }
    if (attempt.currentIndex <= 0) {
      throw new AppError(400, 'Already at the first question');
    }
    await prisma.subjectAttempt.update({
      where: { id: attempt.id },
      data: { currentIndex: attempt.currentIndex - 1 },
    });
    res.json({ ok: true, currentIndex: attempt.currentIndex - 1 });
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
      if (!attempt || attempt.status !== 'in_progress') {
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

      if (!isAnswerProvided(question.type, req.body.answer)) {
        throw new AppError(400, 'Answer required');
      }

      const existing = await prisma.attemptResponse.findUnique({
        where: { attemptId_questionId: { attemptId: attempt.id, questionId } },
      });
      if (existing && !attempt.assessment.allowPrevious) {
        throw new AppError(400, 'Already answered');
      }

      let { isCorrect, needsReview } = scoreObjective(question.type, question.correctAnswer, req.body.answer);
      let aiFeedback: string | null = null;

      if (needsReview && (question.type === 'short_text' || question.type === 'long_text')) {
        const content = question.content as { text?: string };
        const graded = await gradeSubjectiveAnswer({
          apiKey: env.OPENROUTER_API_KEY,
          model: env.OPENROUTER_MODEL,
          questionId: question.id,
          questionText: content.text ?? '',
          questionType: question.type,
          correctAnswer: question.correctAnswer,
          studentAnswer: req.body.answer,
        });
        isCorrect = graded.isCorrect;
        needsReview = graded.needsReview;
        aiFeedback = graded.aiFeedback;
      } else if (needsReview && env.OPENROUTER_API_KEY) {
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
          const graded = applyAiGradingResult(ai);
          isCorrect = graded.isCorrect;
          needsReview = graded.needsReview;
          aiFeedback = graded.aiFeedback;
        }
      }

      const responseData = {
        answer: req.body.answer as object,
        isCorrect,
        needsReview,
        aiFeedback,
        timeSpentMs: req.body.timeSpentMs,
        browser: req.body.browser,
        device: req.body.device,
        networkState: req.body.networkState,
        ipAddress: req.ip,
      };

      if (existing) {
        await prisma.attemptResponse.update({
          where: { attemptId_questionId: { attemptId: attempt.id, questionId } },
          data: responseData,
        });
      } else {
        await prisma.attemptResponse.create({
          data: {
            attemptId: attempt.id,
            questionId,
            ...responseData,
          },
        });
      }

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
      if (auto && !isTimeExpired(attempt)) {
        return res.json({
          ok: false,
          expired: false,
          status: attempt.status,
          remainingMs: Math.max(0, attempt.deadlineAt.getTime() - Date.now()),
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
