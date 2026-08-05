/** Session key: entering = SPA nav from Start; active = quiz in progress (F5 detection). */
export function quizSessionKey(attemptId: string) {
  return `levelup-quiz:${attemptId}`;
}

function promotedKey(attemptId: string) {
  return `levelup-quiz-promoted:${attemptId}`;
}

/** Grace window to ignore Strict Mode's immediate remount after entering → active. */
const STRICT_MODE_GRACE_MS = 500;

export function markQuizEntering(attemptId: string) {
  sessionStorage.setItem(quizSessionKey(attemptId), 'entering');
  sessionStorage.removeItem(promotedKey(attemptId));
}

/** Promote entering → active; records timestamp so Strict Mode remount is not treated as F5. */
export function promoteQuizSession(attemptId: string) {
  sessionStorage.setItem(quizSessionKey(attemptId), 'active');
  sessionStorage.setItem(promotedKey(attemptId), String(Date.now()));
}

export function markQuizActive(attemptId: string) {
  promoteQuizSession(attemptId);
}

export function clearQuizSession(attemptId: string) {
  sessionStorage.removeItem(quizSessionKey(attemptId));
  sessionStorage.removeItem(promotedKey(attemptId));
}

/**
 * True only when the student reloaded the tab while this attempt was already active.
 * Ignores React Strict Mode's second mount right after SPA navigation from Start.
 */
export function isQuizPageReload(attemptId: string) {
  const status = sessionStorage.getItem(quizSessionKey(attemptId));
  if (status !== 'active') return false;
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (nav?.type !== 'reload') return false;

  const promotedAt = sessionStorage.getItem(promotedKey(attemptId));
  if (promotedAt) {
    const age = Date.now() - Number(promotedAt);
    if (age < STRICT_MODE_GRACE_MS) {
      sessionStorage.removeItem(promotedKey(attemptId));
      return false;
    }
  }
  return true;
}
