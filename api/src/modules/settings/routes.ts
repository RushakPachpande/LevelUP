import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireAdmin } from '../../middleware/auth.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth, requireAdmin);

settingsRouter.get('/grades', async (req: AuthedRequest, res, next) => {
  try {
    const grades = await prisma.grade.findMany({
      where: { schoolId: req.auth!.schoolId! },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ grades });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post(
  '/grades',
  validateBody(
    z.object({
      label: z.string().min(1),
      level: z.number().int(),
      sortOrder: z.number().int().optional(),
      isActive: z.boolean().optional().default(true),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const schoolId = req.auth!.schoolId!;
      const grade = await prisma.grade.create({
        data: {
          schoolId,
          label: req.body.label,
          level: req.body.level,
          sortOrder: req.body.sortOrder ?? req.body.level,
          isActive: req.body.isActive,
        },
      });
      res.status(201).json({ grade });
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.patch(
  '/grades/:id',
  validateBody(
    z.object({
      label: z.string().optional(),
      sortOrder: z.number().int().optional(),
      isActive: z.boolean().optional(),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const existing = await prisma.grade.findFirst({
        where: { id: req.params.id, schoolId: req.auth!.schoolId! },
      });
      if (!existing) throw new AppError(404, 'Grade not found');
      const grade = await prisma.grade.update({ where: { id: existing.id }, data: req.body });
      res.json({ grade });
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.get('/subjects', async (req: AuthedRequest, res, next) => {
  try {
    const subjects = await prisma.subject.findMany({
      where: { schoolId: req.auth!.schoolId! },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ subjects });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post(
  '/subjects',
  validateBody(
    z.object({
      code: z.string().min(1),
      name: z.string().min(1),
      sortOrder: z.number().int(),
      isActive: z.boolean().optional().default(true),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const subject = await prisma.subject.create({
        data: {
          schoolId: req.auth!.schoolId!,
          code: req.body.code,
          name: req.body.name,
          sortOrder: req.body.sortOrder,
          isActive: req.body.isActive,
        },
      });
      res.status(201).json({ subject });
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.patch(
  '/subjects/:id',
  validateBody(
    z.object({
      name: z.string().optional(),
      sortOrder: z.number().int().optional(),
      isActive: z.boolean().optional(),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const existing = await prisma.subject.findFirst({
        where: { id: req.params.id, schoolId: req.auth!.schoolId! },
      });
      if (!existing) throw new AppError(404, 'Subject not found');
      const subject = await prisma.subject.update({ where: { id: existing.id }, data: req.body });
      res.json({ subject });
    } catch (err) {
      next(err);
    }
  },
);
