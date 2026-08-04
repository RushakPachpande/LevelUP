import { prisma } from './prisma.js';
import { finalizeAttempt } from './attempt-lifecycle.js';

const SWEEP_INTERVAL_MS = 15_000;

let running = false;
let timer: ReturnType<typeof setInterval> | null = null;

async function sweepOnce() {
  if (running) return;
  running = true;
  try {
    const now = new Date();

    // Deadline expiry for running attempts → auto-submit
    const expired = await prisma.subjectAttempt.findMany({
      where: {
        status: 'in_progress',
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

    if (expiredCount > 0) {
      console.debug(`[attempt-sweeper] expired=${expiredCount}`);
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
  console.log(`[attempt-sweeper] started interval=${SWEEP_INTERVAL_MS}ms`);
}

export function stopAttemptSweeper() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
