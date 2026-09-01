import { QuestionType } from '@prisma/client';
import { AppError } from './errors.js';

export const COMPREHENSION_OPTION_COUNT = 4;

export function assertPassageBody(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) throw new AppError(400, 'Passage text is required');
  return trimmed;
}

export function assertComprehensionQuestion(input: {
  type: QuestionType;
  passageId?: string | null;
  content: Record<string, unknown>;
  correctAnswer: unknown;
}): void {
  if (input.type === 'comprehension_mcq') {
    if (!input.passageId) {
      throw new AppError(400, 'Reading comprehension questions must belong to a passage');
    }
    const options = Array.isArray(input.content.options)
      ? input.content.options.map((o) => String(o).trim()).filter(Boolean)
      : [];
    if (options.length !== COMPREHENSION_OPTION_COUNT) {
      throw new AppError(400, 'Reading comprehension questions must have exactly 4 options');
    }
    if (typeof input.correctAnswer !== 'string' || !options.includes(input.correctAnswer.trim())) {
      throw new AppError(400, 'Select one correct option that matches an option exactly');
    }
    return;
  }
  if (input.passageId) {
    throw new AppError(400, 'Only reading comprehension questions can be linked to a passage');
  }
}
