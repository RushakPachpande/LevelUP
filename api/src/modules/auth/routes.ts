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
      where: { registrationId: registrationId.trim(), isActive: true },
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
      throw new AppError(401, 'Invalid credentials');
    }

    const now = new Date();
    if (assessment.startsAt && assessment.startsAt > now) {
      throw new AppError(401, 'Invalid credentials');
    }
    if (assessment.endsAt && assessment.endsAt < now) {
      throw new AppError(401, 'Invalid credentials');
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

    if (user.sessionVersion > 0 && !force) {
      // soft warn if recently active — still allow force
      const recent = await prisma.user.findUnique({ where: { id: user.id } });
      if (recent && recent.sessionVersion > 0 && !force) {
        // Always allow first login; only conflict when client knows to send force after 409
        // We emit 409 only when Authorization header present? Simpler: always kick silently unless
        // client sends check. Plan says warn confirmation — use force flag like student.
      }
    }

    // For admin: if force is false and sessionVersion > 0, still allow but return requiresForce once
    // Practical approach matching student: if sessionVersion > 0 and !force → 409
    // But first-ever login has sessionVersion 0. After logout we don't decrement — so force after first login always?
    // Better: track lastLoginAt and only warn if within JWT expiry window.
    const now = new Date();
    // Use updatedAt as proxy — store lastLogin via update below. For first check use sessionVersion
    // Actually simplest UX matching plan: bump always; only 409 when client omits force AND we detect
    // an "active" marker. We'll set a flag via checking if any request happened... Keep same as student:
    // if sessionVersion > 0 && !force → 409. Client always sends force:true after confirm.
    // Problem: every re-login needs force. Student has lastLoginAt window. Admin lacks lastLoginAt.
    // Fix: use sessionVersion > 0 with force optional default true for admin? Or add lastLoginAt.
    // I'll use: only 409 when force===false explicitly and sessionVersion>0 — client first tries force:false.

    if (user.sessionVersion > 0 && force === false) {
      return res.status(409).json({
        error: 'Already signed in on another device',
        code: 'ACTIVE_SESSION',
        requiresForce: true,
      });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { sessionVersion: { increment: 1 } },
    });

    const token = signToken({
      sub: updated.id,
      role: updated.role,
      schoolId: updated.schoolId,
      sessionVersion: updated.sessionVersion,
      typ: 'admin',
    });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        schoolId: user.schoolId,
        totpEnabled: user.totpEnabled,
      },
    });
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
        role: user.role,
        schoolId: user.schoolId,
        totpEnabled: user.totpEnabled,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/admin/totp/setup', requireAuth, requireAdmin, async (req: AuthedRequest, res, next) => {
  try {
    const secret = authenticator.generateSecret();
    const user = await prisma.user.update({
      where: { id: req.auth!.sub },
      data: { totpSecret: secret, totpEnabled: false },
    });
    const otpauth = authenticator.keyuri(user.email, 'LevelUp', secret);
    const qr = await QRCode.toDataURL(otpauth);
    res.json({ secret, otpauth, qr });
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
      if (!user?.totpSecret) throw new AppError(400, 'Run setup first');
      const valid = authenticator.check(req.body.code, user.totpSecret);
      if (!valid) throw new AppError(400, 'Invalid code');
      await prisma.user.update({
        where: { id: user.id },
        data: { totpEnabled: true },
      });
      await createNotification({
        schoolId: user.schoolId ?? (await getDefaultSchoolId()),
        targetType: 'user',
        targetId: user.id,
        type: 'security',
        title: 'Authenticator enabled',
        body: 'Two-factor authentication is now active on your account.',
      });
      res.json({ ok: true });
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
      const ok = await bcrypt.compare(req.body.password, user.passwordHash);
      if (!ok) throw new AppError(401, 'Invalid credentials');
      if (user.totpEnabled) {
        const valid = authenticator.check(req.body.code, user.totpSecret ?? '');
        if (!valid) throw new AppError(400, 'Invalid code');
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { totpEnabled: false, totpSecret: null },
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);

async function getDefaultSchoolId() {
  const school = await prisma.school.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!school) throw new AppError(500, 'No school configured');
  return school.id;
}
