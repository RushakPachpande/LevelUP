import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarClock, Clock, LogOut } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { progressStatusLabel, progressStatusTone } from '@/lib/labels';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { NotificationBell } from '@/components/notification-bell';
import { ThemeToggle } from '@/components/theme-toggle';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { RetryBlock } from '@/components/admin/data-table';

type AssessmentSummary = {
  id: string;
  name: string;
  instructions?: string | null;
  timerMinutes: number;
  startsAt: string | null;
  endsAt: string | null;
  grade: { label: string };
  subjectCount: number;
  completedSubjectCount: number;
  status: 'available' | 'in_progress' | 'completed';
};

type DashboardList = {
  student: { id: string; name: string; registrationId: string; status: string };
  assessments: AssessmentSummary[];
  serverNow: string;
};

function formatWindow(startsAt: string | null, endsAt: string | null): string | null {
  if (!startsAt && !endsAt) return null;
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  if (startsAt && endsAt) return `${fmt(startsAt)} – ${fmt(endsAt)}`;
  if (endsAt) return `Open until ${fmt(endsAt)}`;
  return `Opens ${fmt(startsAt!)}`;
}

export function StudentDashboardPage() {
  const { token, user, logout } = useAuth();
  const nav = useNavigate();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-dashboard', user?.id],
    queryFn: () => api<DashboardList>('/api/attempts/dashboard', { token }),
    enabled: !!token && !!user?.id && user.role === 'student',
    placeholderData: undefined,
  });

  if (!user || user.role !== 'student') return <Navigate to="/login" replace />;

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
          description="You can sign back in with your Registration ID. Incomplete subject attempts are discarded if you leave before submitting."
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
            <Skeleton className="h-24 w-full rounded-xl" />
            <div className="overflow-hidden rounded-xl border border-border">
              <Skeleton className="h-16 w-full rounded-none border-b border-border" />
              <Skeleton className="h-16 w-full rounded-none border-b border-border" />
              <Skeleton className="h-16 w-full rounded-none" />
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
            <section className="space-y-2">
              <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Your assessments
              </h1>
              <p className="text-sm text-muted-foreground sm:text-base">
                Choose an assessment to view its subject rounds and start each subject.
              </p>
            </section>

            {data.assessments.length === 0 ? (
              <div className="rounded-xl border border-border bg-card px-5 py-10 text-center">
                <p className="font-medium text-foreground">No assessments available right now.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Check back when your school opens an assessment for your grade.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <ul className="divide-y divide-border">
                  {data.assessments.map((a) => {
                    const windowLabel = formatWindow(a.startsAt, a.endsAt);
                    return (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => nav(`/student/assessments/${a.id}`)}
                          className="flex w-full flex-col gap-3 px-4 py-4 text-left transition-colors hover:bg-secondary/40 sm:flex-row sm:items-center sm:gap-4 sm:px-5"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="truncate font-medium text-foreground">{a.name}</p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                              <span className="inline-flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
                                {a.timerMinutes} min / subject
                              </span>
                              <span>
                                {a.completedSubjectCount}/{a.subjectCount} subjects
                              </span>
                              {windowLabel ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                                  {windowLabel}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <Badge tone={progressStatusTone(a.status)}>
                              {progressStatusLabel(a.status)}
                            </Badge>
                            <ArrowRight className="h-4 w-4 text-muted-foreground" />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </main>
    </div>
  );
}
