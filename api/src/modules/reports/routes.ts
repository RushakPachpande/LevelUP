import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireAdmin } from '../../middleware/auth.js';
import {
  buildExportWorkbookData,
  getFilters,
  getStudentReport,
  listReports,
  resetStudentSubjectRestarts,
  type ReportListType,
} from './service.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requireAdmin);

/**
 * TEMPORARY (testing only): wipe all attempt/report data for this school so
 * students can start fresh. Does not delete students, questions, assessments, etc.
 * Requires admin password + confirm:true. Any failed check leaves data intact.
 * Remove this route when no longer needed.
 */
reportsRouter.post(
  '/prune',
  validateBody(
    z.object({
      password: z.string().min(1, 'Password is required'),
      confirm: z.literal(true),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const schoolId = req.auth!.schoolId!;
      const { password } = req.body as { password: string; confirm: true };

      const user = await prisma.user.findFirst({
        where: { id: req.auth!.sub, schoolId, isActive: true },
      });
      if (!user) throw new AppError(401, 'Unauthorized');

      const passwordOk = await bcrypt.compare(password, user.passwordHash);
      if (!passwordOk) throw new AppError(403, 'Invalid password');

      const deleted = await prisma.$transaction(async (tx) => {
        const responses = await tx.attemptResponse.deleteMany({
          where: { attempt: { schoolId } },
        });
        const attempts = await tx.subjectAttempt.deleteMany({ where: { schoolId } });
        const restarts = await tx.subjectAttemptRestart.deleteMany({ where: { schoolId } });
        const students = await tx.student.updateMany({
          where: { schoolId, status: { not: 'not_started' } },
          data: { status: 'not_started' },
        });
        return {
          responses: responses.count,
          attempts: attempts.count,
          restarts: restarts.count,
          studentsReset: students.count,
        };
      });

      res.json({ ok: true, temporary: true, deleted });
    } catch (err) {
      next(err);
    }
  },
);

reportsRouter.get('/dashboard', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const [students, questions, assessments, activeSessions, attempts] = await Promise.all([
      prisma.student.count({ where: { schoolId } }),
      prisma.question.count({ where: { schoolId } }),
      prisma.assessment.count({ where: { schoolId } }),
      prisma.subjectAttempt.count({
        where: { schoolId, status: { in: ['in_progress', 'paused'] } },
      }),
      prisma.subjectAttempt.findMany({
        where: { schoolId, status: { in: ['submitted', 'auto_submitted'] } },
        select: { score: true, maxScore: true, startedAt: true, submittedAt: true },
      }),
    ]);

    const completedStudents = await prisma.student.count({ where: { schoolId, status: 'completed' } });
    const completionPct = students ? Math.round((completedStudents / students) * 100) : 0;
    const scored = attempts.filter((a) => a.score != null && a.maxScore);
    const avgScore = scored.length
      ? scored.reduce((s, a) => s + ((a.score ?? 0) / (a.maxScore || 1)) * 100, 0) / scored.length
      : 0;
    const withDuration = attempts.filter((a) => a.submittedAt);
    const avgTimeMs = withDuration.length
      ? withDuration.reduce((s, a) => s + (a.submittedAt!.getTime() - a.startedAt.getTime()), 0) /
        withDuration.length
      : 0;

    const recent = await prisma.subjectAttempt.findMany({
      where: { schoolId },
      include: { student: true, subject: true, assessment: true },
      orderBy: { updatedAt: 'desc' },
      take: 10,
    });

    res.json({
      cards: {
        students,
        questions,
        assessments,
        activeSessions,
        completionPct,
        averageScore: Math.round(avgScore * 10) / 10,
        averageTimeMinutes: Math.round((avgTimeMs / 60000) * 10) / 10,
      },
      recentActivity: recent.map((r) => ({
        id: r.id,
        student: r.student.name,
        subject: r.subject.name,
        assessment: r.assessment.name,
        status: r.status,
        updatedAt: r.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/filters', async (req: AuthedRequest, res, next) => {
  try {
    const assessmentId = req.query.assessmentId ? String(req.query.assessmentId) : undefined;
    const data = await getFilters(req.auth!.schoolId!, assessmentId);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/list', async (req: AuthedRequest, res, next) => {
  try {
    const type = String(req.query.type ?? '') as ReportListType;
    const valid: ReportListType[] = ['students', 'grade', 'assessment', 'subject', 'question'];
    if (!valid.includes(type)) throw new AppError(400, 'type must be students|grade|assessment|subject|question');

    const result = await listReports(req.auth!.schoolId!, {
      type,
      gradeId: req.query.gradeId ? String(req.query.gradeId) : undefined,
      assessmentId: req.query.assessmentId ? String(req.query.assessmentId) : undefined,
      subjectId: req.query.subjectId ? String(req.query.subjectId) : undefined,
      q: req.query.q ? String(req.query.q) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/student/:studentId', async (req: AuthedRequest, res, next) => {
  try {
    const report = await getStudentReport(req.auth!.schoolId!, req.params.studentId);
    res.json(report);
  } catch (err) {
    next(err);
  }
});

reportsRouter.post(
  '/students/:studentId/subjects/:subjectId/reset-restarts',
  validateBody(z.object({ assessmentId: z.string().uuid() })),
  async (req: AuthedRequest, res, next) => {
    try {
      const result = await resetStudentSubjectRestarts(
        req.auth!.schoolId!,
        req.params.studentId,
        req.params.subjectId,
        req.body.assessmentId,
      );
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  },
);

reportsRouter.get('/export', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    if (req.query.format != null && String(req.query.format) !== 'xlsx') {
      throw new AppError(400, 'Only Excel export is supported');
    }

    const { fileName, sheets } = await buildExportWorkbookData(schoolId, {
      assessmentId: req.query.assessmentId ? String(req.query.assessmentId) : undefined,
      gradeId: req.query.gradeId ? String(req.query.gradeId) : undefined,
      subjectId: req.query.subjectId ? String(req.query.subjectId) : undefined,
    });

    const wb = new ExcelJS.Workbook();
    for (const sheet of sheets) {
      const ws = wb.addWorksheet(sheet.name);
      ws.columns = sheet.columns.map((c) => ({
        header: c.header,
        key: c.key,
        width: c.width,
      }));
      sheet.rows.forEach((row) => ws.addRow(row));
      ws.views = [{ state: 'frozen', ySplit: 1 }];
    }

    const safeFileName = fileName.replace(/"/g, '');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    await wb.xlsx.write(res);
    return res.end();
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/review-queue', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const responses = await prisma.attemptResponse.findMany({
      where: { needsReview: true, attempt: { schoolId } },
      include: {
        question: true,
        attempt: { include: { student: true, subject: true } },
      },
      orderBy: { answeredAt: 'desc' },
      take: 100,
    });
    res.json({ responses });
  } catch (err) {
    next(err);
  }
});

reportsRouter.post(
  '/responses/:id/score',
  validateBody(
    z.object({
      manualScore: z.number().min(0).max(1),
      isCorrect: z.boolean().optional(),
    }),
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const response = await prisma.attemptResponse.findFirst({
        where: { id: req.params.id, attempt: { schoolId: req.auth!.schoolId! } },
        include: { attempt: { include: { responses: true } } },
      });
      if (!response) throw new AppError(404, 'Response not found');
      const updated = await prisma.attemptResponse.update({
        where: { id: response.id },
        data: {
          manualScore: req.body.manualScore,
          isCorrect: req.body.isCorrect ?? req.body.manualScore >= 0.7,
          needsReview: false,
          scoredById: req.auth!.sub,
        },
      });

      const responses = await prisma.attemptResponse.findMany({ where: { attemptId: response.attemptId } });
      const score = responses.reduce((sum, r) => {
        if (r.id === updated.id) return sum + (updated.manualScore ?? 0);
        if (r.manualScore != null) return sum + r.manualScore;
        if (r.aiScore != null) return sum + r.aiScore;
        if (r.isCorrect) return sum + 1;
        return sum;
      }, 0);
      await prisma.subjectAttempt.update({
        where: { id: response.attemptId },
        data: { score },
      });

      res.json({ response: updated });
    } catch (err) {
      next(err);
    }
  },
);
