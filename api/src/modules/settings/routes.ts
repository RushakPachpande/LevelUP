import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireAdmin, requireStaff } from '../../middleware/auth.js';
import { verifyAdminPassword } from '../../lib/verify-admin-password.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

settingsRouter.get('/grades', requireStaff, async (req: AuthedRequest, res, next) => {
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
  requireAdmin,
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
      const label = String(req.body.label).trim();
      if (!label) throw new AppError(400, 'Label is required');
      const grade = await prisma.grade.create({
        data: {
          schoolId,
          label,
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
  requireAdmin,
  validateBody(
    z.object({
      label: z.string().optional(),
      sortOrder: z.number().int().optional(),
      isActive: z.boolean().optional(),
      password: z.string().optional(),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const existing = await prisma.grade.findFirst({
        where: { id: req.params.id, schoolId: req.auth!.schoolId! },
      });
      if (!existing) throw new AppError(404, 'Grade not found');
      const data = { ...req.body };
      if (data.isActive === false && existing.isActive) {
        if (!data.password) throw new AppError(400, 'Password is required to deactivate a grade');
        await verifyAdminPassword(req, data.password);
      }
      delete data.password;
      if (typeof data.label === 'string') {
        data.label = data.label.trim();
        if (!data.label) throw new AppError(400, 'Label is required');
      }
      const grade = await prisma.grade.update({ where: { id: existing.id }, data });
      res.json({ grade });
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.get('/subjects', requireStaff, async (req: AuthedRequest, res, next) => {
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
  requireAdmin,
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
      const code = String(req.body.code).trim().toLowerCase();
      const name = String(req.body.name).trim();
      if (!code || !name) throw new AppError(400, 'Code and name are required');
      const subject = await prisma.subject.create({
        data: {
          schoolId: req.auth!.schoolId!,
          code,
          name,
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
  requireAdmin,
  validateBody(
    z.object({
      name: z.string().optional(),
      sortOrder: z.number().int().optional(),
      isActive: z.boolean().optional(),
      password: z.string().optional(),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const existing = await prisma.subject.findFirst({
        where: { id: req.params.id, schoolId: req.auth!.schoolId! },
      });
      if (!existing) throw new AppError(404, 'Subject not found');
      const data = { ...req.body };
      if (data.isActive === false && existing.isActive) {
        if (!data.password) throw new AppError(400, 'Password is required to deactivate a subject');
        await verifyAdminPassword(req, data.password);
      }
      delete data.password;
      if (typeof data.name === 'string') {
        data.name = data.name.trim();
        if (!data.name) throw new AppError(400, 'Name is required');
      }
      const subject = await prisma.subject.update({ where: { id: existing.id }, data });
      res.json({ subject });
    } catch (err) {
      next(err);
    }
  },
);
