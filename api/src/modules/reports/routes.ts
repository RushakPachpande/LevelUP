import { Router } from 'express';
import { z } from 'zod';
import { stringify } from 'csv-stringify/sync';
import ExcelJS from 'exceljs';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { AuthedRequest, requireAuth, requireAdmin } from '../../middleware/auth.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requireAdmin);

reportsRouter.get('/dashboard', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const [students, questions, assessments, activeSessions, attempts] = await Promise.all([
      prisma.student.count({ where: { schoolId } }),
      prisma.question.count({ where: { schoolId } }),
      prisma.assessment.count({ where: { schoolId } }),
      prisma.subjectAttempt.count({ where: { schoolId, status: 'in_progress' } }),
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

reportsRouter.get('/student/:studentId', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const student = await prisma.student.findFirst({
      where: { id: req.params.studentId, schoolId },
      include: { grade: true },
    });
    if (!student) throw new AppError(404, 'Student not found');
    const attempts = await prisma.subjectAttempt.findMany({
      where: { studentId: student.id },
      include: {
        subject: true,
        assessment: true,
        responses: { include: { question: true } },
      },
      orderBy: { startedAt: 'asc' },
    });
    res.json({ student, attempts });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/export', async (req: AuthedRequest, res, next) => {
  try {
    const schoolId = req.auth!.schoolId!;
    const format = String(req.query.format ?? 'csv');
    const assessmentId = req.query.assessmentId ? String(req.query.assessmentId) : undefined;

    const attempts = await prisma.subjectAttempt.findMany({
      where: {
        schoolId,
        ...(assessmentId ? { assessmentId } : {}),
        status: { in: ['submitted', 'auto_submitted'] },
      },
      include: {
        student: { include: { grade: true } },
        subject: true,
        assessment: true,
        responses: { include: { question: true } },
      },
    });

    const rows: Record<string, unknown>[] = [];
    for (const a of attempts) {
      for (const r of a.responses) {
        rows.push({
          registrationId: a.student.registrationId,
          studentName: a.student.name,
          email: a.student.email,
          phone: a.student.phone,
          grade: a.student.grade.label,
          assessment: a.assessment.name,
          subject: a.subject.name,
          questionId: r.questionId,
          questionType: r.question.type,
          selectedAnswer: JSON.stringify(r.answer),
          correctAnswer: JSON.stringify(r.question.correctAnswer),
          isCorrect: r.isCorrect,
          timeSpentMs: r.timeSpentMs,
          subjectStart: a.startedAt.toISOString(),
          subjectEnd: a.submittedAt?.toISOString() ?? '',
          autoSubmitted: a.autoSubmitted,
          score: a.score,
          maxScore: a.maxScore,
        });
      }
    }

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Report');
      if (rows.length) {
        ws.columns = Object.keys(rows[0]).map((k) => ({ header: k, key: k, width: 18 }));
        rows.forEach((row) => ws.addRow(row));
      }
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="report.xlsx"');
      await wb.xlsx.write(res);
      return res.end();
    }

    const csv = stringify(rows, { header: true });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="report.csv"');
    res.send(csv);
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

      // recompute attempt score
      const responses = await prisma.attemptResponse.findMany({ where: { attemptId: response.attemptId } });
      const score = responses.reduce((sum, r) => {
        if (r.id === updated.id) {
          return sum + (updated.manualScore ?? 0);
        }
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
