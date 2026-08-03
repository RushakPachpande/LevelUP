import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import ExcelJS from 'exceljs';
import { QuestionType, Difficulty, QuestionStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireAdmin } from '../../middleware/auth.js';
import { assessmentSlug, storage, subjectCodeSegment } from '../../lib/storage.js';
import { UPLOAD_LIMITS } from '../../lib/upload-limits.js';

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_LIMITS.questionImageBytes },
});
const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_LIMITS.importBytes },
});

export const questionsRouter = Router();

const questionSchema = z.object({
  gradeId: z.string().uuid(),
  subjectId: z.string().uuid(),
  assessmentId: z.string().uuid().optional(),
  type: z.nativeEnum(QuestionType),
  difficulty: z.nativeEnum(Difficulty).optional().default('medium'),
  content: z.record(z.unknown()),
  correctAnswer: z.unknown().optional().nullable(),
  explanation: z.string().optional().nullable(),
  tags: z.array(z.string()).optional().default([]),
  status: z.nativeEnum(QuestionStatus).optional().default('active'),
});

async function assertGradeSubjectContext(
  schoolId: string,
  gradeId: string,
  subjectId: string,
  assessmentId?: string,
) {
  const grade = await prisma.grade.findFirst({ where: { id: gradeId, schoolId, isActive: true } });
  if (!grade) throw new AppError(400, 'Invalid or inactive grade');
  const subject = await prisma.subject.findFirst({ where: { id: subjectId, schoolId, isActive: true } });
  if (!subject) throw new AppError(400, 'Invalid or inactive subject');
  if (assessmentId) {
    const assessment = await prisma.assessment.findFirst({
      where: { id: assessmentId, schoolId },
      include: { subjects: true },
    });
    if (!assessment) throw new AppError(404, 'Assessment not found');
    if (assessment.gradeId !== gradeId) {
      throw new AppError(400, 'Question grade must match the assessment grade');
    }
    if (!assessment.subjects.some((s) => s.subjectId === subjectId)) {
      throw new AppError(400, 'Subject is not a round on this assessment');
    }
  }
}

questionsRouter.get('/samples/csv', (_req, res) => {
  const csv = stringify(
    [
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'single_mcq',
        difficulty: 'easy',
        text: 'What is a noun?',
        options: 'A person|A verb|An adjective|An adverb',
        correctAnswer: 'A person',
      },
    ],
    { header: true },
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="questions-sample.csv"');
  res.send(csv);
});

questionsRouter.get('/samples/xlsx', async (_req, res, next) => {
  try {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Questions');
    ws.addRow(['gradeLevel', 'subjectCode', 'type', 'difficulty', 'text', 'options', 'correctAnswer']);
    ws.addRow([5, 'english', 'single_mcq', 'easy', 'What is a noun?', 'A person|A verb|An adjective|An adverb', 'A person']);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="questions-sample.xlsx"');
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

questionsRouter.use(requireAuth, requireAdmin);

questionsRouter.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const q = String(req.query.q ?? '').trim();
    const where = {
      schoolId,
      ...(req.query.gradeId ? { gradeId: String(req.query.gradeId) } : {}),
      ...(req.query.subjectId ? { subjectId: String(req.query.subjectId) } : {}),
      ...(req.query.type ? { type: String(req.query.type) as QuestionType } : {}),
      ...(req.query.status ? { status: String(req.query.status) as QuestionStatus } : {}),
      ...(q
        ? {
            content: {
              path: ['text'],
              string_contains: q,
              mode: 'insensitive' as const,
            },
          }
        : {}),
    };
    const [total, questions] = await Promise.all([
      prisma.question.count({ where }),
      prisma.question.findMany({
        where,
        include: { grade: true, subject: true },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    res.json({ questions, total, page, limit });
  } catch (err) {
    next(err);
  }
});

questionsRouter.post('/', validateBody(questionSchema), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const data = req.body as z.infer<typeof questionSchema>;
    const text = typeof data.content?.text === 'string' ? data.content.text.trim() : '';
    if (!text) throw new AppError(400, 'Question text is required');
    await assertGradeSubjectContext(schoolId, data.gradeId, data.subjectId, data.assessmentId);
    const { assessmentId: _assessmentId, ...createData } = data;
    const question = await prisma.question.create({
      data: {
        schoolId,
        gradeId: createData.gradeId,
        subjectId: createData.subjectId,
        type: createData.type,
        difficulty: createData.difficulty,
        content: createData.content as object,
        correctAnswer: createData.correctAnswer as object | undefined,
        explanation: createData.explanation ?? null,
        tags: createData.tags,
        status: createData.status,
        createdById: req.auth!.sub,
      },
      include: { grade: true, subject: true },
    });
    res.status(201).json({ question });
  } catch (err) {
    next(err);
  }
});

questionsRouter.patch('/:id', validateBody(questionSchema.partial()), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const existing = await prisma.question.findFirst({ where: { id: req.params.id, schoolId } });
    if (!existing) throw new AppError(404, 'Question not found');
    const body = req.body as z.infer<typeof questionSchema>;
    const gradeId = body.gradeId ?? existing.gradeId;
    const subjectId = body.subjectId ?? existing.subjectId;
    await assertGradeSubjectContext(schoolId, gradeId, subjectId, body.assessmentId);
    const { assessmentId: _assessmentId, ...patchData } = body;
    const question = await prisma.question.update({
      where: { id: existing.id },
      data: {
        ...patchData,
        content: patchData.content as object | undefined,
        correctAnswer: patchData.correctAnswer as object | undefined,
      },
      include: { grade: true, subject: true },
    });
    res.json({ question });
  } catch (err) {
    next(err);
  }
});

questionsRouter.delete('/:id', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const existing = await prisma.question.findFirst({ where: { id: req.params.id, schoolId } });
    if (!existing) throw new AppError(404, 'Question not found');
    await prisma.question.delete({ where: { id: existing.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

questionsRouter.post('/upload-image', imageUpload.single('file'), async (req: AuthedRequest, res, next) => {
  try {
    if (!req.file) throw new AppError(400, 'File required');
    const schoolId = req.auth!.schoolId!;
    const gradeId = String(req.body.gradeId ?? '');
    const assessmentId = String(req.body.assessmentId ?? '');
    const subjectId = String(req.body.subjectId ?? '');
    if (!gradeId || !assessmentId || !subjectId) {
      throw new AppError(400, 'gradeId, assessmentId, and subjectId are required for uploads');
    }

    const [grade, assessment, subject] = await Promise.all([
      prisma.grade.findFirst({ where: { id: gradeId, schoolId } }),
      prisma.assessment.findFirst({
        where: { id: assessmentId, schoolId },
        include: { subjects: true },
      }),
      prisma.subject.findFirst({ where: { id: subjectId, schoolId } }),
    ]);
    if (!grade) throw new AppError(400, 'Invalid grade');
    if (!assessment) throw new AppError(400, 'Invalid assessment');
    if (!subject) throw new AppError(400, 'Invalid subject');
    if (assessment.gradeId !== gradeId) {
      throw new AppError(400, 'Grade does not match assessment');
    }
    if (!assessment.subjects.some((s) => s.subjectId === subjectId)) {
      throw new AppError(400, 'Subject is not a round on this assessment');
    }

    const subdir = [
      'questions',
      `grade-${grade.level}`,
      assessmentSlug(assessment.name, assessment.id),
      subjectCodeSegment(subject.code),
    ].join('/');

    const saved = await storage.save(req.file.buffer, req.file.originalname, req.file.mimetype, {
      subdir,
    });
    res.json(saved);
  } catch (err) {
    next(err);
  }
});

questionsRouter.post('/import', importUpload.single('file'), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    if (!req.file) throw new AppError(400, 'File required');
    const grades = await prisma.grade.findMany({ where: { schoolId } });
    const subjects = await prisma.subject.findMany({ where: { schoolId } });
    const gradeByLevel = new Map(grades.map((g) => [g.level, g.id]));
    const subjectByCode = new Map(subjects.map((s) => [s.code, s.id]));

    type Row = {
      gradeLevel: number;
      subjectCode: string;
      type: string;
      difficulty?: string;
      text: string;
      options?: string;
      correctAnswer?: string;
    };
    let rows: Row[] = [];
    const name = req.file.originalname.toLowerCase();

    if (name.endsWith('.csv')) {
      rows = parse(req.file.buffer, { columns: true, skip_empty_lines: true, trim: true }).map((r: Record<string, string>) => ({
        gradeLevel: Number(r.gradeLevel),
        subjectCode: r.subjectCode,
        type: r.type,
        difficulty: r.difficulty || 'medium',
        text: r.text,
        options: r.options,
        correctAnswer: r.correctAnswer,
      }));
    } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.from(req.file.buffer));

      const ws = wb.worksheets[0];
      const header: string[] = [];
      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) {
          row.eachCell((cell, col) => {
            header[col] = String(cell.value);
          });
          return;
        }
        const obj: Record<string, string> = {};
        row.eachCell((cell, col) => {
          obj[header[col]] = String(cell.value ?? '');
        });
        rows.push({
          gradeLevel: Number(obj.gradeLevel),
          subjectCode: obj.subjectCode,
          type: obj.type,
          difficulty: obj.difficulty || 'medium',
          text: obj.text,
          options: obj.options,
          correctAnswer: obj.correctAnswer,
        });
      });
    } else {
      throw new AppError(400, 'Only CSV or Excel files are supported');
    }

    let created = 0;
    const errors: string[] = [];
    for (const [i, row] of rows.entries()) {
      try {
        const gradeId = gradeByLevel.get(row.gradeLevel);
        const subjectId = subjectByCode.get(row.subjectCode);
        if (!gradeId || !subjectId) throw new Error('Invalid grade or subject');
        const options = row.options ? row.options.split('|').map((o) => o.trim()).filter(Boolean) : [];
        await prisma.question.create({
          data: {
            schoolId,
            gradeId,
            subjectId,
            type: row.type as QuestionType,
            difficulty: (row.difficulty as Difficulty) || 'medium',
            content: { text: row.text, options },
            correctAnswer: row.correctAnswer ?? null,
            createdById: req.auth!.sub,
          },
        });
        created++;
      } catch (e) {
        errors.push(`Row ${i + 1}: ${(e as Error).message}`);
      }
    }
    res.json({ created, errors });
  } catch (err) {
    next(err);
  }
});
