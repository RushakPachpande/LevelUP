import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { prisma } from '../../lib/prisma.js';
import { signToken } from '../../lib/jwt.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireAdmin } from '../../middleware/auth.js';
import { createNotification } from '../../lib/notifications.js';
import { getDefaultSchoolId } from '../../lib/default-school.js';

const studentLoginSchema = z.object({
  registrationId: z.string().min(1),
  force: z.boolean().optional().default(false),
});

const adminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
  force: z.boolean().optional().default(false),
});

export const authRouter = Router();

authRouter.post('/student/login', validateBody(studentLoginSchema), async (req, res, next) => {
  try {
    const { registrationId, force } = req.body as z.infer<typeof studentLoginSchema>;
    const student = await prisma.student.findFirst({
      where: {
        registrationId: { equals: registrationId.trim(), mode: 'insensitive' },
        isActive: true,
      },
      include: { grade: true, school: true },
    });

    if (!student) {
      throw new AppError(401, 'Invalid credentials');
    }

    const assessment = await prisma.assessment.findFirst({
      where: {
        schoolId: student.schoolId,
        gradeId: student.gradeId,
        status: 'published',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!assessment) {
      throw new AppError(403, 'No assessment is available for your grade yet.', 'NO_ASSESSMENT');
    }

    const now = new Date();
    if (assessment.startsAt && assessment.startsAt > now) {
      throw new AppError(403, 'The assessment has not started yet.', 'ASSESSMENT_NOT_STARTED');
    }
    if (assessment.endsAt && assessment.endsAt < now) {
      const priorAttempts = await prisma.subjectAttempt.count({
        where: { studentId: student.id, assessmentId: assessment.id },
      });
      if (priorAttempts === 0) {
        throw new AppError(403, 'The assessment window has ended.', 'ASSESSMENT_ENDED');
      }
    }

    // Active session = logged in recently with sessionVersion already issued
    // We treat lastLoginAt within 8h + sessionVersion > 0 as potentially active
    const hasActiveSession =
      student.sessionVersion > 0 &&
      student.lastLoginAt &&
      now.getTime() - student.lastLoginAt.getTime() < 8 * 60 * 60 * 1000;

    if (hasActiveSession && !force) {
      return res.status(409).json({
        error: 'Already signed in on another device',
        code: 'ACTIVE_SESSION',
        requiresForce: true,
      });
    }

    const updated = await prisma.student.update({
      where: { id: student.id },
      data: {
        sessionVersion: { increment: 1 },
        lastLoginAt: now,
        lastActivityAt: now,
      },
    });

    const token = signToken({
      sub: updated.id,
      role: 'student',
      schoolId: updated.schoolId,
      sessionVersion: updated.sessionVersion,
      typ: 'student',
    });

    res.json({
      token,
      user: {
        id: student.id,
        name: student.name,
        registrationId: student.registrationId,
        grade: student.grade,
        school: { id: student.school.id, name: student.school.name },
        role: 'student',
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/admin/login', validateBody(adminLoginSchema), async (req, res, next) => {
  try {
    const { email, password, totpCode, force } = req.body as z.infer<typeof adminLoginSchema>;
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.isActive) throw new AppError(401, 'Invalid credentials');

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new AppError(401, 'Invalid credentials');

    if (user.totpEnabled) {
      if (!totpCode) {
        return res.status(401).json({ error: 'TOTP required', code: 'TOTP_REQUIRED' });
      }
      const valid = authenticator.check(totpCode, user.totpSecret ?? '');
      if (!valid) throw new AppError(401, 'Invalid authenticator code');
    }

    const now = new Date();
    const hasActiveSession =
      user.sessionVersion > 0 &&
      user.lastLoginAt &&
      now.getTime() - user.lastLoginAt.getTime() < 8 * 60 * 60 * 1000;

    if (hasActiveSession && !force) {
      return res.status(409).json({
        error: 'Already signed in on another device',
        code: 'ACTIVE_SESSION',
        requiresForce: true,
      });
    }

    const schoolId = user.schoolId ?? (await getDefaultSchoolId());
    if (!user.schoolId) {
      await prisma.user.update({ where: { id: user.id }, data: { schoolId } });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { sessionVersion: { increment: 1 }, lastLoginAt: now },
    });

    const token = signToken({
      sub: updated.id,
      role: 'admin',
      schoolId,
      sessionVersion: updated.sessionVersion,
      typ: 'admin',
    });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: 'admin',
        schoolId,
        avatarUrl: user.avatarUrl,
        totpEnabled: user.totpEnabled,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.auth!.typ === 'student') {
      await prisma.student.update({
        where: { id: req.auth!.sub },
        data: { sessionVersion: { increment: 1 }, lastLoginAt: null },
      });
    } else {
      await prisma.user.update({
        where: { id: req.auth!.sub },
        data: { sessionVersion: { increment: 1 }, lastLoginAt: null },
      });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.auth!.typ === 'student') {
      const student = await prisma.student.findUnique({
        where: { id: req.auth!.sub },
        include: { grade: true, school: true },
      });
      if (!student) throw new AppError(401, 'Unauthorized');
      return res.json({
        user: {
          id: student.id,
          name: student.name,
          registrationId: student.registrationId,
          grade: student.grade,
          school: { id: student.school.id, name: student.school.name },
          role: 'student',
          status: student.status,
        },
      });
    }
    const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
    if (!user) throw new AppError(401, 'Unauthorized');
    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: 'admin',
        schoolId: user.schoolId,
        avatarUrl: user.avatarUrl,
        totpEnabled: user.totpEnabled,
      },
    });
  } catch (err) {
    next(err);
  }
});

const totpSetupSchema = z.object({
  /** Required when MFA is already enabled — proves possession of current authenticator before rotation. */
  password: z.string().optional(),
  code: z.string().min(6).max(8).optional(),
});

authRouter.post(
  '/admin/totp/setup',
  requireAuth,
  requireAdmin,
  validateBody(totpSetupSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
      if (!user) throw new AppError(401, 'Unauthorized');

      // Never overwrite an active secret until the new one is verified.
      if (user.totpEnabled && user.totpSecret) {
        const { password, code } = req.body as z.infer<typeof totpSetupSchema>;
        if (!password || !code) {
          throw new AppError(
            400,
            'Authenticator is already enabled. Enter your password and a current code to replace it.',
            'TOTP_REPLACE_REQUIRED',
          );
        }
        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) throw new AppError(401, 'Invalid credentials');
        if (!authenticator.check(code, user.totpSecret)) {
          throw new AppError(400, 'Invalid authenticator code');
        }
      }

      const pending = authenticator.generateSecret();
      await prisma.user.update({
        where: { id: user.id },
        // Keep totpSecret + totpEnabled intact until /enable succeeds.
        data: { totpPendingSecret: pending },
      });
      const otpauth = authenticator.keyuri(user.email, 'LevelUp', pending);
      const qr = await QRCode.toDataURL(otpauth);
      res.json({
        secret: pending,
        otpauth,
        qr,
        replacing: Boolean(user.totpEnabled),
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post('/admin/totp/setup/cancel', requireAuth, requireAdmin, async (req: AuthedRequest, res, next) => {
  try {
    await prisma.user.update({
      where: { id: req.auth!.sub },
      data: { totpPendingSecret: null },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/admin/totp/enable',
  requireAuth,
  requireAdmin,
  validateBody(z.object({ code: z.string().min(6).max(8) })),
  async (req: AuthedRequest, res, next) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
      if (!user?.totpPendingSecret) {
        throw new AppError(400, 'No pending authenticator setup. Start setup again.');
      }
      const valid = authenticator.check(req.body.code, user.totpPendingSecret);
      if (!valid) throw new AppError(400, 'Invalid code');

      const wasEnabled = user.totpEnabled;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          totpSecret: user.totpPendingSecret,
          totpPendingSecret: null,
          totpEnabled: true,
        },
      });
      await createNotification({
        schoolId: user.schoolId ?? (await getDefaultSchoolId()),
        targetType: 'user',
        targetId: user.id,
        type: 'security',
        title: wasEnabled ? 'Authenticator replaced' : 'Authenticator enabled',
        body: wasEnabled
          ? 'Your authenticator app was replaced successfully.'
          : 'Two-factor authentication is now active on your account.',
      });
      res.json({ ok: true, totpEnabled: true });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/admin/totp/disable',
  requireAuth,
  requireAdmin,
  validateBody(z.object({ code: z.string().min(6).max(8), password: z.string() })),
  async (req: AuthedRequest, res, next) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
      if (!user) throw new AppError(401, 'Unauthorized');
      if (!user.totpEnabled || !user.totpSecret) {
        throw new AppError(400, 'Authenticator is not enabled');
      }
      const ok = await bcrypt.compare(req.body.password, user.passwordHash);
      if (!ok) throw new AppError(401, 'Invalid credentials');
      if (!authenticator.check(req.body.code, user.totpSecret)) {
        throw new AppError(400, 'Invalid authenticator code');
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { totpEnabled: false, totpSecret: null, totpPendingSecret: null },
      });
      res.json({ ok: true, totpEnabled: false });
    } catch (err) {
      next(err);
    }
  },
);

