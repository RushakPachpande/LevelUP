import { env } from '../config/env.js';
import { prisma } from './prisma.js';
import { applyDisconnectStrategy, finalizeAttempt, isPaused } from './attempt-lifecycle.js';

const SWEEP_INTERVAL_MS = 15_000;

let running = false;
let timer: ReturnType<typeof setInterval> | null = null;

async function sweepOnce() {
  if (running) return;
  running = true;
  try {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - env.HEARTBEAT_TIMEOUT_MS);

    // Deadline expiry for running (non-paused) attempts
    const expired = await prisma.subjectAttempt.findMany({
      where: {
        status: 'in_progress',
        pausedAt: null,
        remainingMs: null,
        deadlineAt: { lte: now },
      },
      select: { id: true },
      take: 100,
    });

    let expiredCount = 0;
    for (const row of expired) {
      await finalizeAttempt(row.id, true);
      expiredCount += 1;
    }

    // Stale heartbeats → TIMER_FUNCTION strategy
    const candidates = await prisma.subjectAttempt.findMany({
      where: {
        status: 'in_progress',
        OR: [
          { lastHeartbeat: { lt: staleBefore } },
          {
            lastHeartbeat: null,
            startedAt: { lt: staleBefore },
          },
        ],
      },
      select: {
        id: true,
        pausedAt: true,
        remainingMs: true,
        status: true,
      },
      take: 100,
    });

    let staleCount = 0;
    for (const row of candidates) {
      if (isPaused(row)) continue;
      await applyDisconnectStrategy(row.id);
      staleCount += 1;
    }

    if (expiredCount > 0 || staleCount > 0) {
      console.debug(
        `[attempt-sweeper] expired=${expiredCount} staleDisconnect=${staleCount}`,
      );
    }
  } catch (err) {
    console.error('[attempt-sweeper] tick failed', err);
  } finally {
    running = false;
  }
}

export function startAttemptSweeper() {
  if (timer) return;
  void sweepOnce();
  timer = setInterval(() => {
    void sweepOnce();
  }, SWEEP_INTERVAL_MS);
  // Don't keep the process alive solely for the sweeper in tests
  if (typeof timer === 'object' && timer && 'unref' in timer) {
    timer.unref();
  }
  console.log(
    `[attempt-sweeper] started interval=${SWEEP_INTERVAL_MS}ms timeout=${env.HEARTBEAT_TIMEOUT_MS}ms`,
  );
}

export function stopAttemptSweeper() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
