import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { prisma } from '../../lib/prisma.js';
import { signToken, type JwtRole } from '../../lib/jwt.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireStaff } from '../../middleware/auth.js';
import { createNotification } from '../../lib/notifications.js';
import { getDefaultSchoolId } from '../../lib/default-school.js';
import {
  TRUSTED_DEVICE_COOKIE,
  clearRefreshCookie,
  clearTrustedDeviceCookie,
  createAuthSession,
  createTrustedDevice,
  findValidTrustedDevice,
  hasActiveAuthSession,
  parseBrowser,
  parseOs,
  readRefreshCookie,
  revokeFamily,
  revokeSessionById,
  revokeStudentSessions,
  revokeUserSessions,
  rotateRefreshToken,
  sessionStatus,
  setRefreshCookie,
  setTrustedDeviceCookie,
  type RefreshAudience,
} from '../../lib/auth-sessions.js';
import { listActiveAssessmentsForStudent } from '../../lib/assessment-access.js';
import {
  discardAllIncompleteAttemptsForStudent,
  studentHasIncompleteAttempt,
} from '../../lib/attempt-lifecycle.js';

const studentLoginSchema = z.object({
  registrationId: z.string().min(1),
  force: z.boolean().optional().default(false),
});

const adminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
  rememberDevice: z.boolean().optional().default(false),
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

    const { assessments } = await listActiveAssessmentsForStudent(student.id);
    if (assessments.length === 0) {
      throw new AppError(
        403,
        'No assessment is available for your grade right now.',
        'NO_ASSESSMENT',
      );
    }

    const now = new Date();
    const hasActiveSession = await hasActiveAuthSession({ studentId: student.id });
    const assessmentInProgress = await studentHasIncompleteAttempt(student.id);

    if (hasActiveSession && !force) {
      if (assessmentInProgress) {
        return res.status(409).json({
          error: 'An assessment is in progress in another session',
          code: 'ACTIVE_ASSESSMENT',
          requiresForce: true,
          assessmentInProgress: true,
        });
      }
      return res.status(409).json({
        error: 'Already signed in on another device',
        code: 'ACTIVE_SESSION',
        requiresForce: true,
        assessmentInProgress: false,
      });
    }

    await revokeStudentSessions(student.id);

    if (force && assessmentInProgress) {
      await discardAllIncompleteAttemptsForStudent(student.id);
    }

    const updated = await prisma.student.update({
      where: { id: student.id },
      data: {
        sessionVersion: { increment: 1 },
        lastLoginAt: now,
        lastActivityAt: now,
      },
    });

    const ua = req.get('user-agent');
    const { session, rawRefresh } = await createAuthSession({
      studentId: updated.id,
      ipAddress: req.ip,
      userAgent: ua,
    });

    const token = signToken({
      sub: updated.id,
      role: 'student',
      schoolId: updated.schoolId,
      sid: session.id,
      sessionVersion: updated.sessionVersion,
      typ: 'student',
    });

    setRefreshCookie(res, rawRefresh, 'student');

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
    const { email, password, totpCode, rememberDevice, force } = req.body as z.infer<
      typeof adminLoginSchema
    >;
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.isActive) throw new AppError(401, 'Invalid credentials');

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new AppError(401, 'Invalid credentials');

    let totpVerified = false;
    if (user.totpEnabled) {
      const tdRaw = req.cookies?.[TRUSTED_DEVICE_COOKIE] as string | undefined;
      const trusted = await findValidTrustedDevice(user.id, tdRaw);
      if (trusted) {
        await prisma.trustedDevice.update({
          where: { id: trusted.id },
          data: { lastUsedAt: new Date() },
        });
      } else {
        if (!totpCode) {
          return res.status(401).json({ error: 'TOTP required', code: 'TOTP_REQUIRED' });
        }
        const valid = authenticator.check(totpCode, user.totpSecret ?? '');
        if (!valid) throw new AppError(401, 'Invalid authenticator code');
        totpVerified = true;
      }
    }

    const hasActiveSession = await hasActiveAuthSession({ userId: user.id });
    if (hasActiveSession && !force) {
      return res.status(409).json({
        error: 'Already signed in on another device',
        code: 'ACTIVE_SESSION',
        requiresForce: true,
      });
    }

    const now = new Date();
    const schoolId = user.schoolId ?? (await getDefaultSchoolId());

    await revokeUserSessions(user.id);

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        schoolId: user.schoolId ?? schoolId,
        lastLoginAt: now,
        sessionVersion: { increment: 1 },
      },
    });

    const ua = req.get('user-agent');
    const { session, rawRefresh } = await createAuthSession({
      userId: updated.id,
      ipAddress: req.ip,
      userAgent: ua,
    });

    const role = updated.role as JwtRole;
    const token = signToken({
      sub: updated.id,
      role,
      schoolId: updated.schoolId ?? schoolId,
      sid: session.id,
      sessionVersion: updated.sessionVersion,
      typ: 'admin',
    });

    setRefreshCookie(res, rawRefresh, 'admin');

    if (rememberDevice && totpVerified) {
      const { rawToken } = await createTrustedDevice({
        userId: updated.id,
        ipAddress: req.ip,
        userAgent: ua,
      });
      setTrustedDeviceCookie(res, rawToken);
    }

    res.json({
      token,
      user: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role,
        schoolId: updated.schoolId ?? schoolId,
        avatarUrl: updated.avatarUrl,
        totpEnabled: updated.totpEnabled,
      },
    });
  } catch (err) {
    next(err);
  }
});

const refreshSchema = z.object({
  /** Which frontend is refreshing — isolates cookies across localhost ports / shared hosts. */
  audience: z.enum(['admin', 'student']),
});

authRouter.post('/refresh', validateBody(refreshSchema), async (req, res, next) => {
  try {
    const { audience } = req.body as z.infer<typeof refreshSchema>;
    const raw = readRefreshCookie(req.cookies as Record<string, string | undefined>, audience);
    if (!raw) {
      // Anonymous boot probe — not an error; avoid red 401 noise in the browser console.
      return res.status(204).end();
    }

    let rotated: Awaited<ReturnType<typeof rotateRefreshToken>>;
    try {
      rotated = await rotateRefreshToken(raw);
    } catch (e) {
      if (e instanceof Error && e.message === 'REUSE') {
        clearRefreshCookie(res, audience);
        throw new AppError(401, 'Session compromised. Please sign in again.', 'REFRESH_REUSE');
      }
      throw e;
    }

    if (!rotated) {
      clearRefreshCookie(res, audience);
      throw new AppError(401, 'Session expired. Please sign in again.', 'REFRESH_EXPIRED');
    }

    const { session, rawRefresh } = rotated;

    // Reject cross-app cookie use (e.g. leftover student session hitting admin refresh).
    if (audience === 'admin' && !session.userId) {
      clearRefreshCookie(res, audience);
      return res.status(204).end();
    }
    if (audience === 'student' && !session.studentId) {
      clearRefreshCookie(res, audience);
      return res.status(204).end();
    }

    setRefreshCookie(res, rawRefresh, audience);

    if (session.userId) {
      const user = await prisma.user.findUnique({ where: { id: session.userId } });
      if (!user || !user.isActive) {
        await revokeFamily(session.familyId);
        clearRefreshCookie(res, audience);
        throw new AppError(401, 'Unauthorized');
      }
      const schoolId = user.schoolId ?? (await getDefaultSchoolId());
      const role = user.role as JwtRole;
      const token = signToken({
        sub: user.id,
        role,
        schoolId,
        sid: session.id,
        sessionVersion: user.sessionVersion,
        typ: 'admin',
      });
      return res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role,
          schoolId,
          avatarUrl: user.avatarUrl,
          totpEnabled: user.totpEnabled,
        },
      });
    }

    if (session.studentId) {
      const student = await prisma.student.findUnique({
        where: { id: session.studentId },
        include: { grade: true, school: true },
      });
      if (!student || !student.isActive) {
        await revokeFamily(session.familyId);
        clearRefreshCookie(res, audience);
        throw new AppError(401, 'Unauthorized');
      }
      const token = signToken({
        sub: student.id,
        role: 'student',
        schoolId: student.schoolId,
        sid: session.id,
        sessionVersion: student.sessionVersion,
        typ: 'student',
      });
      return res.json({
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
    }

    clearRefreshCookie(res, audience);
    throw new AppError(401, 'Unauthorized');
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const audience: RefreshAudience = req.auth!.typ === 'student' ? 'student' : 'admin';
    if (req.auth!.sid) {
      await revokeSessionById(req.auth!.sid);
    }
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
    clearRefreshCookie(res, audience);
    // Trusted device cookie intentionally kept so MFA can be skipped within 24h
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
        role: user.role as JwtRole,
        schoolId: user.schoolId,
        avatarUrl: user.avatarUrl,
        totpEnabled: user.totpEnabled,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/sessions', requireAuth, requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    const currentRow = await prisma.authSession.findUnique({ where: { id: req.auth!.sid } });
    const currentFamilyId = currentRow?.familyId;
    const sessions = await prisma.authSession.findMany({
      where: {
        userId: req.auth!.sub,
        revokedAt: null,
        absoluteExpiresAt: { gt: new Date() },
        replacedById: null,
      },
      orderBy: { lastUsedAt: 'desc' },
      select: {
        id: true,
        userId: true,
        familyId: true,
        label: true,
        browser: true,
        os: true,
        ipAddress: true,
        userAgent: true,
        lastUsedAt: true,
        createdAt: true,
        expiresAt: true,
        revokedAt: true,
        replacedById: true,
        absoluteExpiresAt: true,
      },
    });
    res.json({
      sessions: sessions.map(({ familyId, revokedAt, replacedById, expiresAt, ...s }) => ({
        ...s,
        role: req.auth!.role,
        browser: s.browser ?? parseBrowser(s.userAgent),
        os: s.os ?? parseOs(s.userAgent),
        loginTime: s.createdAt,
        lastActivity: s.lastUsedAt,
        status: sessionStatus({
          revokedAt,
          replacedById,
          expiresAt,
          absoluteExpiresAt: s.absoluteExpiresAt,
        }),
        current: Boolean(currentFamilyId && familyId === currentFamilyId),
      })),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/sessions/:id', requireAuth, requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    const session = await prisma.authSession.findFirst({
      where: { id: req.params.id, userId: req.auth!.sub },
    });
    if (!session) throw new AppError(404, 'Session not found');
    await revokeSessionById(session.id);
    if (session.id === req.auth!.sid) {
      clearRefreshCookie(res, 'admin');
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/sessions', requireAuth, requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    await prisma.authSession.updateMany({
      where: {
        userId: req.auth!.sub,
        revokedAt: null,
        id: { not: req.auth!.sid },
      },
      data: { revokedAt: new Date() },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/trusted-devices', requireAuth, requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    const devices = await prisma.trustedDevice.findMany({
      where: {
        userId: req.auth!.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastUsedAt: 'desc' },
      select: {
        id: true,
        label: true,
        ipAddress: true,
        userAgent: true,
        expiresAt: true,
        lastUsedAt: true,
        createdAt: true,
      },
    });
    const currentHash = req.cookies?.[TRUSTED_DEVICE_COOKIE]
      ? (await findValidTrustedDevice(req.auth!.sub, req.cookies[TRUSTED_DEVICE_COOKIE] as string))?.id
      : null;
    res.json({
      devices: devices.map((d) => ({
        ...d,
        current: d.id === currentHash,
      })),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.delete(
  '/trusted-devices/:id',
  requireAuth,
  requireStaff,
  async (req: AuthedRequest, res, next) => {
    try {
      const device = await prisma.trustedDevice.findFirst({
        where: { id: req.params.id, userId: req.auth!.sub },
      });
      if (!device) throw new AppError(404, 'Trusted device not found');
      await prisma.trustedDevice.update({
        where: { id: device.id },
        data: { revokedAt: new Date() },
      });
      const current = await findValidTrustedDevice(
        req.auth!.sub,
        req.cookies?.[TRUSTED_DEVICE_COOKIE] as string | undefined,
      );
      if (current?.id === device.id) {
        clearTrustedDeviceCookie(res);
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.delete('/trusted-devices', requireAuth, requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    await prisma.trustedDevice.updateMany({
      where: { userId: req.auth!.sub, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    clearTrustedDeviceCookie(res);
    res.json({ ok: true });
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
  requireStaff,
  validateBody(totpSetupSchema),
  async (req: AuthedRequest, res, next) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
      if (!user) throw new AppError(401, 'Unauthorized');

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

authRouter.post('/admin/totp/setup/cancel', requireAuth, requireStaff, async (req: AuthedRequest, res, next) => {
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
  requireStaff,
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
  requireStaff,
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
      await prisma.trustedDevice.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      clearTrustedDeviceCookie(res);
      res.json({ ok: true, totpEnabled: false });
    } catch (err) {
      next(err);
    }
  },
);
