import { Router } from 'express';
import { z } from 'zod';
import { AssessmentStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireStaff } from '../../middleware/auth.js';
import { verifyAdminPassword } from '../../lib/verify-admin-password.js';
import { createNotification } from '../../lib/notifications.js';

export const assessmentsRouter = Router();
assessmentsRouter.use(requireAuth, requireStaff);

const assessmentSchema = z.object({
  name: z.string().min(1),
  gradeId: z.string().uuid(),
  questionsPerSubject: z.number().int().positive().optional().default(10),
  timerMinutes: z.number().int().positive().optional().default(60),
  warningMinutes: z.number().int().positive().optional().default(5),
  shuffleQuestions: z.boolean().optional().default(true),
  shuffleOptions: z.boolean().optional().default(true),
  passingScore: z.number().optional().default(40),
  showScoresToStudent: z.boolean().optional().default(false),
  allowPrevious: z.boolean().optional().default(false),
  instructions: z.string().optional().nullable(),
  startsAt: z.string().datetime().optional().nullable(),
  endsAt: z.string().datetime().optional().nullable(),
  subjectIds: z.array(z.string().uuid()).optional(),
});

assessmentsRouter.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const assessments = await prisma.assessment.findMany({
      where: { schoolId },
      include: {
        grade: true,
        subjects: { include: { subject: true }, orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ assessments });
  } catch (err) {
    next(err);
  }
});

assessmentsRouter.get('/:id', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const assessment = await prisma.assessment.findFirst({
      where: { id: req.params.id, schoolId },
      include: {
        grade: true,
        subjects: { include: { subject: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!assessment) throw new AppError(404, 'Assessment not found');
    res.json({ assessment });
  } catch (err) {
    next(err);
  }
});

assessmentsRouter.post('/', validateBody(assessmentSchema), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const data = req.body as z.infer<typeof assessmentSchema>;
    let subjectIds = data.subjectIds;
    if (!subjectIds?.length) {
      const subjects = await prisma.subject.findMany({
        where: { schoolId, isActive: true },
        orderBy: { sortOrder: 'asc' },
      });
      subjectIds = subjects.map((s) => s.id);
    }

    const assessment = await prisma.assessment.create({
      data: {
        schoolId,
        name: data.name,
        gradeId: data.gradeId,
        questionsPerSubject: data.questionsPerSubject,
        timerMinutes: data.timerMinutes,
        warningMinutes: data.warningMinutes,
        shuffleQuestions: data.shuffleQuestions,
        shuffleOptions: data.shuffleOptions,
        passingScore: data.passingScore,
        showScoresToStudent: data.showScoresToStudent,
        allowPrevious: data.allowPrevious,
        instructions: data.instructions ?? null,
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
        endsAt: data.endsAt ? new Date(data.endsAt) : null,
        subjects: {
          create: subjectIds.map((subjectId, i) => ({ subjectId, sortOrder: i + 1 })),
        },
      },
      include: {
        grade: true,
        subjects: { include: { subject: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
    res.status(201).json({ assessment });
  } catch (err) {
    next(err);
  }
});

assessmentsRouter.patch('/:id', validateBody(assessmentSchema.partial()), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const existing = await prisma.assessment.findFirst({ where: { id: req.params.id, schoolId } });
    if (!existing) throw new AppError(404, 'Assessment not found');
    const { subjectIds, startsAt, endsAt, ...rest } = req.body as z.infer<typeof assessmentSchema>;

    if (subjectIds) {
      await prisma.assessmentSubject.deleteMany({ where: { assessmentId: existing.id } });
      await prisma.assessmentSubject.createMany({
        data: subjectIds.map((subjectId, i) => ({
          assessmentId: existing.id,
          subjectId,
          sortOrder: i + 1,
        })),
      });
    }

    const assessment = await prisma.assessment.update({
      where: { id: existing.id },
      data: {
        ...rest,
        startsAt: startsAt === undefined ? undefined : startsAt ? new Date(startsAt) : null,
        endsAt: endsAt === undefined ? undefined : endsAt ? new Date(endsAt) : null,
      },
      include: {
        grade: true,
        subjects: { include: { subject: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
    res.json({ assessment });
  } catch (err) {
    next(err);
  }
});

assessmentsRouter.post('/:id/publish', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const existing = await prisma.assessment.findFirst({ where: { id: req.params.id, schoolId } });
    if (!existing) throw new AppError(404, 'Assessment not found');
    // Allow draft and closed → published (republish after close)
    if (existing.status === AssessmentStatus.published) {
      return res.json({ assessment: existing });
    }
    const assessment = await prisma.assessment.update({
      where: { id: existing.id },
      data: { status: AssessmentStatus.published },
    });
    await createNotification({
      schoolId,
      targetType: 'user',
      targetId: req.auth!.sub,
      type: 'assessment_published',
      title: 'Assessment published',
      body: `${assessment.name} is now available to students.`,
    });
    res.json({ assessment });
  } catch (err) {
    next(err);
  }
});

assessmentsRouter.post('/:id/close', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const existing = await prisma.assessment.findFirst({ where: { id: req.params.id, schoolId } });
    if (!existing) throw new AppError(404, 'Assessment not found');
    const assessment = await prisma.assessment.update({
      where: { id: existing.id },
      data: { status: AssessmentStatus.closed },
    });
    await createNotification({
      schoolId,
      targetType: 'user',
      targetId: req.auth!.sub,
      type: 'assessment_closed',
      title: 'Assessment closed',
      body: `${assessment.name} has been closed.`,
    });
    res.json({ assessment });
  } catch (err) {
    next(err);
  }
});

assessmentsRouter.delete(
  '/:id',
  validateBody(
    z.object({
      password: z.string().min(1, 'Password is required'),
      confirm: z.literal(true),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const schoolId = req.auth!.schoolId!;
      const existing = await prisma.assessment.findFirst({ where: { id: req.params.id, schoolId } });
      if (!existing) throw new AppError(404, 'Assessment not found');

      await verifyAdminPassword(req, req.body.password);

      const attemptCount = await prisma.subjectAttempt.count({
        where: { assessmentId: existing.id },
      });
      if (existing.status === 'published' && attemptCount > 0) {
        throw new AppError(
          400,
          'Cannot delete a published assessment with student attempts. Close it first or remove attempts.',
        );
      }

      await prisma.$transaction(async (tx) => {
        const attempts = await tx.subjectAttempt.findMany({
          where: { assessmentId: existing.id },
          select: { id: true },
        });
        const attemptIds = attempts.map((a) => a.id);
        if (attemptIds.length) {
          await tx.attemptResponse.deleteMany({ where: { attemptId: { in: attemptIds } } });
          await tx.subjectAttempt.deleteMany({ where: { id: { in: attemptIds } } });
        }
        await tx.question.updateMany({
          where: { assessmentId: existing.id },
          data: { assessmentId: null },
        });
        await tx.passage.updateMany({
          where: { assessmentId: existing.id },
          data: { assessmentId: null },
        });
        await tx.assessment.delete({ where: { id: existing.id } });
      });

      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);
