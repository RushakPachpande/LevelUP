import { env } from '../config/env.js';

export type TimerFunction = 'pause-timer' | 'start-over' | 'none';

export function getTimerFunction(): TimerFunction {
  return env.TIMER_FUNCTION;
}

/** True when restartCount has exhausted the assessment maxRestarts quota. */
export function isRestartsExhausted(restartCount: number, maxRestarts: number | null | undefined) {
  if (maxRestarts == null) return false;
  return restartCount >= maxRestarts;
}
