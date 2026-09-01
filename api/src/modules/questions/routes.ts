import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import ExcelJS from 'exceljs';
import { QuestionType, QuestionStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireStaff } from '../../middleware/auth.js';
import { assessmentSlug, storage, subjectCodeSegment } from '../../lib/storage.js';
import { UPLOAD_LIMITS } from '../../lib/upload-limits.js';
import { assertComprehensionQuestion, assertPassageBody } from '../../lib/passage.js';
import { excelCellToString, isInvalidImportText } from '../../lib/excel-cell.js';
import { assessmentPassageScope, assessmentQuestionScope } from '../../lib/question-scope.js';
import { verifyAdminPassword } from '../../lib/verify-admin-password.js';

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
  content: z.record(z.unknown()),
  correctAnswer: z.unknown().optional().nullable(),
  explanation: z.string().optional().nullable(),
  tags: z.array(z.string()).optional().default([]),
  status: z.nativeEnum(QuestionStatus).optional().default('active'),
  passageId: z.string().uuid().nullable().optional(),
  sortOrder: z.number().int().optional(),
  passage: z
    .object({
      title: z.string().max(200).nullable().optional(),
      body: z.string(),
    })
    .optional(),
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

async function resolvePassageId(params: {
  schoolId: string;
  gradeId: string;
  subjectId: string;
  assessmentId?: string | null;
  type: QuestionType;
  passageId?: string | null;
  passage?: { title?: string | null; body: string };
}): Promise<string | null> {
  if (params.type !== 'comprehension_mcq') {
    return null;
  }
  const scope = assessmentPassageScope(params.assessmentId ?? undefined);
  if (params.passageId) {
    const existing = await prisma.passage.findFirst({
      where: {
        id: params.passageId,
        schoolId: params.schoolId,
        gradeId: params.gradeId,
        subjectId: params.subjectId,
        ...(scope ?? {}),
      },
    });
    if (!existing) throw new AppError(400, 'Passage not found for this grade and subject');
    if (params.passage?.body) {
      const body = assertPassageBody(params.passage.body);
      await prisma.passage.update({
        where: { id: existing.id },
        data: { body, title: params.passage.title?.trim() || existing.title },
      });
    }
    return existing.id;
  }
  if (!params.passage?.body) {
    throw new AppError(400, 'Provide a passage or choose an existing one');
  }
  const body = assertPassageBody(params.passage.body);
  const created = await prisma.passage.create({
    data: {
      schoolId: params.schoolId,
      gradeId: params.gradeId,
      subjectId: params.subjectId,
      assessmentId: params.assessmentId ?? null,
      title: params.passage.title?.trim() || null,
      body,
    },
  });
  return created.id;
}

async function nextSortOrder(passageId: string | null): Promise<number> {
  if (!passageId) return 0;
  const agg = await prisma.question.aggregate({
    where: { passageId },
    _max: { sortOrder: true },
  });
  return (agg._max.sortOrder ?? -1) + 1;
}

const QUESTION_TYPE_VALUES = Object.values(QuestionType);
const OPTION_IDS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
const SAMPLE_HEADERS = [
  'gradeLevel',
  'subjectCode',
  'type',
  'text',
  'option1',
  'option2',
  'option3',
  'option4',
  'option5',
  'option6',
  'correctAnswer',
  'stemImageUrl',
  'passageTitle',
  'passageBody',
] as const;

type ImportRow = {
  gradeLevel: number;
  subjectCode: string;
  type: string;
  text: string;
  option1?: string;
  option2?: string;
  option3?: string;
  option4?: string;
  option5?: string;
  option6?: string;
  /** Legacy pipe-separated options column */
  options?: string;
  correctAnswer?: string;
  stemImageUrl?: string;
  passageTitle?: string;
  passageBody?: string;
};

function cellStr(value: unknown): string {
  return excelCellToString(value);
}

function collectOptions(row: ImportRow): string[] {
  const fromCols = [row.option1, row.option2, row.option3, row.option4, row.option5, row.option6]
    .map((o) => (o ?? '').trim())
    .filter(Boolean);
  if (fromCols.length) return fromCols;
  if (row.options) {
    return row.options
      .split('|')
      .map((o) => o.trim())
      .filter(Boolean);
  }
  return [];
}

function parsePipeList(value: string): string[] {
  return value
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildQuestionFromImportRow(row: ImportRow): {
  type: QuestionType;
  content: Record<string, unknown>;
  correctAnswer: unknown;
} {
  const type = row.type?.trim() as QuestionType;
  if (!QUESTION_TYPE_VALUES.includes(type)) {
    throw new Error(`Invalid type "${row.type ?? ''}". Use: ${QUESTION_TYPE_VALUES.join(', ')}`);
  }
  const text = (row.text ?? '').trim();
  if (isInvalidImportText(text)) throw new Error('Question text is required');

  const stemImageUrl = (row.stemImageUrl ?? '').trim();
  const correctRaw = (row.correctAnswer ?? '').trim();
  if (!correctRaw) throw new Error('correctAnswer is required');

  let options = collectOptions(row);

  if (type === 'true_false' && options.length === 0) {
    options = ['True', 'False'];
  }

  if (type === 'numerical') {
    const n = Number(correctRaw);
    if (Number.isNaN(n)) throw new Error('correctAnswer must be a number for numerical questions');
    const content: Record<string, unknown> = { text };
    if (stemImageUrl) content.imageUrl = stemImageUrl;
    return { type, content, correctAnswer: n };
  }

  if (type === 'short_text' || type === 'long_text') {
    const content: Record<string, unknown> = { text };
    if (stemImageUrl) content.imageUrl = stemImageUrl;
    return { type, content, correctAnswer: correctRaw };
  }

  if (type === 'image_selection') {
    if (options.length < 2) {
      throw new Error('image_selection needs at least 2 image URLs in option1–option6');
    }
    const images = options.map((url, i) => ({
      id: OPTION_IDS[i],
      label: OPTION_IDS[i].toUpperCase(),
      url,
    }));
    const parts = parsePipeList(correctRaw);
    const ids = parts.map((p) => {
      const asIndex = Number(p);
      if (Number.isInteger(asIndex) && asIndex >= 1 && asIndex <= images.length) {
        return images[asIndex - 1].id;
      }
      const lower = p.toLowerCase();
      if (images.some((img) => img.id === lower)) return lower;
      throw new Error(
        `correctAnswer "${p}" must be an image id (a–f) or 1-based option index for image_selection`,
      );
    });
    if (!ids.length) throw new Error('correctAnswer must list at least one correct image id');
    const content: Record<string, unknown> = { text, images };
    if (stemImageUrl) content.imageUrl = stemImageUrl;
    return { type, content, correctAnswer: ids };
  }

  if (type === 'comprehension_mcq') {
    if (options.length !== 4) {
      throw new Error('comprehension_mcq needs exactly 4 options in option1–option4');
    }
    if (!(row.passageBody ?? '').trim()) {
      throw new Error('comprehension_mcq requires passageBody');
    }
  }

  // Choice types: single_mcq, multiple_mcq, true_false, image_mcq, comprehension_mcq
  if (options.length < 2) {
    throw new Error(`${type} needs at least 2 options in option1–option6`);
  }

  const content: Record<string, unknown> = { text, options };
  if (stemImageUrl) content.imageUrl = stemImageUrl;

  if (type === 'multiple_mcq') {
    const answers = parsePipeList(correctRaw);
    if (!answers.length) throw new Error('correctAnswer must list at least one option (pipe-separated)');
    for (const a of answers) {
      if (!options.includes(a)) {
        throw new Error(`correctAnswer "${a}" must exactly match one of the option columns`);
      }
    }
    return { type, content, correctAnswer: answers };
  }

  if (!options.includes(correctRaw)) {
    throw new Error(`correctAnswer "${correctRaw}" must exactly match one of the option columns`);
  }
  return { type, content, correctAnswer: correctRaw };
}

function rowFromRecord(obj: Record<string, string>): ImportRow {
  return {
    gradeLevel: Number(obj.gradeLevel),
    subjectCode: obj.subjectCode ?? '',
    type: obj.type ?? '',
    text: obj.text ?? '',
    option1: obj.option1,
    option2: obj.option2,
    option3: obj.option3,
    option4: obj.option4,
    option5: obj.option5,
    option6: obj.option6,
    options: obj.options,
    correctAnswer: obj.correctAnswer,
    stemImageUrl: obj.stemImageUrl,
    passageTitle: obj.passageTitle,
    passageBody: obj.passageBody,
  };
}

const SAMPLE_COMPREHENSION_PASSAGE =
  'Solar energy is a renewable source of energy. It comes from the Sun and can be used to generate electricity without burning coal.';

questionsRouter.get('/samples/csv', (_req, res) => {
  const csv = stringify(
    [
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'single_mcq',
        text: 'What is a noun?',
        option1: 'A person, place, or thing',
        option2: 'An action word',
        option3: 'A describing word',
        option4: 'A joining word',
        option5: '',
        option6: '',
        correctAnswer: 'A person, place, or thing',
        stemImageUrl: '',
        passageTitle: '',
        passageBody: '',
      },
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'comprehension_mcq',
        text: 'What is the main advantage of solar energy?',
        option1: 'It requires coal',
        option2: 'It is renewable',
        option3: 'It produces oil',
        option4: 'It works only at night',
        option5: '',
        option6: '',
        correctAnswer: 'It is renewable',
        stemImageUrl: '',
        passageTitle: 'Solar energy',
        passageBody: SAMPLE_COMPREHENSION_PASSAGE,
      },
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'comprehension_mcq',
        text: 'According to the passage, solar energy comes from:',
        option1: 'Wind',
        option2: 'Water',
        option3: 'The Sun',
        option4: 'Coal',
        option5: '',
        option6: '',
        correctAnswer: 'The Sun',
        stemImageUrl: '',
        passageTitle: 'Solar energy',
        passageBody: SAMPLE_COMPREHENSION_PASSAGE,
      },
    ],
    { header: true, columns: [...SAMPLE_HEADERS] },
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="questions-sample.csv"');
  res.send(csv);
});

questionsRouter.get('/samples/xlsx', async (_req, res, next) => {
  try {
    const wb = new ExcelJS.Workbook();

    const instructions = wb.addWorksheet('Instructions');
    instructions.columns = [{ width: 100 }];
    const instructionLines = [
      'How to fill the Questions sheet',
      '',
      '1. Use the Questions sheet only for data (do not rename columns).',
      '2. Pick type from the dropdown in the type column.',
      '3. IMPORTANT: Set gradeLevel and subjectCode to match the assessment subject you are importing into.',
      '   Example: importing on a Grade 6 History page requires gradeLevel=6 and subjectCode=history (your school’s subject code).',
      '   If any row uses a different grade or subject, the entire import is rejected and nothing is saved.',
      '4. Sample rows below use grade 5 / english only as examples — change them before importing elsewhere.',
      '5. Put each choice in its own column (option1–option6). Leave unused option cells blank.',
      '6. correctAnswer rules depend on type (see below). Match option text exactly when required.',
      '7. For comprehension_mcq, fill passageTitle (optional) and passageBody. Repeat the same passageBody on every related row so they share one passage.',
      '',
      'Type fill rules',
      '• single_mcq / image_mcq — Fill ≥2 options. correctAnswer = exact text of the one correct option. Optional stemImageUrl for a question image.',
      '• multiple_mcq — Fill ≥2 options. correctAnswer = pipe-separated correct option texts (e.g. Red|Blue).',
      '• true_false — Leave options blank (True/False are filled automatically) or set option1=True, option2=False. correctAnswer = True or False.',
      '• numerical — Leave options blank. correctAnswer = the number (e.g. 42).',
      '• short_text / long_text — Leave options blank. correctAnswer = reference answer text.',
      '• image_selection — Put image URLs in option1–option6 (≥2). Labels become A, B, C… correctAnswer = ids (a|c) or 1-based indexes (1|3).',
      '• comprehension_mcq — Fill exactly 4 options. correctAnswer = exact text of the correct option. Set passageTitle (optional) and passageBody. Rows with the same passageBody share one passage.',
      '',
      'Delete or edit the sample example rows so they match your target grade/subject before importing.',
      'Import accepts this Excel file (or CSV with the same columns). Legacy pipe-separated "options" column is still accepted if present.',
    ];
    instructionLines.forEach((line, i) => {
      const row = instructions.getRow(i + 1);
      row.getCell(1).value = line;
      if (i === 0) row.font = { bold: true, size: 14 };
      if (
        line.startsWith('Type fill rules') ||
        line.startsWith('How to fill') ||
        line.startsWith('3. IMPORTANT')
      ) {
        row.font = { bold: true, size: 12 };
      }
    });

    const ws = wb.addWorksheet('Questions');
    ws.columns = SAMPLE_HEADERS.map((header) => ({
      header,
      key: header,
      width:
        header === 'passageBody'
          ? 48
          : header === 'text' || header === 'correctAnswer' || header.startsWith('option')
            ? 28
            : 14,
    }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];

    const examples: Record<(typeof SAMPLE_HEADERS)[number], string | number>[] = [
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'single_mcq',
        text: 'What is a noun?',
        option1: 'A person, place, or thing',
        option2: 'An action word',
        option3: 'A describing word',
        option4: 'A joining word',
        option5: '',
        option6: '',
        correctAnswer: 'A person, place, or thing',
        stemImageUrl: '',
        passageTitle: '',
        passageBody: '',
      },
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'multiple_mcq',
        text: 'Which of these are primary colors? (select all)',
        option1: 'Red',
        option2: 'Green',
        option3: 'Blue',
        option4: 'Yellow',
        option5: '',
        option6: '',
        correctAnswer: 'Red|Blue|Yellow',
        stemImageUrl: '',
        passageTitle: '',
        passageBody: '',
      },
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'true_false',
        text: 'The sun rises in the east.',
        option1: '',
        option2: '',
        option3: '',
        option4: '',
        option5: '',
        option6: '',
        correctAnswer: 'True',
        stemImageUrl: '',
        passageTitle: '',
        passageBody: '',
      },
      {
        gradeLevel: 5,
        subjectCode: 'math',
        type: 'numerical',
        text: 'What is 6 × 7?',
        option1: '',
        option2: '',
        option3: '',
        option4: '',
        option5: '',
        option6: '',
        correctAnswer: '42',
        stemImageUrl: '',
        passageTitle: '',
        passageBody: '',
      },
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'short_text',
        text: 'Name the capital of France.',
        option1: '',
        option2: '',
        option3: '',
        option4: '',
        option5: '',
        option6: '',
        correctAnswer: 'Paris',
        stemImageUrl: '',
        passageTitle: '',
        passageBody: '',
      },
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'comprehension_mcq',
        text: 'What is the main advantage of solar energy?',
        option1: 'It requires coal',
        option2: 'It is renewable',
        option3: 'It produces oil',
        option4: 'It works only at night',
        option5: '',
        option6: '',
        correctAnswer: 'It is renewable',
        stemImageUrl: '',
        passageTitle: 'Solar energy',
        passageBody: SAMPLE_COMPREHENSION_PASSAGE,
      },
      {
        gradeLevel: 5,
        subjectCode: 'english',
        type: 'comprehension_mcq',
        text: 'According to the passage, solar energy comes from:',
        option1: 'Wind',
        option2: 'Water',
        option3: 'The Sun',
        option4: 'Coal',
        option5: '',
        option6: '',
        correctAnswer: 'The Sun',
        stemImageUrl: '',
        passageTitle: 'Solar energy',
        passageBody: SAMPLE_COMPREHENSION_PASSAGE,
      },
    ];
    for (const example of examples) {
      ws.addRow(example);
    }

    const typesSheet = wb.addWorksheet('Types');
    typesSheet.state = 'hidden';
    typesSheet.getCell('A1').value = 'value';
    typesSheet.getCell('B1').value = 'label';
    const typeLabels: Record<string, string> = {
      single_mcq: 'Single choice',
      multiple_mcq: 'Multiple choice',
      true_false: 'True / False',
      numerical: 'Numerical',
      short_text: 'Short text',
      long_text: 'Long text',
      image_mcq: 'Image multiple choice',
      image_selection: 'Image selection',
      comprehension_mcq: 'Reading comprehension',
    };
    QUESTION_TYPE_VALUES.forEach((value, i) => {
      typesSheet.getCell(`A${i + 2}`).value = value;
      typesSheet.getCell(`B${i + 2}`).value = typeLabels[value] ?? value;
    });

    const lastTypeRow = QUESTION_TYPE_VALUES.length + 1;
    const typeValidation: ExcelJS.DataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`Types!$A$2:$A$${lastTypeRow}`],
      showErrorMessage: true,
      errorTitle: 'Invalid type',
      error: 'Select a question type from the list.',
    };
    // ExcelJS runtime supports range validations; typings only expose per-cell dataValidation
    (
      ws as unknown as { dataValidations: { add: (range: string, v: ExcelJS.DataValidation) => void } }
    ).dataValidations.add('C2:C1000', typeValidation);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="questions-sample.xlsx"');
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

questionsRouter.use(requireAuth, requireStaff);

questionsRouter.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const q = String(req.query.q ?? '').trim();
    const assessmentId = String(req.query.assessmentId ?? '').trim() || undefined;
    const scope = assessmentQuestionScope(assessmentId);
    const where = {
      schoolId,
      ...(req.query.gradeId ? { gradeId: String(req.query.gradeId) } : {}),
      ...(req.query.subjectId ? { subjectId: String(req.query.subjectId) } : {}),
      ...(req.query.type ? { type: String(req.query.type) as QuestionType } : {}),
      ...(req.query.status ? { status: String(req.query.status) as QuestionStatus } : {}),
      ...(scope ?? {}),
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
    const [total, questions, legacyCount] = await Promise.all([
      prisma.question.count({ where }),
      prisma.question.findMany({
        where,
        include: { grade: true, subject: true, passage: true },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      assessmentId && req.query.gradeId && req.query.subjectId
        ? prisma.question.count({
            where: {
              schoolId,
              gradeId: String(req.query.gradeId),
              subjectId: String(req.query.subjectId),
              assessmentId: null,
            },
          })
        : Promise.resolve(0),
    ]);
    res.json({ questions, total, page, limit, legacyCount });
  } catch (err) {
    next(err);
  }
});

questionsRouter.get('/passages', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const gradeId = String(req.query.gradeId ?? '');
    const subjectId = String(req.query.subjectId ?? '');
    const assessmentId = String(req.query.assessmentId ?? '').trim() || undefined;
    if (!gradeId || !subjectId) throw new AppError(400, 'gradeId and subjectId are required');
    const scope = assessmentPassageScope(assessmentId);
    const passages = await prisma.passage.findMany({
      where: { schoolId, gradeId, subjectId, ...(scope ?? {}) },
      orderBy: { updatedAt: 'desc' },
      include: { _count: { select: { questions: true } } },
    });
    res.json({ passages });
  } catch (err) {
    next(err);
  }
});

questionsRouter.post('/passages', validateBody(z.object({
  gradeId: z.string().uuid(),
  subjectId: z.string().uuid(),
  assessmentId: z.string().uuid().optional(),
  title: z.string().max(200).nullable().optional(),
  body: z.string(),
})), async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const data = req.body as {
      gradeId: string;
      subjectId: string;
      assessmentId?: string;
      title?: string | null;
      body: string;
    };
    await assertGradeSubjectContext(schoolId, data.gradeId, data.subjectId, data.assessmentId);
    const body = assertPassageBody(data.body);
    const passage = await prisma.passage.create({
      data: {
        schoolId,
        gradeId: data.gradeId,
        subjectId: data.subjectId,
        assessmentId: data.assessmentId ?? null,
        title: data.title?.trim() || null,
        body,
      },
    });
    res.status(201).json({ passage });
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
    const { passage, ...createData } = data;
    const passageId = await resolvePassageId({
      schoolId,
      gradeId: createData.gradeId,
      subjectId: createData.subjectId,
      assessmentId: createData.assessmentId ?? null,
      type: createData.type,
      passageId: createData.passageId,
      passage,
    });
    assertComprehensionQuestion({
      type: createData.type,
      passageId,
      content: createData.content,
      correctAnswer: createData.correctAnswer,
    });
    const sortOrder = createData.sortOrder ?? (await nextSortOrder(passageId));
    const question = await prisma.question.create({
      data: {
        schoolId,
        gradeId: createData.gradeId,
        subjectId: createData.subjectId,
        assessmentId: createData.assessmentId ?? null,
        type: createData.type,
        content: createData.content as object,
        correctAnswer: createData.correctAnswer as object | undefined,
        explanation: createData.explanation ?? null,
        tags: createData.tags,
        status: createData.status,
        createdById: req.auth!.sub,
        passageId,
        sortOrder,
      },
      include: { grade: true, subject: true, passage: true },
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
    const assessmentId = body.assessmentId ?? existing.assessmentId;
    const { passage, ...patchData } = body;
    const type = patchData.type ?? existing.type;
    const passageId = await resolvePassageId({
      schoolId,
      gradeId,
      subjectId,
      assessmentId,
      type,
      passageId: patchData.passageId !== undefined ? patchData.passageId : existing.passageId,
      passage,
    });
    const content = (patchData.content ?? existing.content) as Record<string, unknown>;
    const correctAnswer =
      patchData.correctAnswer !== undefined ? patchData.correctAnswer : existing.correctAnswer;
    assertComprehensionQuestion({ type, passageId, content, correctAnswer });
    const question = await prisma.question.update({
      where: { id: existing.id },
      data: {
        gradeId,
        subjectId,
        assessmentId,
        type,
        content: patchData.content as object | undefined,
        correctAnswer: patchData.correctAnswer as object | undefined,
        explanation: patchData.explanation,
        tags: patchData.tags,
        status: patchData.status,
        passageId,
        sortOrder: patchData.sortOrder,
      },
      include: { grade: true, subject: true, passage: true },
    });
    res.json({ question });
  } catch (err) {
    next(err);
  }
});

questionsRouter.delete(
  '/:id',
  validateBody(
    z.object({
      password: z.string().min(1, 'Password is required'),
      confirm: z.literal(true),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const existing = await prisma.question.findFirst({ where: { id: req.params.id, schoolId } });
    if (!existing) throw new AppError(404, 'Question not found');
    await verifyAdminPassword(req, req.body.password);

    const responseCount = await prisma.attemptResponse.count({ where: { questionId: existing.id } });
    if (responseCount > 0) {
      throw new AppError(
        400,
        'This question has student responses and cannot be permanently deleted. Deactivate it instead.',
      );
    }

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

    const gradeId = String(req.body.gradeId ?? '');
    const subjectId = String(req.body.subjectId ?? '');
    const assessmentId = String(req.body.assessmentId ?? '');
    if (!gradeId || !subjectId || !assessmentId) {
      throw new AppError(400, 'gradeId, subjectId, and assessmentId are required for import');
    }

    await assertGradeSubjectContext(schoolId, gradeId, subjectId, assessmentId);

    const [grade, subject] = await Promise.all([
      prisma.grade.findFirst({ where: { id: gradeId, schoolId } }),
      prisma.subject.findFirst({ where: { id: subjectId, schoolId } }),
    ]);
    if (!grade || !subject) throw new AppError(400, 'Invalid grade or subject');

    const expectedLevel = grade.level;
    const expectedSubjectCode = subject.code.toLowerCase();

    let rows: ImportRow[] = [];
    const name = req.file.originalname.toLowerCase();

    if (name.endsWith('.csv')) {
      rows = parse(req.file.buffer, { columns: true, skip_empty_lines: true, trim: true }).map(
        (r: Record<string, string>) => rowFromRecord(r),
      );
    } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.from(req.file.buffer) as unknown as Parameters<typeof wb.xlsx.load>[0]);

      const ws =
        wb.getWorksheet('Questions') ??
        wb.worksheets.find((sheet) => {
          const first = sheet.getRow(1);
          const headers: string[] = [];
          first.eachCell((cell, col) => {
            headers[col] = cellStr(cell.value).toLowerCase();
          });
          return headers.includes('gradelevel') && headers.includes('type');
        }) ??
        wb.worksheets[0];

      if (!ws) throw new AppError(400, 'No worksheet found in Excel file');

      const header: string[] = [];
      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) {
          row.eachCell((cell, col) => {
            header[col] = cellStr(cell.value);
          });
          return;
        }
        const obj: Record<string, string> = {};
        let hasAny = false;
        row.eachCell((cell, col) => {
          const key = header[col];
          if (!key) return;
          const val = cellStr(cell.value);
          obj[key] = val;
          if (val) hasAny = true;
        });
        if (!hasAny) return;
        rows.push(rowFromRecord(obj));
      });
    } else {
      throw new AppError(400, 'Only CSV or Excel files are supported');
    }

    if (!rows.length) {
      throw new AppError(400, 'No question rows found');
    }

    // All-or-nothing: every row must target this assessment's grade + subject
    const contextErrors: string[] = [];
    for (const [i, row] of rows.entries()) {
      const rowNum = i + 1;
      const level = Number(row.gradeLevel);
      const code = (row.subjectCode ?? '').trim().toLowerCase();
      const gotGrade = String(row.gradeLevel ?? '').trim() || '(blank)';
      const gotSubject = String(row.subjectCode ?? '').trim() || '(blank)';
      if (!Number.isFinite(level) || level !== expectedLevel) {
        contextErrors.push(
          `Row ${rowNum}: Wrong grade — you are importing into ${grade.label} (gradeLevel ${expectedLevel}), but this row has gradeLevel ${gotGrade}.`,
        );
      }
      if (!code || code !== expectedSubjectCode) {
        contextErrors.push(
          `Row ${rowNum}: Wrong subject — you are importing into ${subject.name} (subjectCode "${subject.code}"), but this row has subjectCode ${gotSubject}.`,
        );
      }
    }
    if (contextErrors.length) {
      return res.status(400).json({
        error: `Import blocked for ${grade.label} · ${subject.name}. Every row in the sheet must use gradeLevel ${expectedLevel} and subjectCode "${subject.code}". Nothing was saved — update those columns to match this page, then try again.`,
        errors: contextErrors,
        created: 0,
      });
    }

    let created = 0;
    const errors: string[] = [];
    const passageCache = new Map<string, string>();
    for (const [i, row] of rows.entries()) {
      try {
        const built = buildQuestionFromImportRow(row);
        let passageId: string | null = null;
        if (built.type === 'comprehension_mcq') {
          const body = assertPassageBody(row.passageBody ?? '');
          const title = (row.passageTitle ?? '').trim() || null;
          const key = `${title ?? ''}::${body}`;
          const cached = passageCache.get(key);
          if (cached) {
            passageId = cached;
          } else {
            const createdPassage = await prisma.passage.create({
              data: { schoolId, gradeId, subjectId, assessmentId, title, body },
            });
            passageId = createdPassage.id;
            passageCache.set(key, passageId);
          }
        }
        assertComprehensionQuestion({
          type: built.type,
          passageId,
          content: built.content,
          correctAnswer: built.correctAnswer,
        });
        const sortOrder = await nextSortOrder(passageId);
        await prisma.question.create({
          data: {
            schoolId,
            gradeId,
            subjectId,
            assessmentId,
            type: built.type,
            content: built.content as object,
            correctAnswer: built.correctAnswer as object | undefined,
            createdById: req.auth!.sub,
            passageId,
            sortOrder,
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
