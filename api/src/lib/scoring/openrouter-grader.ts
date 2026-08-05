import { normalizeText } from './text-normalize.js';
import type { AiGradeResult, OpenRouterGradeParams } from './types.js';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

function buildSystemPrompt(kind: 'short' | 'long'): string {
  const lengthRules =
    kind === 'short'
      ? [
          'SHORT ANSWER rules:',
          '- The core concept or keyword must be present or clearly implied.',
          '- Accept the concept embedded in a full sentence.',
          '- Accept synonyms and paraphrases that convey the same idea.',
          '- Reject answers that name a different concept.',
        ].join(' ')
      : [
          'LONG ANSWER rules:',
          '- Evaluate factual correctness, completeness, relevance, and key concepts.',
          '- Award partial credit (fractional score) when some but not all points are covered.',
          '- Students may explain in their own words; do not require exact wording.',
          '- Penalize major omissions and irrelevant content.',
        ].join(' ');

  return [
    'You are an experienced school exam examiner grading free-text answers.',
    'Grade by MEANING, not exact wording.',
    'Ignore capitalization, punctuation, spacing differences, and minor spelling mistakes.',
    'Accept synonyms, paraphrases, and longer answers that contain the expected concept.',
    'Understand implied meaning when the student clearly expresses the same idea.',
    'Reject incorrect concepts and unrelated answers.',
    lengthRules,
    'Score from 0 to 1 (1 = fully correct, 0 = wrong or off-topic).',
    'confidence is how sure you are of this judgment (0 to 1).',
    'isCorrect should be true when the answer deserves a passing mark for this question.',
    'Feedback must be short and meaningful (one sentence).',
    '',
    'Examples (question: "Why do plants need sunlight?", expected: "Photosynthesis"):',
    'POSITIVE — mark correct:',
    '- "Photosynthesis" → correct',
    '- "photosynthesis" / "PHOTOSYNTHESIS" / "Photo Synthesis" → correct (ignore case/spacing)',
    '- "photsynthesis" / "photosyntheses" → correct (minor typo)',
    '- "Plants need sunlight for photosynthesis." → correct',
    '- "They require sunlight for photosynthesis." → correct',
    '- "Plants use sunlight to make food." → correct (valid paraphrase of photosynthesis)',
    '- "Sunlight is needed so plants can perform photosynthesis." → correct',
    '- "Plants prepare their food using sunlight." → correct (implied photosynthesis)',
    'NEGATIVE — mark incorrect:',
    '- "Respiration" → incorrect (wrong concept)',
    '- "To absorb oxygen" → incorrect',
    '- "Because they need water" → incorrect (unrelated)',
    '- "Reproduction" → incorrect',
    '- "I do not know" / blank / off-topic → incorrect',
    '',
    'Reply ONLY with valid JSON (no markdown):',
    '{"isCorrect":true|false,"score":0to1,"confidence":0to1,"feedback":"brief reason"}',
  ].join('\n');
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function parseAiResponse(content: string): AiGradeResult | null {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as {
      isCorrect?: unknown;
      score?: unknown;
      confidence?: unknown;
      feedback?: unknown;
    };
    if (typeof parsed.isCorrect !== 'boolean') return null;
    const score = clamp01(Number(parsed.score));
    const confidence = clamp01(Number(parsed.confidence));
    if (Number.isNaN(Number(parsed.score)) || Number.isNaN(Number(parsed.confidence))) {
      return null;
    }
    return {
      isCorrect: parsed.isCorrect,
      score,
      confidence,
      feedback: String(parsed.feedback ?? '').trim() || (parsed.isCorrect ? 'Correct.' : 'Incorrect.'),
    };
  } catch {
    return null;
  }
}

async function callOpenRouterOnce(params: OpenRouterGradeParams): Promise<{
  ok: boolean;
  content: string | null;
  httpStatus?: number;
  error?: string;
}> {
  const kind = params.questionType === 'long_text' ? 'long' : 'short';
  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: params.model,
      messages: [
        { role: 'system', content: buildSystemPrompt(kind) },
        {
          role: 'user',
          content: JSON.stringify({
            question: params.questionText,
            expected: params.correctAnswer,
            student: params.studentAnswer,
            type: kind,
            normalizedExpected: normalizeText(params.correctAnswer),
            normalizedStudent: normalizeText(params.studentAnswer),
          }),
        },
      ],
      temperature: 0,
    }),
  });

  if (!res.ok) {
    const bodySnippet = (await res.text().catch(() => '')).slice(0, 300);
    return { ok: false, content: null, httpStatus: res.status, error: bodySnippet };
  }

  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return { ok: true, content: data.choices?.[0]?.message?.content ?? '' };
}

/**
 * Grade a subjective answer via OpenRouter.
 * Retries once on malformed JSON. Does not retry HTTP failures.
 */
export async function gradeWithOpenRouter(params: OpenRouterGradeParams): Promise<AiGradeResult | null> {
  if (!params.apiKey) return null;

  const questionType = params.questionType ?? 'short_text';

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await callOpenRouterOnce(params);
      if (!result.ok) {
        console.error('[openrouter-grader]', {
          message: 'HTTP error',
          httpStatus: result.httpStatus,
          bodySnippet: result.error,
          questionType,
        });
        return null;
      }

      const parsed = parseAiResponse(result.content ?? '');
      if (parsed) return parsed;

      console.error('[openrouter-grader]', {
        message: attempt === 0 ? 'Malformed JSON; retrying once' : 'Malformed JSON after retry',
        questionType,
        contentSnippet: (result.content ?? '').slice(0, 200),
      });
      if (attempt === 0) continue;
      return null;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[openrouter-grader]', { message, questionType, attempt });
      if (attempt === 0) continue;
      return null;
    }
  }

  return null;
}

/** @deprecated Prefer gradeWithOpenRouter; kept for barrel compatibility. */
export async function scoreWithOpenRouter(
  params: OpenRouterGradeParams,
): Promise<{ score: number; feedback: string; confidence?: number; isCorrect?: boolean } | null> {
  const result = await gradeWithOpenRouter(params);
  if (!result) return null;
  return {
    score: result.score,
    feedback: result.feedback,
    confidence: result.confidence,
    isCorrect: result.isCorrect,
  };
}
