import crypto from 'crypto';
import type { Response } from 'express';
import { prisma } from './prisma.js';

export const REFRESH_COOKIE = 'levelup_rt'; // legacy — cleared on set/logout
export const REFRESH_COOKIE_ADMIN = 'levelup_rt_admin';
export const REFRESH_COOKIE_STUDENT = 'levelup_rt_student';
export const TRUSTED_DEVICE_COOKIE = 'levelup_td';

export type RefreshAudience = 'admin' | 'student';

export function refreshCookieName(audience: RefreshAudience) {
  return audience === 'admin' ? REFRESH_COOKIE_ADMIN : REFRESH_COOKIE_STUDENT;
}

const REFRESH_ABS_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_IDLE_MS = 7 * 24 * 60 * 60 * 1000;
const TRUSTED_DEVICE_MS = 24 * 60 * 60 * 1000;

export function hashToken(raw: string) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function createOpaqueToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function parseBrowser(userAgent?: string | null) {
  const ua = userAgent || '';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Chrome\//i.test(ua)) return 'Chrome';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'Browser';
}

export function parseOs(userAgent?: string | null) {
  const ua = userAgent || '';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad/i.test(ua)) return 'iOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Unknown OS';
}

export function deviceLabel(userAgent?: string | null) {
  return `${parseBrowser(userAgent)} on ${parseOs(userAgent)}`;
}

export type SessionStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED';

type SessionStatusRow = {
  revokedAt: Date | null;
  replacedById?: string | null;
  expiresAt: Date;
  absoluteExpiresAt: Date;
};

/**
 * Rotation marks the old row revoked with `replacedById`; that is a superseded row,
 * not a user-visible revoke, so it reports the status of the lifetime it belongs to.
 */
export function sessionStatus(row: SessionStatusRow, now = new Date()): SessionStatus {
  if (row.revokedAt && !row.replacedById) return 'REVOKED';
  if (row.absoluteExpiresAt <= now || row.expiresAt <= now) return 'EXPIRED';
  return 'ACTIVE';
}

function cookieSecure() {
  return process.env.NODE_ENV === 'production';
}

export function setRefreshCookie(res: Response, rawToken: string, audience: RefreshAudience) {
  // Drop the pre-split shared cookie so student/admin sessions cannot cross apps on localhost.
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'lax',
    path: '/',
  });
  res.cookie(refreshCookieName(audience), rawToken, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'lax',
    path: '/',
    maxAge: REFRESH_ABS_MS,
  });
}

export function clearRefreshCookie(res: Response, audience?: RefreshAudience) {
  const opts = {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'lax' as const,
    path: '/',
  };
  res.clearCookie(REFRESH_COOKIE, opts);
  if (audience) {
    res.clearCookie(refreshCookieName(audience), opts);
  } else {
    res.clearCookie(REFRESH_COOKIE_ADMIN, opts);
    res.clearCookie(REFRESH_COOKIE_STUDENT, opts);
  }
}

export function readRefreshCookie(
  cookies: Record<string, string | undefined> | undefined,
  audience: RefreshAudience,
): string | undefined {
  if (!cookies) return undefined;
  return cookies[refreshCookieName(audience)] || undefined;
}

export function setTrustedDeviceCookie(res: Response, rawToken: string) {
  res.cookie(TRUSTED_DEVICE_COOKIE, rawToken, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'lax',
    path: '/',
    maxAge: TRUSTED_DEVICE_MS,
  });
}

export function clearTrustedDeviceCookie(res: Response) {
  res.clearCookie(TRUSTED_DEVICE_COOKIE, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'lax',
    path: '/',
  });
}

type CreateSessionInput = {
  userId?: string;
  studentId?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export async function createAuthSession(input: CreateSessionInput) {
  const rawRefresh = createOpaqueToken();
  const now = new Date();
  const session = await prisma.authSession.create({
    data: {
      userId: input.userId,
      studentId: input.studentId,
      familyId: crypto.randomUUID(),
      refreshTokenHash: hashToken(rawRefresh),
      expiresAt: new Date(now.getTime() + REFRESH_IDLE_MS),
      absoluteExpiresAt: new Date(now.getTime() + REFRESH_ABS_MS),
      lastUsedAt: now,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      browser: parseBrowser(input.userAgent),
      os: parseOs(input.userAgent),
      label: deviceLabel(input.userAgent),
    },
  });
  return { session, rawRefresh };
}

export async function revokeStudentSessions(studentId: string) {
  await prisma.authSession.updateMany({
    where: { studentId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeUserSessions(userId: string) {
  await prisma.authSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function hasActiveAuthSession(opts: { studentId?: string; userId?: string }) {
  const now = new Date();
  const count = await prisma.authSession.count({
    where: {
      ...(opts.studentId ? { studentId: opts.studentId } : {}),
      ...(opts.userId ? { userId: opts.userId } : {}),
      revokedAt: null,
      absoluteExpiresAt: { gt: now },
      expiresAt: { gt: now },
    },
  });
  return count > 0;
}

const ACTIVITY_TOUCH_MS = 60_000;

/** Refresh `lastUsedAt` at most once per minute so session activity stays useful without a write per request. */
export async function touchSessionActivity(session: { id: string; lastUsedAt: Date | null }) {
  const now = new Date();
  if (session.lastUsedAt && now.getTime() - session.lastUsedAt.getTime() < ACTIVITY_TOUCH_MS) {
    return;
  }
  await prisma.authSession.updateMany({
    where: { id: session.id, revokedAt: null },
    data: { lastUsedAt: now },
  });
}

export async function revokeSessionById(id: string) {
  await prisma.authSession.updateMany({
    where: { id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeFamily(familyId: string) {
  await prisma.authSession.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Rotate refresh token. Returns null on invalid; throws 'REUSE' on reuse detection. */
export async function rotateRefreshToken(rawRefresh: string) {
  const hash = hashToken(rawRefresh);
  const existing = await prisma.authSession.findUnique({ where: { refreshTokenHash: hash } });
  if (!existing) return null;

  // Rotated token presented again → reuse attack.
  if (existing.replacedById) {
    await revokeFamily(existing.familyId);
    throw new Error('REUSE');
  }

  // Logout / forced kick — not a reuse attack.
  if (existing.revokedAt) {
    return null;
  }

  const now = new Date();
  if (existing.absoluteExpiresAt <= now || existing.expiresAt <= now) {
    await revokeSessionById(existing.id);
    return null;
  }

  const rawNext = createOpaqueToken();
  const next = await prisma.authSession.create({
    data: {
      userId: existing.userId,
      studentId: existing.studentId,
      familyId: existing.familyId,
      refreshTokenHash: hashToken(rawNext),
      expiresAt: new Date(now.getTime() + REFRESH_IDLE_MS),
      absoluteExpiresAt: existing.absoluteExpiresAt,
      lastUsedAt: now,
      ipAddress: existing.ipAddress,
      userAgent: existing.userAgent,
      browser: existing.browser,
      os: existing.os,
      label: existing.label,
    },
  });

  await prisma.authSession.update({
    where: { id: existing.id },
    data: {
      replacedById: next.id,
      revokedAt: now,
    },
  });

  return { session: next, rawRefresh: rawNext };
}

export async function findValidTrustedDevice(userId: string, rawToken: string | undefined) {
  if (!rawToken) return null;
  const device = await prisma.trustedDevice.findUnique({
    where: { tokenHash: hashToken(rawToken) },
  });
  if (!device || device.userId !== userId) return null;
  if (device.revokedAt || device.expiresAt <= new Date()) return null;
  return device;
}

export async function createTrustedDevice(opts: {
  userId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const raw = createOpaqueToken();
  const now = new Date();
  const device = await prisma.trustedDevice.create({
    data: {
      userId: opts.userId,
      tokenHash: hashToken(raw),
      label: deviceLabel(opts.userAgent),
      userAgent: opts.userAgent ?? null,
      ipAddress: opts.ipAddress ?? null,
      expiresAt: new Date(now.getTime() + TRUSTED_DEVICE_MS),
      lastUsedAt: now,
    },
  });
  return { device, rawToken: raw };
}
