import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpenCheck, ClipboardList, FileQuestion, Timer, Users } from 'lucide-react';
import { motion } from 'framer-motion';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { progressStatusLabel, progressStatusTone } from '@/lib/labels';
import { PageHeader } from '@/components/admin/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { RetryBlock } from '@/components/admin/data-table';

export function AdminDashboardPage() {
  const { token } = useAuth();
  const nav = useNavigate();
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['admin-dashboard'],
    enabled: !!token,
    queryFn: () =>
      api<{
        cards: Record<string, number>;
        recentActivity: { id: string; student: string; subject: string; status: string; updatedAt: string }[];
      }>('/api/reports/dashboard', { token }),
  });

  const tiles = [
    { label: 'Students', value: data?.cards.students, icon: Users, to: '/admin/students' },
    { label: 'Questions', value: data?.cards.questions, icon: FileQuestion, to: '/admin/assessments' },
    { label: 'Assessments', value: data?.cards.assessments, icon: BookOpenCheck, to: '/admin/assessments' },
    { label: 'Active sessions', value: data?.cards.activeSessions, icon: Timer, to: '/admin/reports' },
    { label: 'Completion %', value: data?.cards.completionPct, icon: ClipboardList, to: '/admin/reports' },
    { label: 'Avg correct %', value: data?.cards.averageScore, icon: BookOpenCheck, to: '/admin/reports' },
  ];

  return (
    <div>
      <PageHeader title="Dashboard" description="Overview of students, assessments, and recent activity." />

      {isError ? (
        <RetryBlock
          message={error instanceof Error ? error.message : 'Failed to load dashboard.'}
          onRetry={() => refetch()}
        />
      ) : (
        <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {isPending
          ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)
          : tiles.map((t, i) => {
              const Icon = t.icon;
              return (
                <motion.button
                  key={t.label}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  onClick={() => nav(t.to)}
                  className="rounded-xl border border-border bg-card p-5 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">{t.label}</p>
                      <p className="mt-2 font-display text-3xl font-semibold">{t.value ?? '—'}</p>
                    </div>
                    <span className="rounded-lg bg-secondary p-2 text-primary">
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>
                </motion.button>
              );
            })}
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : (
            <ul className="space-y-2">
              {(data?.recentActivity ?? []).map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                  <span>
                    {r.student} · {r.subject}
                  </span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Badge tone={progressStatusTone(r.status)}>{progressStatusLabel(r.status)}</Badge>
                    {new Date(r.updatedAt).toLocaleString()}
                  </span>
                </li>
              ))}
              {!data?.recentActivity?.length ? <li className="text-sm text-muted-foreground">No activity yet.</li> : null}
            </ul>
          )}
        </CardContent>
      </Card>
        </>
      )}
    </div>
  );
}
