import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { mapPrismaError } from './prisma-errors.js';
import { UPLOAD_LIMITS, formatMb } from './upload-limits.js';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

function multerLimitMessage(err: multer.MulterError) {
  if (err.code !== 'LIMIT_FILE_SIZE') {
    return err.message || 'Upload failed';
  }
  const max = Math.max(
    UPLOAD_LIMITS.avatarBytes,
    UPLOAD_LIMITS.questionImageBytes,
    UPLOAD_LIMITS.importBytes,
  );
  return `File too large. Maximum allowed size is ${formatMb(max)} depending on upload type (avatars ${formatMb(UPLOAD_LIMITS.avatarBytes)}, question images ${formatMb(UPLOAD_LIMITS.questionImageBytes)}, imports ${formatMb(UPLOAD_LIMITS.importBytes)}).`;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message, code: err.code });
  }
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: multerLimitMessage(err), code: err.code });
  }
  if (err instanceof Error && err.message === 'Only image uploads are allowed') {
    return res.status(400).json({ error: err.message, code: 'INVALID_FILE_TYPE' });
  }

  const mapped = mapPrismaError(err);
  if (mapped instanceof AppError) {
    return res.status(mapped.statusCode).json({ error: mapped.message, code: mapped.code });
  }
  if (mapped instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: mapped.flatten(),
    });
  }
  console.error(mapped);
  return res.status(500).json({ error: 'Internal server error' });
}
