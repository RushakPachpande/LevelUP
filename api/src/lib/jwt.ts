import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export type JwtRole = 'student' | 'admin' | 'master';

export type JwtPayload = {
  sub: string;
  role: JwtRole;
  schoolId: string | null;
  sid: string;
  /** Used for single-session kick (student and admin). */
  sessionVersion?: number;
  typ: 'student' | 'admin';
};

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions);
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}
