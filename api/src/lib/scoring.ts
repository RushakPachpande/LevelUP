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

/** Lowercase, strip punctuation, collapse whitespace. */
export function normalizeText(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function similarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const dist = levenshtein(a, b);
  return 1 - dist / Math.max(a.length, b.length);
}

/**
 * Cheap local check for clear paraphrases / typos before calling the AI.
 * Returns a score when confident; null when inconclusive.
 */
export function scoreTextHeuristic(
  expected: unknown,
  student: unknown,
): { score: number; feedback: string } | null {
  const exp = normalizeText(expected);
  const stu = normalizeText(student);
  if (!exp || !stu) return null;

  if (exp === stu) {
    return { score: 1, feedback: 'Exact match (normalized).' };
  }

  // Expected keyword/phrase appears inside a longer student sentence.
  if (stu.includes(exp) || (exp.length >= 4 && stu.split(' ').some((w) => similarity(w, exp) >= 0.85))) {
    return { score: 0.95, feedback: 'Matched expected answer (local).' };
  }

  // Student answer is a short typo of the expected phrase.
  const sim = similarity(exp, stu);
  if (sim >= 0.85) {
    return { score: sim, feedback: 'Matched expected answer with minor spelling difference (local).' };
  }

  // Token overlap: most expected tokens appear (fuzzy) in student answer.
  const expTokens = exp.split(' ').filter((t) => t.length > 2);
  if (expTokens.length >= 1) {
    const stuTokens = stu.split(' ');
    const hit = expTokens.filter((t) => stuTokens.some((s) => s.includes(t) || similarity(s, t) >= 0.85));
    const ratio = hit.length / expTokens.length;
    if (ratio >= 0.9 && expTokens.length <= 4) {
      return { score: 0.9, feedback: 'Matched expected keywords (local).' };
    }
  }

  return null;
}

export function applyTextScoreBands(score: number): {
  isCorrect: boolean | null;
  needsReview: boolean;
} {
  if (score >= 0.65) return { isCorrect: true, needsReview: false };
  if (score <= 0.35) return { isCorrect: false, needsReview: false };
  return { isCorrect: null, needsReview: true };
}

export async function scoreWithOpenRouter(params: {
  apiKey: string;
  model: string;
  questionText: string;
  questionType?: 'short_text' | 'long_text' | string;
  correctAnswer: unknown;
  studentAnswer: unknown;
}): Promise<{ score: number; feedback: string } | null> {
  if (!params.apiKey) return null;
  try {
    const kind = params.questionType === 'long_text' ? 'long' : 'short';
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
            content: [
              'You are an exam grader for school assessments.',
              'Grade by MEANING, not exact wording.',
              'Accept paraphrases, synonyms, and different sentence structure that convey the same idea.',
              'Tolerate minor spelling mistakes and typos (e.g. Photosyntheses ≈ Photosynthesis).',
              kind === 'short'
                ? 'For short answers, the core concept/keyword must be present or clearly implied.'
                : 'For longer answers, award credit if the main points match the expected answer even if phrasing differs.',
              'Score from 0 to 1 (1 = fully correct, 0 = wrong/off-topic).',
              'Reply ONLY with JSON: {"score":0to1,"feedback":"brief reason"}.',
            ].join(' '),
          },
          {
            role: 'user',
            content: JSON.stringify({
              question: params.questionText,
              expected: params.correctAnswer,
              student: params.studentAnswer,
              type: kind,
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

/** Full subjective pipeline: heuristic → AI → pass/fail/review bands. */
export async function scoreSubjectiveText(params: {
  apiKey: string;
  model: string;
  questionText: string;
  questionType: QuestionType;
  correctAnswer: unknown;
  studentAnswer: unknown;
}): Promise<{
  isCorrect: boolean | null;
  needsReview: boolean;
  aiScore: number | null;
  aiFeedback: string | null;
}> {
  const heuristic = scoreTextHeuristic(params.correctAnswer, params.studentAnswer);
  if (heuristic && heuristic.score >= 0.85) {
    const band = applyTextScoreBands(heuristic.score);
    return {
      ...band,
      aiScore: heuristic.score,
      aiFeedback: heuristic.feedback,
    };
  }

  if (params.apiKey) {
    const ai = await scoreWithOpenRouter({
      apiKey: params.apiKey,
      model: params.model,
      questionText: params.questionText,
      questionType: params.questionType,
      correctAnswer: params.correctAnswer,
      studentAnswer: params.studentAnswer,
    });
    if (ai) {
      const band = applyTextScoreBands(ai.score);
      return {
        ...band,
        aiScore: ai.score,
        aiFeedback: ai.feedback,
      };
    }
  }

  return {
    isCorrect: null,
    needsReview: true,
    aiScore: heuristic?.score ?? null,
    aiFeedback: heuristic?.feedback ?? null,
  };
}
