export const HEURISTIC_SHORT_CIRCUIT_SCORE = 0.95;
export const AI_CONFIDENCE_THRESHOLD = 0.8;
/** Internal heuristic threshold used only for short-circuit matches (binary pass). */
export const HEURISTIC_PASS_SCORE = 0.65;
/** Minimum Levenshtein similarity for typo / fuzzy keyword matches. */
export const TYPO_SIMILARITY_THRESHOLD = 0.88;

export type GradingSource = 'heuristic' | 'openrouter' | 'fallback';

export type HeuristicResult = {
  /** Internal match strength 0–1; not persisted. Used only for short-circuit. */
  score: number;
  confidence: number;
  feedback: string;
  source: 'heuristic';
};

export type AiGradeResult = {
  isCorrect: boolean;
  confidence: number;
  feedback: string;
};

export type GradingResult = {
  isCorrect: boolean | null;
  needsReview: boolean;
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
