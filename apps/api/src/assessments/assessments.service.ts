import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AssessmentStatus, SubjectCode } from '@prisma/client';
import { SUBJECT_ORDER } from '@levelup/shared';

@Injectable()
export class AssessmentsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  list(schoolId: string, grade?: number) {
    return this.prisma.assessment.findMany({
      where: { schoolId, ...(grade ? { grade } : {}) },
      include: { subjects: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async get(schoolId: string, id: string) {
    const assessment = await this.prisma.assessment.findFirst({
      where: { id, schoolId },
      include: { subjects: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!assessment) throw new NotFoundException('Assessment not found');
    return assessment;
  }

  async create(
    schoolId: string,
    data: {
      name: string;
      grade: number;
      questionsPerSubject?: number;
      timerMinutes?: number;
      warningMinutes?: number;
      shuffleQuestions?: boolean;
      shuffleOptions?: boolean;
      passingScore?: number;
      instructions?: string | null;
      startsAt?: string | null;
      endsAt?: string | null;
    },
    userId?: string,
  ) {
    const assessment = await this.prisma.assessment.create({
      data: {
        schoolId,
        name: data.name,
        grade: data.grade,
        questionsPerSubject: data.questionsPerSubject ?? 10,
        timerMinutes: data.timerMinutes ?? 60,
        warningMinutes: data.warningMinutes ?? 5,
        shuffleQuestions: data.shuffleQuestions ?? true,
        shuffleOptions: data.shuffleOptions ?? true,
        passingScore: data.passingScore ?? 40,
        instructions: data.instructions,
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
        endsAt: data.endsAt ? new Date(data.endsAt) : null,
        subjects: {
          create: SUBJECT_ORDER.map((subject, index) => ({
            subject: subject as SubjectCode,
            sortOrder: index + 1,
          })),
        },
      },
      include: { subjects: { orderBy: { sortOrder: 'asc' } } },
    });
    await this.audit.log({
      schoolId,
      userId,
      action: 'assessment.create',
      entityType: 'assessment',
      entityId: assessment.id,
    });
    return assessment;
  }

  async update(
    schoolId: string,
    id: string,
    data: Partial<{
      name: string;
      questionsPerSubject: number;
      timerMinutes: number;
      warningMinutes: number;
      shuffleQuestions: boolean;
      shuffleOptions: boolean;
      passingScore: number;
      instructions: string | null;
      startsAt: string | null;
      endsAt: string | null;
    }>,
    userId?: string,
  ) {
    await this.get(schoolId, id);
    const assessment = await this.prisma.assessment.update({
      where: { id },
      data: {
        ...data,
        startsAt:
          data.startsAt === undefined
            ? undefined
            : data.startsAt
              ? new Date(data.startsAt)
              : null,
        endsAt:
          data.endsAt === undefined ? undefined : data.endsAt ? new Date(data.endsAt) : null,
      },
      include: { subjects: { orderBy: { sortOrder: 'asc' } } },
    });
    await this.audit.log({
      schoolId,
      userId,
      action: 'assessment.update',
      entityType: 'assessment',
      entityId: id,
    });
    return assessment;
  }

  async publish(schoolId: string, id: string, userId?: string) {
    const assessment = await this.get(schoolId, id);
    for (const subject of SUBJECT_ORDER) {
      const count = await this.prisma.question.count({
        where: {
          schoolId,
          grade: assessment.grade,
          subject: subject as SubjectCode,
          status: 'active',
        },
      });
      if (count < assessment.questionsPerSubject) {
        throw new BadRequestException(
          `Not enough ${subject} questions: need ${assessment.questionsPerSubject}, have ${count}`,
        );
      }
    }
    const updated = await this.prisma.assessment.update({
      where: { id },
      data: { status: AssessmentStatus.published },
      include: { subjects: true },
    });
    await this.audit.log({
      schoolId,
      userId,
      action: 'assessment.publish',
      entityType: 'assessment',
      entityId: id,
    });
    return updated;
  }

  async close(schoolId: string, id: string, userId?: string) {
    await this.get(schoolId, id);
    const updated = await this.prisma.assessment.update({
      where: { id },
      data: { status: AssessmentStatus.closed },
      include: { subjects: true },
    });
    await this.audit.log({
      schoolId,
      userId,
      action: 'assessment.close',
      entityType: 'assessment',
      entityId: id,
    });
    return updated;
  }
}
