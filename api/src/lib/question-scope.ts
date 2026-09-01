import type { Prisma } from '@prisma/client';

/** Scope questions/passages to an assessment, including legacy rows with null assessmentId. */
export function assessmentQuestionScope(
  assessmentId: string | undefined,
): Prisma.QuestionWhereInput | undefined {
  if (!assessmentId) return undefined;
  return {
    OR: [{ assessmentId }, { assessmentId: null }],
  };
}

export function assessmentPassageScope(
  assessmentId: string | undefined,
): Prisma.PassageWhereInput | undefined {
  if (!assessmentId) return undefined;
  return {
    OR: [{ assessmentId }, { assessmentId: null }],
  };
}

/** Question pool for a student attempt: scoped to assessment + legacy fallback. */
export function attemptQuestionWhere(input: {
  schoolId: string;
  gradeId: string;
  subjectId: string;
  assessmentId: string;
}): Prisma.QuestionWhereInput {
  return {
    schoolId: input.schoolId,
    gradeId: input.gradeId,
    subjectId: input.subjectId,
    status: 'active',
    OR: [{ assessmentId: input.assessmentId }, { assessmentId: null }],
  };
}
