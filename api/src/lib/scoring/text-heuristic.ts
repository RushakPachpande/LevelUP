import { normalizeText, normalizeTextCompact } from './text-normalize.js';
import { similarity } from './text-similarity.js';
import { TYPO_SIMILARITY_THRESHOLD, type HeuristicResult } from './types.js';

/**
 * High-confidence-only local matcher. Returns a result only for extremely
 * obvious matches so OpenRouter can handle semantic paraphrases.
 * Does NOT approve paraphrases that omit the expected keyword/concept.
 */
export function scoreTextHeuristic(expected: unknown, student: unknown): HeuristicResult | null {
  const exp = normalizeText(expected);
  const stu = normalizeText(student);
  if (!exp || !stu) return null;

  const expCompact = normalizeTextCompact(expected);
  const stuCompact = normalizeTextCompact(student);
  if (!expCompact || !stuCompact) return null;

  if (exp === stu || expCompact === stuCompact) {
    return {
      score: 1,
      confidence: 1,
      feedback: 'Exact match (normalized).',
      source: 'heuristic',
    };
  }

  // Whole-answer typo on compact form (e.g. photsynthesis ≈ photosynthesis).
  const wholeSim = similarity(expCompact, stuCompact);
  if (wholeSim >= TYPO_SIMILARITY_THRESHOLD) {
    return {
      score: Math.max(0.95, wholeSim),
      confidence: 1,
      feedback: 'Correct. Minor spelling mistakes ignored.',
      source: 'heuristic',
    };
  }

  // Expected keyword/phrase appears as compact substring in a longer answer.
  if (expCompact.length >= 4 && stuCompact.includes(expCompact)) {
    return {
      score: 0.95,
      confidence: 1,
      feedback: 'Correct. Expected concept present in answer.',
      source: 'heuristic',
    };
  }

  // Fuzzy keyword: best token (or sliding compact token) similar to expected.
  if (expCompact.length >= 4) {
    const tokens = stu.split(' ').filter((t) => t.length >= 3);
    let best = 0;
    for (const token of tokens) {
      const tokenCompact = token.replace(/\s+/g, '');
      best = Math.max(best, similarity(tokenCompact, expCompact));
      // Also compare multi-token windows that approximate expected length.
    }
    // Sliding windows of consecutive tokens whose compact length is near expected.
    for (let i = 0; i < tokens.length; i++) {
      let window = '';
      for (let j = i; j < tokens.length; j++) {
        window += tokens[j];
        if (window.length > expCompact.length * 1.5) break;
        if (Math.abs(window.length - expCompact.length) <= Math.max(3, Math.floor(expCompact.length * 0.25))) {
          best = Math.max(best, similarity(window, expCompact));
        }
      }
    }
    if (best >= TYPO_SIMILARITY_THRESHOLD) {
      return {
        score: 0.93,
        confidence: 1,
        feedback: 'Correct. Minor spelling mistakes ignored.',
        source: 'heuristic',
      };
    }
  }

  return null;
}
