import { NextFunction, Request, Response } from 'express';
import { verifyToken, JwtPayload, JwtRole } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { sessionStatus, touchSessionActivity } from '../lib/auth-sessions.js';

export type AuthedRequest = Request & {
  auth?: JwtPayload;
};

export async function requireAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new AppError(401, 'Unauthorized');
    }
    const token = header.slice(7);
    const payload = verifyToken(token);

    if (!payload.sid) {
      throw new AppError(401, 'Unauthorized', 'SESSION_INVALID');
    }

    const session = await prisma.authSession.findUnique({ where: { id: payload.sid } });
    if (!session) {
      throw new AppError(401, 'Session expired. Please sign in again.', 'SESSION_EXPIRED');
    }
    // Rotated refresh marks old row revoked+replaced; access JWT may still be valid until its short TTL.
    // True logout/revoke sets revokedAt without replacedById.
    const status = sessionStatus(session);
    if (status === 'REVOKED') {
      throw new AppError(401, 'Session ended. Please sign in again.', 'SESSION_REVOKED');
    }
    if (status === 'EXPIRED') {
      throw new AppError(401, 'Session expired. Please sign in again.', 'SESSION_EXPIRED');
    }

    if (payload.typ === 'student') {
      const student = await prisma.student.findUnique({ where: { id: payload.sub } });
      if (!student || !student.isActive) throw new AppError(401, 'Unauthorized');
      if (
        payload.sessionVersion != null &&
        student.sessionVersion !== payload.sessionVersion
      ) {
        throw new AppError(401, 'Session expired. Signed in elsewhere.', 'SESSION_KICKED');
      }
      if (session.studentId !== student.id) {
        throw new AppError(401, 'Unauthorized', 'SESSION_INVALID');
      }
    } else {
      const user = await prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user || !user.isActive) throw new AppError(401, 'Unauthorized');
      if (
        payload.sessionVersion != null &&
        user.sessionVersion !== payload.sessionVersion
      ) {
        throw new AppError(401, 'Session expired. Signed in elsewhere.', 'SESSION_KICKED');
      }
      if (session.userId !== user.id) {
        throw new AppError(401, 'Unauthorized', 'SESSION_INVALID');
      }
    }

    await touchSessionActivity(session);

    req.auth = payload;
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, 'Unauthorized'));
  }
}

export function requireRoles(...roles: JwtRole[]) {
  return (req: AuthedRequest, _res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return next(new AppError(403, 'Forbidden'));
    }
    next();
  };
}

export const requireAdmin = requireRoles('admin');
export const requireStaff = requireRoles('admin', 'master');
export const requireStudent = requireRoles('student');
