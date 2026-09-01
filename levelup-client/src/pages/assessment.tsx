import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { resolveMediaUrl } from '@/lib/media';
import {
  clearQuizSession,
  isQuizPageReload,
  promoteQuizSession,
  quizSessionKey,
} from '@/lib/quiz-session';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ThemeToggle } from '@/components/theme-toggle';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

function hasValidAnswer(type: string | undefined, answer: unknown, selectedMulti: string[]): boolean {
  if (!type) return false;
  if (type === 'multiple_mcq' || type === 'image_selection') return selectedMulti.length > 0;
  if (type === 'numerical') return typeof answer === 'number' && !Number.isNaN(answer);
  if (type === 'short_text' || type === 'long_text') {
    return typeof answer === 'string' && answer.trim().length > 0;
  }
  return answer != null && String(answer).trim().length > 0;
}

function applyExistingAnswer(
  type: string,
  existing: unknown,
): { answer: unknown; selectedMulti: string[] } {
  if (type === 'multiple_mcq' || type === 'image_selection') {
    return {
      answer: null,
      selectedMulti: Array.isArray(existing) ? existing.map(String) : [],
    };
  }
  return { answer: existing ?? null, selectedMulti: [] };
}

type CurrentPayload = {
  expired?: boolean;
  completed?: boolean;
  subjectComplete?: boolean;
  autoSubmitted?: boolean;
  existingAnswer?: unknown;
  hasExistingAnswer?: boolean;
  attempt?: {
    id: string;
    assessmentId?: string;
    status?: string;
    currentIndex: number;
    total: number;
    deadlineAt: string;
    warningMinutes: number;
    allowPrevious?: boolean;
    subject: { name: string };
    remainingMs?: number | null;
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
  passage?: { id: string; title?: string | null; body: string };
  passageMeta?: { indexInPassage: number; totalInPassage: number };
  serverNow?: string;
};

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

export function AssessmentPage() {
  const { attemptId } = useParams();
  const { token, user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const startedAt = useRef(Date.now());
  const autoSubmitLock = useRef(false);
  const reloadHandled = useRef(false);
  const [answer, setAnswer] = useState<unknown>(null);
  const [selectedMulti, setSelectedMulti] = useState<string[]>([]);
  const [clockOffset, setClockOffset] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [reloadExit, setReloadExit] = useState(false);

  const enabled = !!attemptId && !!token && user?.role === 'student' && !reloadExit;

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
    const qType = data?.question?.type;
    if (!qType) {
      setAnswer(null);
      setSelectedMulti([]);
      return;
    }
    const filled = applyExistingAnswer(qType, data?.existingAnswer ?? null);
    setAnswer(filled.answer);
    setSelectedMulti(filled.selectedMulti);
  }, [data?.question?.id, data?.serverNow, data?.existingAnswer]);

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
    if (attemptId) clearQuizSession(attemptId);
    invalidateStudentQueries(assessmentId);
    nav(subjectCompletePath(assessmentId));
  };

  // Browser reload on the quiz page = exit (not reload on other pages earlier in the session).
  useEffect(() => {
    if (!attemptId || !token || user?.role !== 'student') return;
    if (reloadHandled.current) return;

    const status = sessionStorage.getItem(quizSessionKey(attemptId));
    if (status === 'entering') {
      promoteQuizSession(attemptId);
      return;
    }

    if (!isQuizPageReload(attemptId)) return;

    reloadHandled.current = true;
    setReloadExit(true);
    clearQuizSession(attemptId);

    void api<{ discarded?: boolean; expired?: boolean; assessmentId?: string }>(
      `/api/attempts/${attemptId}/discard`,
      { method: 'POST', token, body: '{}' },
    )
      .then((res) => {
        invalidateStudentQueries(res.assessmentId);
        if (res.expired) {
          nav(subjectCompletePath(res.assessmentId), { replace: true });
          return;
        }
        nav(assessmentReturnPath(res.assessmentId), { replace: true });
      })
      .catch(() => {
        nav('/student', { replace: true });
      });
  }, [attemptId, token, user?.role, nav, qc, user?.id]);

  // Display-only countdown. Expiry navigation is server-driven via /current.
  useEffect(() => {
    if (!data?.attempt?.deadlineAt || !enabled) return;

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
  }, [data?.attempt?.deadlineAt, clockOffset, attemptId, token, nav, enabled, qc, user?.id]);

  // Block paste on the assessment surface
  useEffect(() => {
    if (!enabled) return;
    const blockPaste = (e: ClipboardEvent) => e.preventDefault();
    document.addEventListener('paste', blockPaste);
    return () => document.removeEventListener('paste', blockPaste);
  }, [enabled]);

  const previousMut = useMutation({
    mutationFn: () =>
      api(`/api/attempts/${attemptId}/previous`, { method: 'POST', token, body: '{}' }),
    onSuccess: () => refetch(),
    onError: (e: Error) => toast.error(e.message || 'Could not go back'),
  });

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
        if (attemptId) clearQuizSession(attemptId);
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
  if (reloadExit) {
    return (
      <div className="flex min-h-svh items-center justify-center text-muted-foreground">
        Leaving assessment…
      </div>
    );
  }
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
  const passage = data?.passage;
  const canGoPrevious = Boolean(data?.attempt?.allowPrevious && (data?.attempt?.currentIndex ?? 0) > 0);
  const answerValid = hasValidAnswer(q?.type, answer, selectedMulti);
  const progressLabel = `Q ${(data?.attempt?.currentIndex ?? 0) + 1}/${data?.attempt?.total ?? '—'}`;
  const passageProgress =
    data?.passageMeta != null
      ? `Passage question ${data.passageMeta.indexInPassage} of ${data.passageMeta.totalInPassage}`
      : null;
  const layoutWidth = passage ? 'max-w-6xl' : 'max-w-3xl';

  return (
    <div
      className="relative min-h-svh select-none overflow-x-hidden text-foreground"
      onCopy={(e) => e.preventDefault()}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 10% -10%, var(--bg-glow-1), transparent 55%), radial-gradient(ellipse 60% 40% at 90% 0%, var(--bg-glow-2), transparent 50%), var(--background)',
        }}
      />

      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/90 backdrop-blur">
        <div className={cn('mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6', layoutWidth)}>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{data?.attempt?.subject.name}</p>
            <p className="text-xs text-muted-foreground">
              {progressLabel}
              {passageProgress ? ` · ${passageProgress}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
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
              {timerLabel}
            </motion.div>
          </div>
        </div>
      </header>

      <main className={cn('mx-auto w-full px-4 py-6 sm:px-6', layoutWidth)}>
        <Card className="border-border/80 shadow-sm">
          <CardContent className="space-y-4 pt-5">
            {isLoading ? <p className="text-muted-foreground">Loading question…</p> : null}
            {q ? (
              <div className={cn(passage ? 'grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]' : 'space-y-4')}>
                {passage ? (
                  <section className="max-h-[40vh] overflow-y-auto rounded-lg border border-border bg-muted/30 p-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-8rem)]">
                    {passage.title ? (
                      <h2 className="mb-2 font-display text-lg font-semibold">{passage.title}</h2>
                    ) : (
                      <h2 className="mb-2 text-sm font-medium text-muted-foreground">Passage</h2>
                    )}
                    <p className="whitespace-pre-wrap text-base leading-relaxed text-foreground">{passage.body}</p>
                  </section>
                ) : null}
                <div className="space-y-4">
                <h1 className="font-display text-2xl font-semibold leading-snug">{q.content.text}</h1>
                {q.content.imageUrl ? (
                  <img
                    src={resolveMediaUrl(q.content.imageUrl) ?? ''}
                    alt=""
                    className="max-h-64 w-full rounded-lg border border-border object-contain"
                  />
                ) : null}

                {(q.type === 'single_mcq' ||
                  q.type === 'true_false' ||
                  q.type === 'image_mcq' ||
                  q.type === 'comprehension_mcq') &&
                  q.content.options?.map((opt, index) => (
                    <label
                      key={opt}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 hover:bg-accent"
                    >
                      <input
                        type="radio"
                        name="opt"
                        className="mt-1"
                        checked={answer === opt}
                        onChange={() => setAnswer(opt)}
                      />
                      {q.type === 'comprehension_mcq' ? (
                        <span className="mt-0.5 w-6 shrink-0 font-semibold text-muted-foreground">
                          {String.fromCharCode(65 + index)}.
                        </span>
                      ) : null}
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
                    className="select-text"
                    value={answer == null ? '' : String(answer)}
                    onChange={(e) => setAnswer(e.target.value === '' ? null : Number(e.target.value))}
                  />
                )}

                {(q.type === 'short_text' || q.type === 'long_text') && (
                  <textarea
                    className="min-h-28 w-full select-text rounded-lg border border-input bg-card p-3 text-foreground"
                    value={answer == null ? '' : String(answer)}
                    onChange={(e) => setAnswer(e.target.value)}
                    onPaste={(e) => e.preventDefault()}
                  />
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  {canGoPrevious ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full sm:w-auto"
                      disabled={previousMut.isPending || submitMut.isPending}
                      onClick={() => previousMut.mutate()}
                    >
                      {previousMut.isPending ? 'Loading…' : 'Previous'}
                    </Button>
                  ) : null}
                  <Button
                    className="w-full sm:w-auto"
                    disabled={submitMut.isPending || !answerValid}
                    onClick={() => {
                      if (!answerValid) {
                        toast.error('Answer this question before continuing');
                        return;
                      }
                      submitMut.mutate();
                    }}
                  >
                    {submitMut.isPending
                      ? 'Saving…'
                      : data?.hasExistingAnswer
                        ? 'Save & next'
                        : 'Submit & next'}
                  </Button>
                </div>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
