import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { api, API_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { resolveMediaUrl } from '@/lib/media';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ThemeToggle } from '@/components/theme-toggle';
import { cn } from '@/lib/utils';

type CurrentPayload = {
  expired?: boolean;
  completed?: boolean;
  subjectComplete?: boolean;
  autoSubmitted?: boolean;
  heartbeatIntervalMs?: number;
  heartbeatTimeoutMs?: number;
  attempt?: {
    id: string;
    assessmentId?: string;
    status?: string;
    currentIndex: number;
    total: number;
    deadlineAt: string;
    warningMinutes: number;
    subject: { name: string };
    paused?: boolean;
    remainingMs?: number | null;
    tabSwitchCount?: number;
  };
  question?: {
    id: string;
    type: string;
    content: {
      text?: string;
      imageUrl?: string | null;
      options?: string[];
      images?: { id: string; label: string; url?: string | null }[];
    };
  };
  serverNow?: string;
};

type HeartbeatPayload = {
  ok?: boolean;
  status?: string;
  expired?: boolean;
  autoSubmitted?: boolean;
  paused?: boolean;
  deadlineAt?: string;
  remainingMs?: number | null;
  serverNow?: string;
  heartbeatIntervalMs?: number;
};

function tabSwitchTone(count: number) {
  if (count <= 5) return 'border-amber-400/50 bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-100';
  if (count <= 10) return 'border-orange-500/60 bg-orange-100 text-orange-950 dark:bg-orange-950/80 dark:text-orange-100';
  return 'border-red-500 bg-red-100 text-red-950 dark:bg-red-950/90 dark:text-red-50';
}

function timerTone(remainingMs: number | null) {
  if (remainingMs == null) return { className: 'bg-card border-border', pulse: false, strong: false };
  if (remainingMs <= 2 * 60_000) {
    return {
      className: 'border-red-500 bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100',
      pulse: true,
      strong: true,
    };
  }
  if (remainingMs <= 5 * 60_000) {
    return {
      className: 'border-amber-500 bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100',
      pulse: true,
      strong: false,
    };
  }
  return { className: 'bg-card border-border', pulse: false, strong: false };
}

/** Server interprets by TIMER_FUNCTION: pause / void / no-op */
function beaconDisconnect(attemptId: string, token: string) {
  const url = `${API_URL}/api/attempts/${attemptId}/disconnect`;
  try {
    void fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
      keepalive: true,
    });
  } catch {
    // best-effort on unload
  }
}

export function AssessmentPage() {
  const { attemptId } = useParams();
  const { token, user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const startedAt = useRef(Date.now());
  const autoSubmitLock = useRef(false);
  const [answer, setAnswer] = useState<unknown>(null);
  const [selectedMulti, setSelectedMulti] = useState<string[]>([]);
  const [clockOffset, setClockOffset] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);

  const enabled = !!attemptId && !!token && user?.role === 'student';

  const { data, refetch, isLoading } = useQuery({
    queryKey: ['attempt-current', attemptId, user?.id],
    queryFn: () => api<CurrentPayload>(`/api/attempts/${attemptId}/current`, { token }),
    enabled,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (data?.serverNow) {
      setClockOffset(new Date(data.serverNow).getTime() - Date.now());
    }
    startedAt.current = Date.now();
    setAnswer(null);
    setSelectedMulti([]);
    if (typeof data?.attempt?.tabSwitchCount === 'number') {
      setTabSwitchCount(data.attempt.tabSwitchCount);
    }
  }, [data?.question?.id, data?.serverNow, data?.attempt?.tabSwitchCount]);

  const assessmentReturnPath = (assessmentId?: string) =>
    assessmentId ? `/student/assessments/${assessmentId}` : '/student';

  const subjectCompletePath = (assessmentId?: string) =>
    assessmentId
      ? `/student/subject-complete?assessmentId=${encodeURIComponent(assessmentId)}`
      : '/student/subject-complete';

  const invalidateStudentQueries = (assessmentId?: string) => {
    void qc.invalidateQueries({ queryKey: ['student-dashboard', user?.id] });
    if (assessmentId) {
      void qc.invalidateQueries({ queryKey: ['student-assessment', user?.id, assessmentId] });
    }
  };

  const leaveOnServerExpiry = () => {
    const assessmentId = data?.attempt?.assessmentId;
    invalidateStudentQueries(assessmentId);
    nav(subjectCompletePath(assessmentId));
  };

  // Display-only countdown. Expiry navigation is server-driven (heartbeat /current).
  useEffect(() => {
    if (!data?.attempt?.deadlineAt || !enabled) return;
    if (data.attempt.paused) {
      setRemainingMs(data.attempt.remainingMs ?? 0);
      return;
    }

    const tick = () => {
      const now = Date.now() + clockOffset;
      const left = new Date(data.attempt!.deadlineAt).getTime() - now;
      setRemainingMs(left);
      if (left <= 0 && !autoSubmitLock.current) {
        autoSubmitLock.current = true;
        void api<CurrentPayload>(`/api/attempts/${attemptId}/current`, { token })
          .then((res) => {
            if (res.expired || res.autoSubmitted || res.completed) {
              leaveOnServerExpiry();
              return;
            }
            if (res.attempt?.deadlineAt) {
              const nextLeft =
                new Date(res.attempt.deadlineAt).getTime() - (Date.now() + clockOffset);
              setRemainingMs(Math.max(0, nextLeft));
              if (res.serverNow) {
                setClockOffset(new Date(res.serverNow).getTime() - Date.now());
              }
            }
            autoSubmitLock.current = false;
          })
          .catch(() => {
            autoSubmitLock.current = false;
          });
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [
    data?.attempt?.deadlineAt,
    data?.attempt?.paused,
    data?.attempt?.remainingMs,
    clockOffset,
    attemptId,
    token,
    nav,
    enabled,
    qc,
    user?.id,
  ]);

  // Primary disconnect detection: heartbeat while attempt is running
  useEffect(() => {
    if (!enabled || !attemptId || !token) return;
    if (data?.attempt?.paused) return;

    const intervalMs = data?.heartbeatIntervalMs ?? 20_000;

    const beat = () => {
      void api<HeartbeatPayload>(`/api/attempts/${attemptId}/heartbeat`, {
        method: 'POST',
        token,
        body: '{}',
      })
        .then((res) => {
          if (res.serverNow) {
            setClockOffset(new Date(res.serverNow).getTime() - Date.now());
          }
          if (res.expired || res.autoSubmitted || res.status === 'auto_submitted' || res.status === 'submitted') {
            leaveOnServerExpiry();
            return;
          }
          if (res.status === 'paused' || res.paused || res.status === 'voided') {
            // Confirm via /current before bouncing — avoids a single race heartbeat after remount
            void refetch()
              .then((result) => {
                const cur = result.data;
                if (cur?.attempt && !cur.expired && !cur.completed) {
                  return;
                }
                const aid = cur?.attempt?.assessmentId ?? data?.attempt?.assessmentId;
                invalidateStudentQueries(aid);
                nav(assessmentReturnPath(aid));
              })
              .catch(() => {
                const aid = data?.attempt?.assessmentId;
                invalidateStudentQueries(aid);
                nav(assessmentReturnPath(aid));
              });
            return;
          }
          if (typeof res.remainingMs === 'number') {
            setRemainingMs(res.remainingMs);
          } else if (res.deadlineAt) {
            const left = new Date(res.deadlineAt).getTime() - (Date.now() + clockOffset);
            setRemainingMs(Math.max(0, left));
          }
        })
        .catch(() => undefined);
    };

    beat();
    const id = setInterval(beat, intervalMs);
    return () => clearInterval(id);
  }, [
    attemptId,
    token,
    enabled,
    data?.attempt?.paused,
    data?.heartbeatIntervalMs,
    clockOffset,
    nav,
    qc,
    user?.id,
    refetch,
  ]);

  // Disconnect beacon on unload / offline only — not on React effect teardown
  // (Strict Mode remount + SPA unmount must not void a live attempt).
  useEffect(() => {
    if (!enabled || !attemptId || !token) return;

    const pause = () => beaconDisconnect(attemptId, token);

    const onOffline = () => {
      pause();
    };
    const onPageHide = () => {
      pause();
    };
    const onBeforeUnload = () => {
      pause();
    };
    const onOnline = () => {
      void refetch();
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('online', onOnline);
    };
  }, [attemptId, token, enabled, refetch]);

  // Tab switch: count only (does not pause)
  useEffect(() => {
    if (!enabled) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        api<{ tabSwitchCount?: number }>(`/api/attempts/${attemptId}/event`, {
          method: 'POST',
          token,
          body: JSON.stringify({ type: 'tab_blur', meta: { at: new Date().toISOString() } }),
        })
          .then((res) => {
            if (typeof res.tabSwitchCount === 'number') setTabSwitchCount(res.tabSwitchCount);
            else setTabSwitchCount((c) => c + 1);
          })
          .catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    const blockPaste = (e: ClipboardEvent) => e.preventDefault();
    document.addEventListener('paste', blockPaste);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('paste', blockPaste);
    };
  }, [attemptId, token, enabled]);

  const submitMut = useMutation({
    mutationFn: async () => {
      const payload =
        data?.question?.type === 'multiple_mcq' || data?.question?.type === 'image_selection'
          ? selectedMulti
          : answer;
      return api<{ subjectComplete?: boolean; expired?: boolean }>(`/api/attempts/${attemptId}/answer`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          answer: payload,
          timeSpentMs: Date.now() - startedAt.current,
          browser: navigator.userAgent,
          device: /Mobi|Android/i.test(navigator.userAgent) ? 'mobile' : 'desktop',
          networkState: (navigator as Navigator & { connection?: { effectiveType?: string } }).connection
            ?.effectiveType,
        }),
      });
    },
    onSuccess: async (res) => {
      if (res.expired || res.subjectComplete) {
        const assessmentId = data?.attempt?.assessmentId;
        invalidateStudentQueries(assessmentId);
        nav(subjectCompletePath(assessmentId));
        return;
      }
      refetch();
    },
  });

  const timerLabel = useMemo(() => {
    if (remainingMs == null) return '--:--';
    const s = Math.max(0, Math.floor(remainingMs / 1000));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }, [remainingMs]);

  const tone = timerTone(remainingMs);

  if (!user || user.role !== 'student') return <Navigate to="/login" replace />;
  if (data?.expired || data?.completed) {
    const aid = data?.attempt?.assessmentId;
    return (
      <Navigate
        to={
          aid
            ? `/student/subject-complete?assessmentId=${encodeURIComponent(aid)}`
            : '/student/subject-complete'
        }
        replace
      />
    );
  }

  const q = data?.question;
  const progressLabel = `Q ${(data?.attempt?.currentIndex ?? 0) + 1}/${data?.attempt?.total ?? '—'}`;

  return (
    <div className="relative min-h-svh overflow-x-hidden text-foreground" onCopy={(e) => e.preventDefault()}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 10% -10%, var(--bg-glow-1), transparent 55%), radial-gradient(ellipse 60% 40% at 90% 0%, var(--bg-glow-2), transparent 50%), var(--background)',
        }}
      />

      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{data?.attempt?.subject.name}</p>
            <p className="text-xs text-muted-foreground">{progressLabel}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            {tabSwitchCount > 0 ? (
              <div
                className={cn(
                  'rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums',
                  tabSwitchTone(tabSwitchCount),
                )}
              >
                Tab switches: {tabSwitchCount}
              </div>
            ) : null}
            <motion.div
              className={cn('rounded-lg border px-3 py-2 font-mono text-lg tabular-nums', tone.className)}
              animate={
                tone.pulse
                  ? tone.strong
                    ? { scale: [1, 1.06, 1], opacity: [1, 0.85, 1] }
                    : { scale: [1, 1.03, 1] }
                  : { scale: 1 }
              }
              transition={
                tone.pulse
                  ? { duration: tone.strong ? 0.7 : 1.2, repeat: Infinity, ease: 'easeInOut' }
                  : undefined
              }
            >
              {data?.attempt?.paused ? 'Paused' : timerLabel}
            </motion.div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        {data?.attempt?.paused ? (
          <p className="mb-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            Connection paused — timer resumes when you reconnect.
          </p>
        ) : null}

        <Card className="border-border/80 shadow-sm">
          <CardContent className="space-y-4 pt-5">
            {isLoading ? <p className="text-muted-foreground">Loading question…</p> : null}
            {q ? (
              <div className="space-y-4">
                <h1 className="font-display text-2xl font-semibold leading-snug">{q.content.text}</h1>
                {q.content.imageUrl ? (
                  <img
                    src={resolveMediaUrl(q.content.imageUrl) ?? ''}
                    alt=""
                    className="max-h-64 w-full rounded-lg border border-border object-contain"
                  />
                ) : null}

                {(q.type === 'single_mcq' || q.type === 'true_false' || q.type === 'image_mcq') &&
                  q.content.options?.map((opt) => (
                    <label
                      key={opt}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 hover:bg-accent"
                    >
                      <input
                        type="radio"
                        name="opt"
                        checked={answer === opt}
                        onChange={() => setAnswer(opt)}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}

                {q.type === 'multiple_mcq' &&
                  q.content.options?.map((opt) => (
                    <label
                      key={opt}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMulti.includes(opt)}
                        onChange={(e) => {
                          setSelectedMulti((prev) =>
                            e.target.checked ? [...prev, opt] : prev.filter((x) => x !== opt),
                          );
                        }}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}

                {q.type === 'image_selection' &&
                  q.content.images?.map((img) => (
                    <label
                      key={img.id}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMulti.includes(img.id)}
                        onChange={(e) => {
                          setSelectedMulti((prev) =>
                            e.target.checked ? [...prev, img.id] : prev.filter((x) => x !== img.id),
                          );
                        }}
                      />
                      {img.url ? (
                        <img
                          src={resolveMediaUrl(img.url) ?? ''}
                          alt={img.label}
                          className="h-16 w-16 rounded object-cover"
                        />
                      ) : null}
                      <span>{img.label}</span>
                    </label>
                  ))}

                {q.type === 'numerical' && (
                  <Input
                    type="number"
                    value={answer == null ? '' : String(answer)}
                    onChange={(e) => setAnswer(e.target.value === '' ? null : Number(e.target.value))}
                  />
                )}

                {(q.type === 'short_text' || q.type === 'long_text') && (
                  <textarea
                    className="min-h-28 w-full rounded-lg border border-input bg-card p-3 text-foreground"
                    value={answer == null ? '' : String(answer)}
                    onChange={(e) => setAnswer(e.target.value)}
                    onPaste={(e) => e.preventDefault()}
                  />
                )}

                <Button
                  className="w-full sm:w-auto"
                  disabled={submitMut.isPending || data?.attempt?.paused}
                  onClick={() => submitMut.mutate()}
                >
                  {submitMut.isPending ? 'Saving…' : 'Submit & next'}
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
