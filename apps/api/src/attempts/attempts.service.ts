import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  AssessmentStatus,
  AttemptStatus,
  QuestionType,
  StudentAssessmentStatus,
  SubjectCode,
  Prisma,
} from '@prisma/client';
import { SUBJECT_ORDER, SUBJECTIVE_TYPES } from '@levelup/shared';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function answersEqual(expected: unknown, actual: unknown, type: QuestionType): boolean | null {
  if (SUBJECTIVE_TYPES.includes(type as never)) return null;
  if (expected === null || expected === undefined) return null;

  if (type === QuestionType.multiple_mcq) {
    const e = (Array.isArray(expected) ? expected : [expected]).map(String).sort();
    const a = (Array.isArray(actual) ? actual : [actual]).map(String).sort();
    return e.length === a.length && e.every((v, i) => v === a[i]);
  }
  if (type === QuestionType.numerical) {
    return Number(expected) === Number(actual);
  }
  if (type === QuestionType.true_false) {
    return Boolean(expected) === Boolean(actual);
  }
  return String(expected).toLowerCase() === String(actual).toLowerCase();
}

type QuestionContent = {
  text?: string;
  imageUrl?: string;
  options?: { id: string; text?: string; imageUrl?: string }[];
};

@Injectable()
export class AttemptsService {
  constructor(private prisma: PrismaService) {}

  private async getPublishedAssessment(schoolId: string, grade: number) {
    const assessment = await this.prisma.assessment.findFirst({
      where: {
        schoolId,
        grade,
        status: AssessmentStatus.published,
        OR: [{ startsAt: null }, { startsAt: { lte: new Date() } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: new Date() } }] }],
      },
      include: { subjects: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    if (!assessment) throw new NotFoundException('No published assessment available');
    return assessment;
  }

  async studentDashboard(studentId: string, schoolId: string) {
    const student = await this.prisma.student.findFirst({ where: { id: studentId, schoolId } });
    if (!student) throw new NotFoundException('Student not found');

    const assessment = await this.getPublishedAssessment(schoolId, student.grade);
    const attempts = await this.prisma.subjectAttempt.findMany({
      where: { studentId, assessmentId: assessment.id },
    });

    const bySubject = Object.fromEntries(attempts.map((a) => [a.subject, a]));
    let nextSubject: SubjectCode | null = null;
    const completed: SubjectCode[] = [];
    const pending: SubjectCode[] = [];

    for (const subject of SUBJECT_ORDER) {
      const attempt = bySubject[subject];
      if (
        attempt &&
        (attempt.status === AttemptStatus.submitted ||
          attempt.status === AttemptStatus.auto_submitted)
      ) {
        completed.push(subject as SubjectCode);
      } else {
        pending.push(subject as SubjectCode);
        if (!nextSubject) nextSubject = subject as SubjectCode;
      }
    }

    const inProgress = attempts.find((a) => a.status === AttemptStatus.in_progress);

    return {
      student: {
        id: student.id,
        name: student.name,
        grade: student.grade,
        registrationId: student.registrationId,
        status: student.status,
      },
      assessment: {
        id: assessment.id,
        name: assessment.name,
        instructions: assessment.instructions,
        timerMinutes: assessment.timerMinutes,
        warningMinutes: assessment.warningMinutes,
        subjects: assessment.subjects,
      },
      completedSubjects: completed,
      pendingSubjects: pending,
      nextSubject,
      canResume: Boolean(inProgress),
      currentAttemptId: inProgress?.id ?? null,
      assessmentComplete: pending.length === 0,
    };
  }

  async startOrResume(studentId: string, schoolId: string, subject?: SubjectCode) {
    const student = await this.prisma.student.findFirst({ where: { id: studentId, schoolId } });
    if (!student) throw new NotFoundException('Student not found');
    const assessment = await this.getPublishedAssessment(schoolId, student.grade);

    const existingInProgress = await this.prisma.subjectAttempt.findFirst({
      where: { studentId, assessmentId: assessment.id, status: AttemptStatus.in_progress },
    });
    if (existingInProgress) {
      return this.buildAttemptPayload(existingInProgress.id);
    }

    let target = subject;
    if (!target) {
      for (const s of SUBJECT_ORDER) {
        const done = await this.prisma.subjectAttempt.findFirst({
          where: {
            studentId,
            assessmentId: assessment.id,
            subject: s as SubjectCode,
            status: { in: [AttemptStatus.submitted, AttemptStatus.auto_submitted] },
          },
        });
        if (!done) {
          target = s as SubjectCode;
          break;
        }
      }
    }
    if (!target) throw new BadRequestException('Assessment already completed');

    // Enforce fixed subject order
    const idx = SUBJECT_ORDER.indexOf(target);
    for (let i = 0; i < idx; i++) {
      const prev = await this.prisma.subjectAttempt.findFirst({
        where: {
          studentId,
          assessmentId: assessment.id,
          subject: SUBJECT_ORDER[i] as SubjectCode,
          status: { in: [AttemptStatus.submitted, AttemptStatus.auto_submitted] },
        },
      });
      if (!prev) throw new ForbiddenException('Previous subject not completed');
    }

    const prior = await this.prisma.subjectAttempt.findFirst({
      where: { studentId, assessmentId: assessment.id, subject: target },
    });
    if (
      prior &&
      (prior.status === AttemptStatus.submitted || prior.status === AttemptStatus.auto_submitted)
    ) {
      throw new ForbiddenException('Subject already completed');
    }

    const pool = await this.prisma.question.findMany({
      where: {
        schoolId,
        grade: student.grade,
        subject: target,
        status: 'active',
      },
    });
    if (pool.length < assessment.questionsPerSubject) {
      throw new BadRequestException('Insufficient questions for subject');
    }

    const selected = (assessment.shuffleQuestions ? shuffle(pool) : pool).slice(
      0,
      assessment.questionsPerSubject,
    );
    const questionOrder = selected.map((q) => q.id);
    const optionOrders: Record<string, string[]> = {};
    if (assessment.shuffleOptions) {
      for (const q of selected) {
        const content = q.content as QuestionContent;
        if (content.options?.length) {
          optionOrders[q.id] = shuffle(content.options.map((o) => o.id));
        }
      }
    }

    const startedAt = new Date();
    const deadlineAt = new Date(startedAt.getTime() + assessment.timerMinutes * 60_000);

    const attempt = await this.prisma.subjectAttempt.create({
      data: {
        schoolId,
        assessmentId: assessment.id,
        studentId,
        subject: target,
        status: AttemptStatus.in_progress,
        questionOrder,
        optionOrders,
        currentIndex: 0,
        startedAt,
        deadlineAt,
      },
    });

    await this.prisma.student.update({
      where: { id: studentId },
      data: {
        status: StudentAssessmentStatus.in_progress,
        lastActivityAt: new Date(),
      },
    });

    return this.buildAttemptPayload(attempt.id);
  }

  async getCurrent(studentId: string, schoolId: string) {
    const attempt = await this.prisma.subjectAttempt.findFirst({
      where: { studentId, schoolId, status: AttemptStatus.in_progress },
      orderBy: { startedAt: 'desc' },
    });
    if (!attempt) throw new NotFoundException('No active attempt');
    return this.buildAttemptPayload(attempt.id);
  }

  async submitAnswer(
    studentId: string,
    schoolId: string,
    input: {
      questionId: string;
      answer: unknown;
      timeSpentMs: number;
      meta?: { browser?: string; device?: string; networkState?: string };
      ipAddress?: string;
    },
  ) {
    const attempt = await this.prisma.subjectAttempt.findFirst({
      where: { studentId, schoolId, status: AttemptStatus.in_progress },
    });
    if (!attempt) throw new NotFoundException('No active attempt');

    if (new Date() >= attempt.deadlineAt) {
      return this.finalizeAttempt(attempt.id, true);
    }

    const expectedId = attempt.questionOrder[attempt.currentIndex];
    if (input.questionId !== expectedId) {
      throw new BadRequestException('Unexpected question');
    }

    const existing = await this.prisma.attemptResponse.findUnique({
      where: {
        attemptId_questionId: { attemptId: attempt.id, questionId: input.questionId },
      },
    });
    if (existing) throw new BadRequestException('Question already answered');

    const question = await this.prisma.question.findUnique({ where: { id: input.questionId } });
    if (!question) throw new NotFoundException('Question not found');

    const isCorrect = answersEqual(question.correctAnswer, input.answer, question.type);
    const needsReview = SUBJECTIVE_TYPES.includes(question.type as never);

    await this.prisma.attemptResponse.create({
      data: {
        attemptId: attempt.id,
        questionId: input.questionId,
        answer: input.answer as Prisma.InputJsonValue,
        isCorrect,
        needsReview,
        timeSpentMs: input.timeSpentMs,
        browser: input.meta?.browser,
        device: input.meta?.device,
        networkState: input.meta?.networkState,
        ipAddress: input.ipAddress,
      },
    });

    const nextIndex = attempt.currentIndex + 1;
    const isLast = nextIndex >= attempt.questionOrder.length;

    if (isLast) {
      return this.finalizeAttempt(attempt.id, false);
    }

    await this.prisma.subjectAttempt.update({
      where: { id: attempt.id },
      data: { currentIndex: nextIndex },
    });
    await this.prisma.student.update({
      where: { id: studentId },
      data: { lastActivityAt: new Date() },
    });

    return this.buildAttemptPayload(attempt.id);
  }

  async submitSubject(studentId: string, schoolId: string) {
    const attempt = await this.prisma.subjectAttempt.findFirst({
      where: { studentId, schoolId, status: AttemptStatus.in_progress },
    });
    if (!attempt) throw new NotFoundException('No active attempt');
    const auto = new Date() >= attempt.deadlineAt;
    return this.finalizeAttempt(attempt.id, auto);
  }

  private async finalizeAttempt(attemptId: string, autoSubmitted: boolean) {
    const attempt = await this.prisma.subjectAttempt.findUnique({
      where: { id: attemptId },
      include: { responses: true, assessment: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (
      attempt.status === AttemptStatus.submitted ||
      attempt.status === AttemptStatus.auto_submitted
    ) {
      return { completed: true, attemptId, subject: attempt.subject, autoSubmitted: attempt.autoSubmitted };
    }

    const unanswered = attempt.questionOrder.length - attempt.responses.length;
    let correct = 0;
    let scorables = 0;
    for (const r of attempt.responses) {
      if (r.needsReview) continue;
      scorables++;
      if (r.isCorrect) correct++;
    }
    const score = scorables ? (correct / scorables) * 100 : 0;

    await this.prisma.subjectAttempt.update({
      where: { id: attemptId },
      data: {
        status: autoSubmitted ? AttemptStatus.auto_submitted : AttemptStatus.submitted,
        submittedAt: new Date(),
        autoSubmitted,
        unansweredCount: unanswered,
        score,
        maxScore: 100,
      },
    });

    // Mark student complete if all subjects done
    const all = await this.prisma.subjectAttempt.findMany({
      where: { studentId: attempt.studentId, assessmentId: attempt.assessmentId },
    });
    const doneCount = all.filter(
      (a) =>
        a.id === attemptId ||
        a.status === AttemptStatus.submitted ||
        a.status === AttemptStatus.auto_submitted,
    ).length;
    if (doneCount >= SUBJECT_ORDER.length) {
      await this.prisma.student.update({
        where: { id: attempt.studentId },
        data: { status: StudentAssessmentStatus.completed, lastActivityAt: new Date() },
      });
    } else {
      await this.prisma.student.update({
        where: { id: attempt.studentId },
        data: { lastActivityAt: new Date() },
      });
    }

    return {
      completed: true,
      attemptId,
      subject: attempt.subject,
      autoSubmitted,
      score,
      assessmentComplete: doneCount >= SUBJECT_ORDER.length,
    };
  }

  private async buildAttemptPayload(attemptId: string) {
    const attempt = await this.prisma.subjectAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessment: true,
        responses: true,
      },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');

    if (
      attempt.status === AttemptStatus.in_progress &&
      new Date() >= attempt.deadlineAt
    ) {
      return this.finalizeAttempt(attempt.id, true);
    }

    const currentQuestionId = attempt.questionOrder[attempt.currentIndex];
    const question = currentQuestionId
      ? await this.prisma.question.findUnique({ where: { id: currentQuestionId } })
      : null;

    let safeQuestion = null;
    if (question) {
      const content = question.content as QuestionContent;
      const optionOrder =
        ((attempt.optionOrders as Record<string, string[]> | null)?.[question.id] as
          | string[]
          | undefined) || content.options?.map((o) => o.id);
      let options = content.options || [];
      if (optionOrder?.length && options.length) {
        const map = Object.fromEntries(options.map((o) => [o.id, o]));
        options = optionOrder.map((id) => map[id]).filter(Boolean);
      }
      safeQuestion = {
        id: question.id,
        type: question.type,
        content: {
          text: content.text,
          imageUrl: content.imageUrl,
          options,
        },
      };
    }

    const remainingMs = Math.max(0, attempt.deadlineAt.getTime() - Date.now());

    return {
      attempt: {
        id: attempt.id,
        subject: attempt.subject,
        status: attempt.status,
        currentIndex: attempt.currentIndex,
        totalQuestions: attempt.questionOrder.length,
        startedAt: attempt.startedAt,
        deadlineAt: attempt.deadlineAt,
        remainingMs,
        warningMinutes: attempt.assessment.warningMinutes,
      },
      question: safeQuestion,
      answeredCount: attempt.responses.length,
    };
  }

  listActiveSessions(schoolId: string) {
    return this.prisma.subjectAttempt.findMany({
      where: { schoolId, status: AttemptStatus.in_progress },
      include: {
        student: { select: { id: true, name: true, registrationId: true, grade: true } },
        assessment: { select: { id: true, name: true } },
      },
      orderBy: { startedAt: 'desc' },
      take: 100,
    });
  }
}
