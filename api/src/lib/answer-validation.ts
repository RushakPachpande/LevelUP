import type { QuestionType } from '@prisma/client';

export function isAnswerProvided(type: QuestionType, answer: unknown): boolean {
  if (answer == null) return false;

  switch (type) {
    case 'single_mcq':
    case 'true_false':
    case 'image_mcq':
    case 'comprehension_mcq':
      return typeof answer === 'string' && answer.trim().length > 0;

    case 'multiple_mcq':
    case 'image_selection':
      return Array.isArray(answer) && answer.length > 0;

    case 'numerical':
      return typeof answer === 'number' && !Number.isNaN(answer);

    case 'short_text':
    case 'long_text':
      return typeof answer === 'string' && answer.trim().length > 0;

    default:
      return answer != null;
  }
}
