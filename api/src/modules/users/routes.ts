import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireAdmin, requireStaff } from '../../middleware/auth.js';
import { verifyAdminPassword } from '../../lib/verify-admin-password.js';
import { getDefaultSchoolId } from '../../lib/default-school.js';
import { keyFromUploadUrl, storage } from '../../lib/storage.js';
import { UPLOAD_LIMITS } from '../../lib/upload-limits.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_LIMITS.avatarBytes },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new Error('Only image uploads are allowed'));
      return;
    }
    cb(null, true);
  },
});

export const usersRouter = Router();

usersRouter.use(requireAuth);

const staffRoleSchema = z.enum(['admin', 'master']);

const adminSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  avatarUrl: true,
  createdAt: true,
} as const;

const createSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(120),
  password: z.string().min(8).max(128),
  role: staffRoleSchema.optional().default('admin'),
});

const patchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().optional(),
  isActive: z.boolean().optional(),
  role: staffRoleSchema.optional(),
  password: z.string().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8).max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

usersRouter.get('/', requireAdmin, async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: adminSelect,
      orderBy: { createdAt: 'asc' },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

usersRouter.post('/', requireAdmin, validateBody(createSchema), async (req: AuthedRequest, res, next) => {
  try {
    const data = req.body as z.infer<typeof createSchema>;
    const email = data.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new AppError(409, 'A user with this email already exists');

    const schoolId = req.auth!.schoolId ?? (await getDefaultSchoolId());
    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        name: data.name.trim(),
        passwordHash,
        role: data.role,
        schoolId,
      },
      select: adminSelect,
    });
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

usersRouter.post(
  '/me/change-password',
  requireStaff,
  validateBody(changePasswordSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
      const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
      if (!user) throw new AppError(401, 'Unauthorized');
      const ok = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!ok) throw new AppError(401, 'Current password is incorrect');
      const passwordHash = await bcrypt.hash(newPassword, 10);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.post('/me/avatar', requireStaff, upload.single('file'), async (req: AuthedRequest, res, next) => {
  try {
    if (!req.file) throw new AppError(400, 'File required');
    const userId = req.auth!.sub;
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError(401, 'Unauthorized');

    const saved = await storage.save(req.file.buffer, req.file.originalname, req.file.mimetype, {
      subdir: `avatars/${userId}`,
    });

    const prevKey = keyFromUploadUrl(user.avatarUrl);
    if (prevKey) await storage.delete(prevKey);

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: saved.url },
      select: adminSelect,
    });
    res.json({ user: updated, ...saved });
  } catch (err) {
    next(err);
  }
});

usersRouter.delete('/me/avatar', requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.auth!.sub;
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError(401, 'Unauthorized');
    const prevKey = keyFromUploadUrl(user.avatarUrl);
    if (prevKey) await storage.delete(prevKey);
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: null },
      select: adminSelect,
    });
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

usersRouter.patch('/:id', requireAdmin, validateBody(patchSchema), async (req: AuthedRequest, res, next) => {
  try {
    const data = req.body as z.infer<typeof patchSchema>;
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'User not found');

    if (data.isActive === false && existing.id === req.auth!.sub) {
      throw new AppError(400, 'You cannot deactivate your own account');
    }
    if (data.isActive === false && existing.isActive) {
      if (!data.password) throw new AppError(400, 'Password is required to deactivate a user');
      await verifyAdminPassword(req, data.password);
    }

    let email: string | undefined;
    if (data.email !== undefined) {
      email = data.email.trim().toLowerCase();
      if (email !== existing.email) {
        const clash = await prisma.user.findUnique({ where: { email } });
        if (clash) throw new AppError(409, 'A user with this email already exists');
      }
    }

    const user = await prisma.user.update({
      where: { id: existing.id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(email !== undefined ? { email } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.role !== undefined ? { role: data.role } : {}),
      },
      select: adminSelect,
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

usersRouter.post(
  '/:id/reset-password',
  requireAdmin,
  validateBody(resetPasswordSchema),
  async (req, res, next) => {
    try {
      const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
      if (!existing) throw new AppError(404, 'User not found');
      const passwordHash = await bcrypt.hash(
        (req.body as z.infer<typeof resetPasswordSchema>).newPassword,
        10,
      );
      await prisma.user.update({
        where: { id: existing.id },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);
