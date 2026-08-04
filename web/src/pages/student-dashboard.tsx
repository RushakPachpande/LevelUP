import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useNavigate } from 'react-router-dom';
// import { Link } from 'react-router-dom'; // used by completion screen CTA below
import {
  // ArrowRight, // used by completion screen CTA below
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  LogOut,
  Play,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { NotificationBell } from '@/components/notification-bell';
import { ThemeToggle } from '@/components/theme-toggle';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { RetryBlock } from '@/components/admin/data-table';
import { cn } from '@/lib/utils';

type Dashboard = {
  student: { id: string; name: string; registrationId: string; status: string };
  assessment: {
    id: string;
    name: string;
    instructions?: string;
    showScoresToStudent: boolean;
    timerMinutes: number;
    maxRestarts?: number | null;
    grade: { label: string };
  };
  timerFunction?: string;
  subjects: {
    subject: { id: string; name: string };
    state: 'locked' | 'available' | 'in_progress' | 'paused' | 'completed' | 'exhausted';
    restartCount?: number;
    maxRestarts?: number | null;
    restartsExhausted?: boolean;
    attempt: { id: string; score?: number; maxScore?: number } | null;
  }[];
  completed: boolean;
};

function stateTone(state: Dashboard['subjects'][number]['state']): 'success' | 'warn' | 'danger' | 'default' {
  if (state === 'completed') return 'success';
  if (state === 'in_progress' || state === 'paused') return 'warn';
  if (state === 'exhausted') return 'danger';
  return 'default';
}

function stateLabel(state: Dashboard['subjects'][number]['state']) {
  return state.replace(/_/g, ' ');
}

export function StudentDashboardPage() {
  const { token, user, logout } = useAuth();
  const nav = useNavigate();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-dashboard', user?.id],
    queryFn: () => api<Dashboard>('/api/attempts/dashboard', { token }),
    enabled: !!token && !!user?.id && user.role === 'student',
    placeholderData: undefined,
  });

  if (!user || user.role !== 'student') return <Navigate to="/login" replace />;

  async function startOrResume(subjectId: string, _attemptId?: string) {
    setStartingId(subjectId);
    try {
      // Always hit /start so server can resume / void / create per TIMER_FUNCTION
      const res = await api<{ attemptId: string }>('/api/attempts/start', {
        method: 'POST',
        token,
        body: JSON.stringify({ subjectId }),
      });
      nav(`/student/assessment/${res.attemptId}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not start subject');
      void refetch();
    } finally {
      setStartingId(null);
    }
  }

  return (
    <div className="relative min-h-svh overflow-x-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 10% -10%, var(--bg-glow-1), transparent 55%), radial-gradient(ellipse 60% 40% at 90% 0%, var(--bg-glow-2), transparent 50%), var(--background)',
        }}
      />

      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">LevelUp</p>
            <p className="truncate text-sm font-medium">
              Hi, {user.name}
              <span className="hidden text-muted-foreground sm:inline">
                {' '}
                · {user.grade?.label} · {user.registrationId}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <NotificationBell />
            <Avatar name={user.name} size="sm" />
            <Button variant="outline" size="sm" onClick={() => setLogoutOpen(true)}>
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Log out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <ConfirmDialog
          open={logoutOpen}
          onOpenChange={setLogoutOpen}
          title="Log out?"
          description="You can sign back in with your Registration ID to resume if the assessment is still open."
          confirmLabel="Log out"
          variant="destructive"
          loading={loggingOut}
          onConfirm={async () => {
            setLoggingOut(true);
            try {
              await logout();
            } finally {
              setLoggingOut(false);
              setLogoutOpen(false);
            }
          }}
        />

        {isLoading ? (
          <div className="space-y-6">
            <Skeleton className="h-40 w-full rounded-xl" />
            <div className="overflow-hidden rounded-xl border border-border">
              <Skeleton className="h-14 w-full rounded-none border-b border-border" />
              <Skeleton className="h-14 w-full rounded-none border-b border-border" />
              <Skeleton className="h-14 w-full rounded-none" />
            </div>
          </div>
        ) : null}

        {error ? (
          <RetryBlock
            message={error instanceof Error ? error.message : 'Could not load dashboard.'}
            onRetry={() => refetch()}
          />
        ) : null}

        {data ? (
          <div className="space-y-8">
            <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              <div className="border-b border-border bg-gradient-to-br from-secondary/80 to-card px-5 py-6 sm:px-8 sm:py-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-2xl space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                      {data.assessment.grade.label} assessment
                    </p>
                    <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                      {data.assessment.name}
                    </h1>
                    {data.assessment.instructions ? (
                      <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                        {data.assessment.instructions}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground">
                      <Clock className="h-4 w-4 text-primary" />
                      {data.assessment.timerMinutes} min / subject
                    </span>
                    {data.completed ? <Badge tone="success">Assessment complete</Badge> : null}
                  </div>
                </div>
                {/* Hidden for now — restore when completion screen should be reachable from dashboard
                {data.completed ? (
                  <div className="mt-5">
                    <Button asChild>
                      <Link to="/student/complete">
                        <CheckCircle2 className="h-4 w-4" />
                        View completion screen
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                ) : null}
                */}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold">Subject rounds</h2>
                  <p className="text-sm text-muted-foreground">
                    Complete each subject in order. Locked rounds unlock after the previous one.
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <ul className="divide-y divide-border">
                  {data.subjects.map((s, index) => {
                    const actionable =
                      s.state === 'available' || s.state === 'in_progress' || s.state === 'paused';
                    const busy = startingId === s.subject.id;
                    const statusHint =
                      s.state === 'locked'
                        ? 'Complete the previous subject first'
                        : s.state === 'exhausted'
                          ? 'No restart attempts remaining'
                          : s.state === 'completed'
                            ? 'Finished'
                            : s.state === 'paused'
                              ? 'Timer paused — resume to continue'
                              : s.state === 'in_progress'
                                ? 'Continue where you left off'
                                : 'Ready to start';
                    return (
                      <li
                        key={s.subject.id}
                        className={cn(
                          'flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-5',
                          (s.state === 'locked' || s.state === 'exhausted') && 'opacity-75',
                        )}
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                          <span className="mt-0.5 w-16 shrink-0 text-xs font-medium text-muted-foreground sm:mt-0">
                            Round {index + 1}
                          </span>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="truncate font-medium text-foreground">{s.subject.name}</p>
                            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                              {s.state === 'locked' || s.state === 'exhausted' ? (
                                <Lock className="h-3.5 w-3.5 shrink-0" />
                              ) : s.state === 'completed' ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              ) : s.state === 'in_progress' || s.state === 'paused' ? (
                                <BookOpenCheck className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <Play className="h-3.5 w-3.5 shrink-0" />
                              )}
                              <span className="truncate">{statusHint}</span>
                            </p>
                            {typeof s.restartCount === 'number' &&
                            data.timerFunction === 'start-over' &&
                            s.restartCount > 0 ? (
                              <p className="text-xs text-muted-foreground">
                                Restarts used: {s.restartCount}
                                {s.maxRestarts == null ? ' (unlimited)' : ` / ${s.maxRestarts}`}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-3 sm:justify-end">
                          {data.assessment.showScoresToStudent && s.attempt?.score != null ? (
                            <p className="text-sm text-muted-foreground">
                              Score:{' '}
                              <span className="font-medium text-foreground">
                                {s.attempt.score}/{s.attempt.maxScore}
                              </span>
                            </p>
                          ) : null}
                          <Badge tone={stateTone(s.state)}>{stateLabel(s.state)}</Badge>
                          {actionable ? (
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => startOrResume(s.subject.id, s.attempt?.id)}
                            >
                              {busy ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : s.state === 'in_progress' || s.state === 'paused' ? (
                                <BookOpenCheck className="h-4 w-4" />
                              ) : (
                                <Play className="h-4 w-4" />
                              )}
                              {s.state === 'in_progress' || s.state === 'paused' ? 'Resume' : 'Start'}
                            </Button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}
