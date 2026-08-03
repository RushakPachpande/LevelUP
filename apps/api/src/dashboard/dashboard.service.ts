import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AttemptStatus } from '@prisma/client';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async adminStats(schoolId: string) {
    const [
      students,
      questions,
      assessments,
      activeSessions,
      completedStudents,
      attempts,
    ] = await Promise.all([
      this.prisma.student.count({ where: { schoolId } }),
      this.prisma.question.count({ where: { schoolId } }),
      this.prisma.assessment.count({ where: { schoolId } }),
      this.prisma.subjectAttempt.count({
        where: { schoolId, status: AttemptStatus.in_progress },
      }),
      this.prisma.student.count({ where: { schoolId, status: 'completed' } }),
      this.prisma.subjectAttempt.findMany({
        where: {
          schoolId,
          status: { in: [AttemptStatus.submitted, AttemptStatus.auto_submitted] },
          score: { not: null },
        },
        select: { score: true, startedAt: true, submittedAt: true },
      }),
    ]);

    const scores = attempts.map((a) => a.score as number);
    const averageScore = scores.length
      ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100
      : 0;
    const durations = attempts
      .filter((a) => a.submittedAt)
      .map((a) => a.submittedAt!.getTime() - a.startedAt.getTime());
    const averageTimeMs = durations.length
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : 0;
    const completionPct = students ? Math.round((completedStudents / students) * 1000) / 10 : 0;

    const recent = await this.prisma.auditLog.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { user: { select: { name: true, email: true } } },
    });

    return {
      students,
      questions,
      assessments,
      activeSessions,
      completionPct,
      averageScore,
      averageTimeMs,
      recentActivity: recent,
    };
  }

  resolveSchoolId(user: { role: string; schoolId?: string | null }, schoolId?: string) {
    if (user.role === 'school_admin') {
      if (!user.schoolId) throw new BadRequestException('No school assigned');
      return user.schoolId;
    }
    if (!schoolId) throw new BadRequestException('schoolId required');
    return schoolId;
  }
}
