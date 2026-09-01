import { scoreTextHeuristic } from './text-heuristic.js';
import { gradeWithOpenRouter } from './openrouter-grader.js';
import {
  AI_CONFIDENCE_THRESHOLD,
  HEURISTIC_SHORT_CIRCUIT_SCORE,
  type GradingResult,
  type GradingSource,
  type SubjectiveGradeParams,
} from './types.js';

function truncate(value: unknown, max: number): string {
  const s = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

function logSubjectiveGrading(payload: {
  questionId?: string;
  questionType: string;
  expectedAnswer: unknown;
  studentAnswer: unknown;
  heuristicScore: number | null;
  aiConfidence: number | null;
  isCorrect: boolean | null;
  needsReview: boolean;
  source: GradingSource;
}): void {
  console.log(
    '[subjective-grading]',
    JSON.stringify({
      questionId: payload.questionId ?? null,
      questionType: payload.questionType,
      expectedAnswer: truncate(payload.expectedAnswer, 200),
      studentAnswer: truncate(payload.studentAnswer, 200),
      heuristicScore: payload.heuristicScore,
      aiConfidence: payload.aiConfidence,
      isCorrect: payload.isCorrect,
      needsReview: payload.needsReview,
      source: payload.source,
    }),
  );
}

/**
 * Subjective grading pipeline (binary correct/wrong only):
 * 1. Local heuristic short-circuits only very obvious matches (>= 0.95) → correct.
 * 2. If OPENROUTER_API_KEY is set, OpenRouter is the primary semantic evaluator.
 * 3. Trust AI when confidence >= 0.80; otherwise send to manual review.
 * 4. Without API key, inconclusive heuristic → manual review.
 */
export async function gradeSubjectiveAnswer(params: SubjectiveGradeParams): Promise<GradingResult> {
  const heuristic = scoreTextHeuristic(params.correctAnswer, params.studentAnswer);
  const gradeWithAi = params.gradeWithAi ?? gradeWithOpenRouter;

  if (heuristic && heuristic.score >= HEURISTIC_SHORT_CIRCUIT_SCORE) {
    const result: GradingResult = {
      isCorrect: true,
      needsReview: false,
      aiFeedback: heuristic.feedback,
    };
    logSubjectiveGrading({
      questionId: params.questionId,
      questionType: params.questionType,
      expectedAnswer: params.correctAnswer,
      studentAnswer: params.studentAnswer,
      heuristicScore: heuristic.score,
      aiConfidence: null,
      isCorrect: result.isCorrect,
      needsReview: result.needsReview,
      source: 'heuristic',
    });
    return result;
  }

  if (params.apiKey) {
    const ai = await gradeWithAi({
      apiKey: params.apiKey,
      model: params.model,
      questionText: params.questionText,
      questionType: params.questionType,
      correctAnswer: params.correctAnswer,
      studentAnswer: params.studentAnswer,
    });

    if (ai) {
      if (ai.confidence >= AI_CONFIDENCE_THRESHOLD) {
        const result: GradingResult = {
          isCorrect: ai.isCorrect,
          needsReview: false,
          aiFeedback: ai.feedback,
        };
        logSubjectiveGrading({
          questionId: params.questionId,
          questionType: params.questionType,
          expectedAnswer: params.correctAnswer,
          studentAnswer: params.studentAnswer,
          heuristicScore: heuristic?.score ?? null,
          aiConfidence: ai.confidence,
          isCorrect: result.isCorrect,
          needsReview: result.needsReview,
          source: 'openrouter',
        });
        return result;
      }

      const result: GradingResult = {
        isCorrect: null,
        needsReview: true,
        aiFeedback: ai.feedback,
      };
      logSubjectiveGrading({
        questionId: params.questionId,
        questionType: params.questionType,
        expectedAnswer: params.correctAnswer,
        studentAnswer: params.studentAnswer,
        heuristicScore: heuristic?.score ?? null,
        aiConfidence: ai.confidence,
        isCorrect: result.isCorrect,
        needsReview: result.needsReview,
        source: 'openrouter',
      });
      return result;
    }
  }

  const result: GradingResult = {
    isCorrect: null,
    needsReview: true,
    aiFeedback: heuristic?.feedback ?? null,
  };
  logSubjectiveGrading({
    questionId: params.questionId,
    questionType: params.questionType,
    expectedAnswer: params.correctAnswer,
    studentAnswer: params.studentAnswer,
    heuristicScore: heuristic?.score ?? null,
    aiConfidence: null,
    isCorrect: result.isCorrect,
    needsReview: result.needsReview,
    source: 'fallback',
  });
  return result;
}

/** @deprecated Prefer gradeSubjectiveAnswer. */
export async function scoreSubjectiveText(
  params: SubjectiveGradeParams,
): Promise<GradingResult> {
  return gradeSubjectiveAnswer(params);
}

/**
 * Apply an AI grade result using confidence threshold (binary correct/wrong).
 */
export function applyAiGradingResult(ai: {
  isCorrect?: boolean;
  confidence?: number;
  feedback: string;
}): GradingResult {
  const confidence = ai.confidence ?? 0;
  if (confidence >= AI_CONFIDENCE_THRESHOLD && typeof ai.isCorrect === 'boolean') {
    return {
      isCorrect: ai.isCorrect,
      needsReview: false,
      aiFeedback: ai.feedback,
    };
  }
  return {
    isCorrect: null,
    needsReview: true,
    aiFeedback: ai.feedback,
  };
}
