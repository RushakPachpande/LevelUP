import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { Difficulty, QuestionStatus, QuestionType, SubjectCode, Prisma } from '@prisma/client';
import { parse } from 'csv-parse/sync';

@Injectable()
export class QuestionsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  list(
    schoolId: string,
    filters: {
      grade?: number;
      subject?: SubjectCode;
      type?: QuestionType;
      status?: QuestionStatus;
      q?: string;
    },
  ) {
    return this.prisma.question.findMany({
      where: {
        schoolId,
        ...(filters.grade ? { grade: filters.grade } : {}),
        ...(filters.subject ? { subject: filters.subject } : {}),
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.q
          ? {
              OR: [
                { explanation: { contains: filters.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
  }

  async get(schoolId: string, id: string) {
    const q = await this.prisma.question.findFirst({ where: { id, schoolId } });
    if (!q) throw new NotFoundException('Question not found');
    return q;
  }

  async create(
    schoolId: string,
    data: {
      grade: number;
      subject: SubjectCode;
      type: QuestionType;
      difficulty?: Difficulty;
      content: Prisma.InputJsonValue;
      correctAnswer?: Prisma.InputJsonValue | null;
      explanation?: string | null;
      tags?: string[];
      status?: QuestionStatus;
    },
    userId?: string,
  ) {
    const question = await this.prisma.question.create({
      data: {
        schoolId,
        grade: data.grade,
        subject: data.subject,
        type: data.type,
        difficulty: data.difficulty || Difficulty.medium,
        content: data.content,
        correctAnswer: data.correctAnswer ?? Prisma.JsonNull,
        explanation: data.explanation,
        tags: data.tags || [],
        status: data.status || QuestionStatus.active,
        createdById: userId,
      },
    });
    await this.audit.log({
      schoolId,
      userId,
      action: 'question.create',
      entityType: 'question',
      entityId: question.id,
    });
    return question;
  }

  async update(
    schoolId: string,
    id: string,
    data: Partial<{
      grade: number;
      subject: SubjectCode;
      type: QuestionType;
      difficulty: Difficulty;
      content: Prisma.InputJsonValue;
      correctAnswer: Prisma.InputJsonValue | null;
      explanation: string | null;
      tags: string[];
      status: QuestionStatus;
    }>,
    userId?: string,
  ) {
    await this.get(schoolId, id);
    const question = await this.prisma.question.update({
      where: { id },
      data: {
        ...data,
        correctAnswer:
          data.correctAnswer === null
            ? Prisma.JsonNull
            : data.correctAnswer === undefined
              ? undefined
              : data.correctAnswer,
      },
    });
    await this.audit.log({
      schoolId,
      userId,
      action: 'question.update',
      entityType: 'question',
      entityId: id,
    });
    return question;
  }

  async remove(schoolId: string, id: string, userId?: string) {
    await this.get(schoolId, id);
    await this.prisma.question.delete({ where: { id } });
    await this.audit.log({
      schoolId,
      userId,
      action: 'question.delete',
      entityType: 'question',
      entityId: id,
    });
    return { ok: true };
  }

  async importCsv(schoolId: string, buffer: Buffer, userId?: string) {
    const rows = parse(buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, string>[];

    let created = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const [i, row] of rows.entries()) {
      try {
        const grade = Number(row.grade || row.Grade);
        const subject = String(row.subject || row.Subject || '').toLowerCase() as SubjectCode;
        const type = String(row.type || row.Type || 'single_mcq').toLowerCase() as QuestionType;
        const text = row.text || row.question || row.Question || row['Question Text'];
        if (![5, 6, 7, 8].includes(grade) || !text) throw new Error('invalid');

        const options: { id: string; text: string }[] = [];
        for (const key of ['A', 'B', 'C', 'D', 'E']) {
          const val = row[`option${key}`] || row[`Option ${key}`] || row[key];
          if (val) options.push({ id: key.toLowerCase(), text: String(val) });
        }

        const correctRaw = row.correctAnswer || row.correct || row.Answer || row['Correct Answer'];
        let correctAnswer: Prisma.InputJsonValue | null = correctRaw ? String(correctRaw) : null;
        if (type === 'multiple_mcq' && correctRaw) {
          correctAnswer = String(correctRaw)
            .split(',')
            .map((s) => s.trim().toLowerCase());
        }
        if (type === 'true_false' && correctRaw) {
          correctAnswer = String(correctRaw).toLowerCase() === 'true';
        }
        if (type === 'numerical' && correctRaw) {
          correctAnswer = Number(correctRaw);
        }

        await this.prisma.question.create({
          data: {
            schoolId,
            grade,
            subject,
            type,
            content: {
              text,
              options: options.length ? options : undefined,
            },
            correctAnswer: correctAnswer ?? Prisma.JsonNull,
            tags: [],
            createdById: userId,
          },
        });
        created++;
      } catch {
        skipped++;
        errors.push(`Row ${i + 2}: failed`);
      }
    }

    await this.audit.log({
      schoolId,
      userId,
      action: 'question.import',
      meta: { created, skipped },
    });

    return { created, skipped, errors: errors.slice(0, 20) };
  }
}
