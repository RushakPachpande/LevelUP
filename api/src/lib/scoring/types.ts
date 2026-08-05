export const HEURISTIC_SHORT_CIRCUIT_SCORE = 0.95;
export const AI_CONFIDENCE_THRESHOLD = 0.8;
export const HEURISTIC_PASS_SCORE = 0.65;
/** Minimum Levenshtein similarity for typo / fuzzy keyword matches. */
export const TYPO_SIMILARITY_THRESHOLD = 0.88;

export type GradingSource = 'heuristic' | 'openrouter' | 'fallback';

export type HeuristicResult = {
  score: number;
  confidence: number;
  feedback: string;
  source: 'heuristic';
};

export type AiGradeResult = {
  isCorrect: boolean;
  score: number;
  confidence: number;
  feedback: string;
};

export type GradingResult = {
  isCorrect: boolean | null;
  needsReview: boolean;
  aiScore: number | null;
  aiFeedback: string | null;
};

export type OpenRouterGradeParams = {
  apiKey: string;
  model: string;
  questionText: string;
  questionType?: string;
  correctAnswer: unknown;
  studentAnswer: unknown;
};

export type SubjectiveGradeParams = {
  apiKey: string;
  model: string;
  questionId?: string;
  questionText: string;
  questionType: string;
  correctAnswer: unknown;
  studentAnswer: unknown;
  /** Injected for tests; defaults to OpenRouter client. */
  gradeWithAi?: (params: OpenRouterGradeParams) => Promise<AiGradeResult | null>;
};
