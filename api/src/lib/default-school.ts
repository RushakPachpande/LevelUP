import { prisma } from './prisma.js';
import { AppError } from './errors.js';

export async function getDefaultSchoolId() {
  const school = await prisma.school.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!school) throw new AppError(500, 'No school configured');
  return school.id;
}
