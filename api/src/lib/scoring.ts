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

export async function scoreWithOpenRouter(params: {
  apiKey: string;
  model: string;
  questionText: string;
  correctAnswer: unknown;
  studentAnswer: unknown;
}): Promise<{ score: number; feedback: string } | null> {
  if (!params.apiKey) return null;
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: params.model,
        messages: [
          {
            role: 'system',
            content:
              'You grade short student answers. Reply ONLY with JSON: {"score":0to1,"feedback":"..."}.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              question: params.questionText,
              expected: params.correctAnswer,
              student: params.studentAnswer,
            }),
          },
        ],
        temperature: 0,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content ?? '';
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as { score: number; feedback: string };
    return {
      score: Math.max(0, Math.min(1, Number(parsed.score) || 0)),
      feedback: String(parsed.feedback ?? ''),
    };
  } catch {
    return null;
  }
}
