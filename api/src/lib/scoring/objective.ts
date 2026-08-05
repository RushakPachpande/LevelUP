import { QuestionType } from '@prisma/client';

function normalize(value: unknown): unknown {
  if (typeof value === 'string') return value.trim().toLowerCase();
  if (typeof value === 'number') return value;
  if (Array.isArray(value)) return [...value].map(String).map((v) => v.trim().toLowerCase()).sort();
  return value;
}

export function scoreObjective(
  type: QuestionType,
  correctAnswer: unknown,
  answer: unknown,
): { isCorrect: boolean | null; needsReview: boolean } {
  if (type === 'short_text' || type === 'long_text') {
    return { isCorrect: null, needsReview: true };
  }

  if (correctAnswer == null) {
    return { isCorrect: null, needsReview: true };
  }

  const expected = normalize(correctAnswer);
  const given = normalize(answer);

  if (type === 'multiple_mcq' || type === 'image_selection') {
    const a = Array.isArray(expected) ? expected : [expected];
    const b = Array.isArray(given) ? given : [given];
    return {
      isCorrect: JSON.stringify(a) === JSON.stringify(b),
      needsReview: false,
    };
  }

  if (type === 'numerical') {
    const n1 = Number(correctAnswer);
    const n2 = Number(answer);
    return {
      isCorrect: !Number.isNaN(n1) && !Number.isNaN(n2) && Math.abs(n1 - n2) < 1e-9,
      needsReview: false,
    };
  }

  return {
    isCorrect: String(expected) === String(given),
    needsReview: false,
  };
}
