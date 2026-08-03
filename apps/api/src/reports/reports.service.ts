import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as ExcelJS from 'exceljs';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  async studentReport(schoolId: string, studentId?: string) {
    const students = await this.prisma.student.findMany({
      where: { schoolId, ...(studentId ? { id: studentId } : {}) },
      include: {
        attempts: {
          include: {
            responses: {
              include: {
                question: {
                  select: {
                    id: true,
                    type: true,
                    subject: true,
                    content: true,
                    correctAnswer: true,
                  },
                },
              },
            },
            assessment: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    return students;
  }

  async gradeReport(schoolId: string, grade: number) {
    const students = await this.prisma.student.findMany({
      where: { schoolId, grade },
      include: {
        attempts: {
          select: {
            subject: true,
            status: true,
            score: true,
            startedAt: true,
            submittedAt: true,
            autoSubmitted: true,
          },
        },
      },
    });
    return {
      grade,
      totalStudents: students.length,
      completed: students.filter((s) => s.status === 'completed').length,
      students,
    };
  }

  async assessmentReport(schoolId: string, assessmentId: string) {
    const assessment = await this.prisma.assessment.findFirst({
      where: { id: assessmentId, schoolId },
    });
    if (!assessment) throw new BadRequestException('Assessment not found');
    const attempts = await this.prisma.subjectAttempt.findMany({
      where: { assessmentId, schoolId },
      include: {
        student: { select: { id: true, name: true, registrationId: true, grade: true } },
      },
    });
    const scores = attempts.filter((a) => a.score != null).map((a) => a.score as number);
    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    return {
      assessment,
      attemptCount: attempts.length,
      averageScore: Math.round(avg * 100) / 100,
      attempts,
    };
  }

  async questionReport(schoolId: string, questionId?: string) {
    const responses = await this.prisma.attemptResponse.findMany({
      where: {
        question: { schoolId },
        ...(questionId ? { questionId } : {}),
      },
      include: {
        question: { select: { id: true, type: true, subject: true, grade: true, content: true } },
      },
      take: 2000,
    });

    const byQuestion = new Map<
      string,
      { questionId: string; total: number; correct: number; needsReview: number }
    >();
    for (const r of responses) {
      const cur = byQuestion.get(r.questionId) || {
        questionId: r.questionId,
        total: 0,
        correct: 0,
        needsReview: 0,
      };
      cur.total++;
      if (r.isCorrect) cur.correct++;
      if (r.needsReview) cur.needsReview++;
      byQuestion.set(r.questionId, cur);
    }
    return Array.from(byQuestion.values()).map((q) => ({
      ...q,
      accuracy: q.total - q.needsReview ? (q.correct / (q.total - q.needsReview)) * 100 : null,
    }));
  }

  async exportCsv(schoolId: string) {
    const students = await this.studentReport(schoolId);
    const lines = [
      'registrationId,name,grade,status,subject,attemptStatus,score,autoSubmitted,timeSpentMs',
    ];
    for (const s of students) {
      if (!s.attempts.length) {
        lines.push(
          `${s.registrationId},${JSON.stringify(s.name)},${s.grade},${s.status},,,,,`,
        );
        continue;
      }
      for (const a of s.attempts) {
        const time = a.responses.reduce((sum, r) => sum + r.timeSpentMs, 0);
        lines.push(
          [
            s.registrationId,
            JSON.stringify(s.name),
            s.grade,
            s.status,
            a.subject,
            a.status,
            a.score ?? '',
            a.autoSubmitted,
            time,
          ].join(','),
        );
      }
    }
    return lines.join('\n');
  }

  async exportExcel(schoolId: string): Promise<Buffer> {
    const students = await this.studentReport(schoolId);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Student Report');
    sheet.columns = [
      { header: 'Registration ID', key: 'registrationId', width: 18 },
      { header: 'Name', key: 'name', width: 24 },
      { header: 'Grade', key: 'grade', width: 10 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Subject', key: 'subject', width: 16 },
      { header: 'Attempt Status', key: 'attemptStatus', width: 16 },
      { header: 'Score', key: 'score', width: 10 },
      { header: 'Auto Submitted', key: 'autoSubmitted', width: 14 },
      { header: 'Time Spent (ms)', key: 'timeSpentMs', width: 16 },
    ];
    for (const s of students) {
      if (!s.attempts.length) {
        sheet.addRow({
          registrationId: s.registrationId,
          name: s.name,
          grade: s.grade,
          status: s.status,
        });
        continue;
      }
      for (const a of s.attempts) {
        sheet.addRow({
          registrationId: s.registrationId,
          name: s.name,
          grade: s.grade,
          status: s.status,
          subject: a.subject,
          attemptStatus: a.status,
          score: a.score,
          autoSubmitted: a.autoSubmitted,
          timeSpentMs: a.responses.reduce((sum, r) => sum + r.timeSpentMs, 0),
        });
      }
    }
    const buf = await workbook.xlsx.writeBuffer();
    return Buffer.from(buf);
  }
}
