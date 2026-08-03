import { Prisma } from '@prisma/client';
import { AppError } from './errors.js';

export function mapPrismaError(err: unknown): unknown {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    const fields = Array.isArray(err.meta?.target) ? (err.meta?.target as string[]) : [];
    if (fields.includes('label') || fields.some((f) => f.includes('label'))) {
      return new AppError(409, 'A grade with this label already exists', 'DUPLICATE');
    }
    if (fields.includes('level') || fields.some((f) => f.includes('level'))) {
      return new AppError(409, 'A grade with this level already exists', 'DUPLICATE');
    }
    if (fields.includes('code') || fields.some((f) => f.includes('code'))) {
      return new AppError(409, 'A subject with this code already exists', 'DUPLICATE');
    }
    if (fields.includes('registrationId') || fields.some((f) => f.includes('registration'))) {
      return new AppError(409, 'Registration ID already exists', 'DUPLICATE');
    }
    if (fields.includes('name') || fields.some((f) => f.includes('name'))) {
      return new AppError(409, 'A subject with this name already exists', 'DUPLICATE');
    }
    return new AppError(409, 'Duplicate value not allowed', 'DUPLICATE');
  }
  return err;
}
