import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import ExcelJS from 'exceljs';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireAdmin } from '../../middleware/auth.js';
import { verifyAdminPassword } from '../../lib/verify-admin-password.js';
import { excelCellToString } from '../../lib/excel-cell.js';

import { UPLOAD_LIMITS } from '../../lib/upload-limits.js';
import {
  REG_ID_HINT,
  REG_ID_PATTERN,
  isValidRegistrationId,
  normalizeRegistrationId,
} from '../../lib/registration-id.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: UPLOAD_LIMITS.importBytes } });

export const studentsRouter = Router();

const registrationIdSchema = z
  .string()
  .trim()
  .min(1, 'Registration ID is required')
  .max(25, 'Registration ID must be at most 25 characters')
  .regex(REG_ID_PATTERN, REG_ID_HINT);

function normalizeSchoolName(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

const studentSchema = z.object({
  registrationId: registrationIdSchema,
  name: z.string().min(1),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  schoolName: z.string().trim().max(200).optional().nullable(),
  gradeId: z.string().uuid(),
  isActive: z.boolean().optional().default(true),
});

const bulkIdsSchema = z
  .array(z.string().uuid())
  .min(1, 'Select at least one student')
  .max(500, 'You can only update 500 students at a time');

async function assertStudentIdsInSchool(schoolId: string, ids: string[]): Promise<string[]> {
  const uniqueIds = [...new Set(ids)];
  const found = await prisma.student.findMany({
    where: { schoolId, id: { in: uniqueIds } },
    select: { id: true },
  });
  if (found.length !== uniqueIds.length) {
    throw new AppError(400, 'One or more students were not found');
  }
  return uniqueIds;
}

async function deleteStudentsWithAttempts(schoolId: string, ids: string[]): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.subjectAttempt.deleteMany({
      where: { schoolId, studentId: { in: ids } },
    });
    const deleted = await tx.student.deleteMany({
      where: { schoolId, id: { in: ids } },
    });
    return deleted.count;
  });
}

function buildStudentListWhere(
  schoolId: string,
  query: { q?: string; gradeId?: string; schoolName?: string },
) {
  const q = String(query.q ?? '').trim();
  const gradeId = query.gradeId ? String(query.gradeId) : undefined;
  const schoolName = query.schoolName ? String(query.schoolName).trim() : undefined;
  return {
    schoolId,
    ...(gradeId ? { gradeId } : {}),
    ...(schoolName ? { schoolName } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' as const } },
            { registrationId: { contains: q, mode: 'insensitive' as const } },
            { email: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  };
}

const destructiveActionSchema = z.object({
  password: z.string().min(1, 'Password is required'),
  confirm: z.literal(true),
});

studentsRouter.get('/samples/csv', (_req, res) => {
  const csv = stringify(
    [
      {
        registrationId: 'REG1001',
        name: 'Demo Student',
        email: 'demo@school.edu',
        phone: '9999999999',
        schoolName: 'Demo High School',
        gradeLevel: 5,
      },
    ],
    { header: true },
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="students-sample.csv"');
  res.send(csv);
});

studentsRouter.get('/samples/xlsx', async (_req, res, next) => {
  try {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Students');
    ws.columns = [
      { header: 'registrationId', key: 'registrationId', width: 16 },
      { header: 'name', key: 'name', width: 24 },
      { header: 'email', key: 'email', width: 28 },
      { header: 'phone', key: 'phone', width: 14 },
      { header: 'schoolName', key: 'schoolName', width: 24 },
      { header: 'gradeLevel', key: 'gradeLevel', width: 12 },
    ];
    ws.addRow({
      registrationId: 'REG1001',
      name: 'Demo Student',
      email: 'demo@school.edu',
      phone: '9999999999',
      schoolName: 'Demo High School',
      gradeLevel: 5,
    });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="students-sample.xlsx"');
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

studentsRouter.use(requireAuth, requireAdmin);

studentsRouter.get('/school-names', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const rows = await prisma.student.findMany({
      where: {
        schoolId,
        schoolName: { not: null },
      },
      select: { schoolName: true },
      distinct: ['schoolName'],
      orderBy: { schoolName: 'asc' },
    });
    const schoolNames = rows
      .map((r) => r.schoolName)
      .filter((name): name is string => !!name && name.trim().length > 0);
    res.json({ schoolNames });
  } catch (err) {
    next(err);
  }
});

studentsRouter.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const where = buildStudentListWhere(schoolId, {
      q: String(req.query.q ?? ''),
      gradeId: req.query.gradeId ? String(req.query.gradeId) : undefined,
      schoolName: req.query.schoolName ? String(req.query.schoolName) : undefined,
    });
    const [total, students] = await Promise.all([
      prisma.student.count({ where }),
      prisma.student.findMany({
        where,
        include: { grade: true },
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    res.json({ students, total, page, limit });
  } catch (err) {
    next(err);
  }
});

studentsRouter.get('/ids', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const where = buildStudentListWhere(schoolId, {
      q: String(req.query.q ?? ''),
      gradeId: req.query.gradeId ? String(req.query.gradeId) : undefined,
      schoolName: req.query.schoolName ? String(req.query.schoolName) : undefined,
    });
    const total = await prisma.student.count({ where });
    const cap = 500;
    const rows = await prisma.student.findMany({
      where,
      select: { id: true },
      orderBy: { name: 'asc' },
      take: cap,
    });
    res.json({
      ids: rows.map((r) => r.id),
      total,
      capped: total > cap,
      cap,
    });
  } catch (err) {
    next(err);
  }
});

studentsRouter.post('/', validateBody(studentSchema), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const data = req.body as z.infer<typeof studentSchema>;
    const grade = await prisma.grade.findFirst({ where: { id: data.gradeId, schoolId } });
    if (!grade) throw new AppError(400, 'Invalid grade');
    const student = await prisma.student.create({
      data: {
        schoolId,
        registrationId: normalizeRegistrationId(data.registrationId),
        name: data.name.trim(),
        email: data.email ?? null,
        phone: data.phone ?? null,
        schoolName: normalizeSchoolName(data.schoolName),
        gradeId: data.gradeId,
        isActive: data.isActive,
      },
      include: { grade: true },
    });
    res.status(201).json({ student });
  } catch (err) {
    next(err);
  }
});

const bulkUpdateSchema = z
  .object({
    ids: bulkIdsSchema,
    password: z.string().min(1, 'Password is required'),
    confirm: z.literal(true),
    gradeId: z.string().uuid().optional(),
    schoolName: z.string().trim().max(200).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (body) => body.gradeId !== undefined || body.schoolName !== undefined || body.isActive !== undefined,
    { message: 'Choose at least one field to update' },
  );

studentsRouter.post('/bulk-update', validateBody(bulkUpdateSchema), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const body = req.body as z.infer<typeof bulkUpdateSchema>;
    await verifyAdminPassword(req, body.password);
    const ids = await assertStudentIdsInSchool(schoolId, body.ids);

    if (body.gradeId !== undefined) {
      const grade = await prisma.grade.findFirst({ where: { id: body.gradeId, schoolId } });
      if (!grade) throw new AppError(400, 'Invalid grade');
    }

    const result = await prisma.student.updateMany({
      where: { schoolId, id: { in: ids } },
      data: {
        ...(body.gradeId !== undefined ? { gradeId: body.gradeId } : {}),
        ...(body.schoolName !== undefined ? { schoolName: normalizeSchoolName(body.schoolName) } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
    });
    res.json({ updated: result.count });
  } catch (err) {
    next(err);
  }
});

const bulkRemoveSchema = z.object({
  ids: bulkIdsSchema,
  password: z.string().min(1, 'Password is required'),
  confirm: z.literal(true),
  mode: z.enum(['deactivate', 'delete']),
});

studentsRouter.post('/bulk-remove', validateBody(bulkRemoveSchema), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const body = req.body as z.infer<typeof bulkRemoveSchema>;
    await verifyAdminPassword(req, body.password);
    const ids = await assertStudentIdsInSchool(schoolId, body.ids);

    if (body.mode === 'deactivate') {
      const result = await prisma.student.updateMany({
        where: { schoolId, id: { in: ids } },
        data: { isActive: false },
      });
      res.json({ mode: body.mode, affected: result.count });
      return;
    }

    const affected = await deleteStudentsWithAttempts(schoolId, ids);
    res.json({ mode: body.mode, affected });
  } catch (err) {
    next(err);
  }
});

const studentPatchSchema = studentSchema.partial().extend({
  password: z.string().optional(),
});

studentsRouter.patch('/:id', validateBody(studentPatchSchema), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const existing = await prisma.student.findFirst({ where: { id: req.params.id, schoolId } });
    if (!existing) throw new AppError(404, 'Student not found');
    const body = req.body as z.infer<typeof studentPatchSchema>;
    if (body.isActive === false && existing.isActive) {
      if (!body.password) throw new AppError(400, 'Password is required to deactivate a student');
      await verifyAdminPassword(req, body.password);
    }
    const { password: _password, ...patchFields } = body;
    const student = await prisma.student.update({
      where: { id: existing.id },
      data: {
        ...(patchFields.registrationId !== undefined
          ? { registrationId: normalizeRegistrationId(patchFields.registrationId) }
          : {}),
        ...(patchFields.name !== undefined ? { name: patchFields.name.trim() } : {}),
        ...(patchFields.email !== undefined ? { email: patchFields.email } : {}),
        ...(patchFields.phone !== undefined ? { phone: patchFields.phone } : {}),
        ...(patchFields.schoolName !== undefined
          ? { schoolName: normalizeSchoolName(patchFields.schoolName) }
          : {}),
        ...(patchFields.gradeId !== undefined ? { gradeId: patchFields.gradeId } : {}),
        ...(patchFields.isActive !== undefined ? { isActive: patchFields.isActive } : {}),
      },
      include: { grade: true },
    });
    res.json({ student });
  } catch (err) {
    next(err);
  }
});

studentsRouter.delete(
  '/:id',
  validateBody(destructiveActionSchema),
  async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const existing = await prisma.student.findFirst({ where: { id: req.params.id, schoolId } });
    if (!existing) throw new AppError(404, 'Student not found');
    await verifyAdminPassword(req, req.body.password);
    await deleteStudentsWithAttempts(schoolId, [existing.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

studentsRouter.post('/import', upload.single('file'), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    if (!req.file) throw new AppError(400, 'File required');
    const grades = await prisma.grade.findMany({ where: { schoolId } });
    const gradeByLevel = new Map(grades.map((g) => [g.level, g.id]));

    type Row = {
      registrationId: string;
      name: string;
      email?: string;
      phone?: string;
      schoolName?: string;
      gradeLevel: number;
    };
    let rows: Row[] = [];
    const name = req.file.originalname.toLowerCase();

    if (name.endsWith('.csv')) {
      rows = parse(req.file.buffer, { columns: true, skip_empty_lines: true, trim: true }).map((r: Record<string, string>) => ({
        registrationId: r.registrationId,
        name: r.name,
        email: r.email || undefined,
        phone: r.phone || undefined,
        schoolName: r.schoolName || undefined,
        gradeLevel: Number(r.gradeLevel),
      }));
    } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.from(req.file.buffer) as unknown as Parameters<typeof wb.xlsx.load>[0]);

      const ws = wb.worksheets[0];
      const header: string[] = [];
      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) {
          row.eachCell((cell, col) => {
            header[col] = excelCellToString(cell.value);
          });
          return;
        }
        const obj: Record<string, string> = {};
        row.eachCell((cell, col) => {
          obj[header[col]] = excelCellToString(cell.value);
        });
        rows.push({
          registrationId: obj.registrationId,
          name: obj.name,
          email: obj.email || undefined,
          phone: obj.phone || undefined,
          schoolName: obj.schoolName || undefined,
          gradeLevel: Number(obj.gradeLevel),
        });
      });
    } else {
      throw new AppError(400, 'Only CSV or Excel files are supported');
    }

    let created = 0;
    let updated = 0;
    const errors: string[] = [];

    for (const [i, row] of rows.entries()) {
      try {
        const registrationId = normalizeRegistrationId(row.registrationId ?? '');
        if (!isValidRegistrationId(registrationId)) throw new Error(REG_ID_HINT);
        const gradeId = gradeByLevel.get(row.gradeLevel);
        if (!gradeId) throw new Error(`Unknown gradeLevel ${row.gradeLevel}`);
        const schoolName = normalizeSchoolName(row.schoolName);
        const existing = await prisma.student.findFirst({
          where: { schoolId, registrationId },
        });
        if (existing) {
          await prisma.student.update({
            where: { id: existing.id },
            data: {
              name: row.name,
              email: row.email ?? null,
              phone: row.phone ?? null,
              schoolName,
              gradeId,
            },
          });
          updated++;
        } else {
          await prisma.student.create({
            data: {
              schoolId,
              registrationId,
              name: row.name,
              email: row.email ?? null,
              phone: row.phone ?? null,
              schoolName,
              gradeId,
            },
          });
          created++;
        }
      } catch (e) {
        errors.push(`Row ${i + 1}: ${(e as Error).message}`);
      }
    }

    res.json({ created, updated, errors });
  } catch (err) {
    next(err);
  }
});
