import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { resolveMediaUrl } from '@/lib/media';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ThemeToggle } from '@/components/theme-toggle';

type CurrentPayload = {
  expired?: boolean;
  completed?: boolean;
  subjectComplete?: boolean;
  attempt?: {
    id: string;
    currentIndex: number;
    total: number;
    deadlineAt: string;
    warningMinutes: number;
    subject: { name: string };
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

export function AssessmentPage() {
  const { attemptId } = useParams();
  const { token, user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const startedAt = useRef(Date.now());
  const [answer, setAnswer] = useState<unknown>(null);
  const [selectedMulti, setSelectedMulti] = useState<string[]>([]);
  const [clockOffset, setClockOffset] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [warn, setWarn] = useState(false);
  const [blurCount, setBlurCount] = useState(0);

  const enabled = !!attemptId && !!token && user?.role === 'student';

  const { data, refetch, isLoading } = useQuery({
    queryKey: ['attempt-current', attemptId],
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
  }, [data?.question?.id, data?.serverNow]);

  useEffect(() => {
    if (!data?.attempt?.deadlineAt || !enabled) return;
    const tick = () => {
      const now = Date.now() + clockOffset;
      const left = new Date(data.attempt!.deadlineAt).getTime() - now;
      setRemainingMs(left);
      setWarn(left <= data.attempt!.warningMinutes * 60_000);
      if (left <= 0) {
        api(`/api/attempts/${attemptId}/submit`, { method: 'POST', token }).then(() => {
          nav('/student/subject-complete');
        });
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [data?.attempt?.deadlineAt, data?.attempt?.warningMinutes, clockOffset, attemptId, token, nav, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        setBlurCount((c) => c + 1);
        api(`/api/attempts/${attemptId}/event`, {
          method: 'POST',
          token,
          body: JSON.stringify({ type: 'tab_blur', meta: { at: new Date().toISOString() } }),
        }).catch(() => undefined);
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
        await qc.invalidateQueries({ queryKey: ['student-dashboard'] });
        nav('/student/subject-complete');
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

  if (!user || user.role !== 'student') return <Navigate to="/login" replace />;
  if (data?.expired || data?.completed) {
    return <Navigate to="/student/subject-complete" replace />;
  }

  const q = data?.question;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 text-foreground" onCopy={(e) => e.preventDefault()}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{data?.attempt?.subject.name}</p>
          <p className="text-sm">
            Question {(data?.attempt?.currentIndex ?? 0) + 1} / {data?.attempt?.total}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <div
            className={`rounded-lg border border-border px-3 py-2 font-mono text-lg ${
              warn ? 'bg-amber-100 text-warn dark:bg-amber-950' : 'bg-card'
            }`}
          >
            {timerLabel}
          </div>
        </div>
      </div>

      {blurCount > 0 ? (
        <p className="mb-3 text-sm text-warn">Tab switch detected ({blurCount}). Stay on this page.</p>
      ) : null}

      <Card>
        <CardContent className="space-y-4 pt-5">
        {isLoading ? <p className="text-muted-foreground">Loading question…</p> : null}
        {q ? (
          <div className="space-y-4">
            <h1 className="font-display text-2xl font-semibold">{q.content.text}</h1>
            {q.content.imageUrl ? (
              <img
                src={resolveMediaUrl(q.content.imageUrl) ?? ''}
                alt=""
                className="max-h-64 rounded-lg border border-border object-contain"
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
                <label key={opt} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3">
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
                <label key={img.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3">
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
              disabled={submitMut.isPending}
              onClick={() => submitMut.mutate()}
            >
              {submitMut.isPending ? 'Saving…' : 'Submit & next'}
            </Button>
          </div>
        ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
