import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { NotificationBell } from '@/components/notification-bell';
import { ThemeToggle } from '@/components/theme-toggle';
import { ConfirmDialog } from '@/components/confirm-dialog';

type Dashboard = {
  student: { id: string; name: string; registrationId: string; status: string };
  assessment: {
    id: string;
    name: string;
    instructions?: string;
    showScoresToStudent: boolean;
    timerMinutes: number;
    grade: { label: string };
  };
  subjects: {
    subject: { id: string; name: string };
    state: 'locked' | 'available' | 'in_progress' | 'completed';
    attempt: { id: string; score?: number; maxScore?: number } | null;
  }[];
  completed: boolean;
};

export function StudentDashboardPage() {
  const { token, user, logout } = useAuth();
  const nav = useNavigate();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ['student-dashboard'],
    queryFn: () => api<Dashboard>('/api/attempts/dashboard', { token }),
    enabled: !!token && user?.role === 'student',
  });

  if (!user || user.role !== 'student') return <Navigate to="/login" replace />;

  async function startOrResume(subjectId: string, attemptId?: string) {
    if (attemptId) {
      nav(`/student/assessment/${attemptId}`);
      return;
    }
    const res = await api<{ attemptId: string }>('/api/attempts/start', {
      method: 'POST',
      token,
      body: JSON.stringify({ subjectId }),
    });
    nav(`/student/assessment/${res.attemptId}`);
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-primary">LevelUp</p>
          <h1 className="font-display text-3xl font-semibold text-foreground">Hi, {user.name}</h1>
          <p className="text-muted-foreground">
            {user.grade?.label} · {user.registrationId}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <NotificationBell />
          <Avatar name={user.name} size="sm" />
          <Button variant="outline" onClick={() => setLogoutOpen(true)}>
            <LogOut className="h-4 w-4" />
            Log out
          </Button>
        </div>
      </header>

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

      {isLoading ? <p className="text-muted-foreground">Loading…</p> : null}
      {error ? <p className="text-destructive">Could not load dashboard.</p> : null}

      {data ? (
        <div className="space-y-6">
          <Card>
            <h2 className="font-display text-xl font-semibold">{data.assessment.name}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{data.assessment.instructions}</p>
            <p className="mt-3 text-sm">Timer per subject: {data.assessment.timerMinutes} minutes</p>
            {data.completed ? (
              <div className="mt-4">
                <Badge tone="success">Assessment complete</Badge>
                <div className="mt-3">
                  <Link className="text-brand-700 underline" to="/student/complete">
                    View completion screen
                  </Link>
                </div>
              </div>
            ) : null}
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            {data.subjects.map((s) => (
              <Card key={s.subject.id}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{s.subject.name}</h3>
                  <Badge
                    tone={
                      s.state === 'completed'
                        ? 'success'
                        : s.state === 'in_progress'
                          ? 'warn'
                          : s.state === 'available'
                            ? 'default'
                            : 'default'
                    }
                  >
                    {s.state.replace('_', ' ')}
                  </Badge>
                </div>
                {data.assessment.showScoresToStudent && s.attempt?.score != null ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Score: {s.attempt.score}/{s.attempt.maxScore}
                  </p>
                ) : null}
                {(s.state === 'available' || s.state === 'in_progress') && (
                  <Button
                    className="mt-4"
                    onClick={() => startOrResume(s.subject.id, s.attempt?.id)}
                  >
                    {s.state === 'in_progress' ? 'Resume' : 'Start'}
                  </Button>
                )}
              </Card>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
