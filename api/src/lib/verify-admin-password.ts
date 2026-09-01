import bcrypt from 'bcryptjs';
import { prisma } from './prisma.js';
import { AppError } from './errors.js';
import type { AuthedRequest } from '../middleware/auth.js';

export async function verifyAdminPassword(req: AuthedRequest, password: string): Promise<void> {
  const schoolId = req.auth!.schoolId!;
  const user = await prisma.user.findFirst({
    where: { id: req.auth!.sub, schoolId, isActive: true },
  });
  if (!user) throw new AppError(401, 'Unauthorized');
  const passwordOk = await bcrypt.compare(password, user.passwordHash);
  if (!passwordOk) throw new AppError(403, 'Invalid password');
}
