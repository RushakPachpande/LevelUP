import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Card } from '@/components/ui/card';

export function AdminDashboardPage() {
  const { token } = useAuth();
  const { data } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () =>
      api<{
        cards: Record<string, number>;
        recentActivity: { id: string; student: string; subject: string; status: string; updatedAt: string }[];
      }>('/api/reports/dashboard', { token }),
  });

  const cards = data?.cards;

  return (
    <div className="space-y-6">
      <h2 className="font-display text-3xl font-semibold">Dashboard</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Students', cards?.students],
          ['Questions', cards?.questions],
          ['Assessments', cards?.assessments],
          ['Active sessions', cards?.activeSessions],
          ['Completion %', cards?.completionPct],
          ['Avg score', cards?.averageScore],
          ['Avg time (min)', cards?.averageTimeMinutes],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-2 font-display text-3xl font-semibold">{value ?? '—'}</p>
          </Card>
        ))}
      </div>
      <Card>
        <h3 className="font-semibold">Recent activity</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {(data?.recentActivity ?? []).map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-2 border-b border-black/5 py-2">
              <span>
                {r.student} · {r.subject}
              </span>
              <span className="text-muted">
                {r.status} · {new Date(r.updatedAt).toLocaleString()}
              </span>
            </li>
          ))}
          {!data?.recentActivity?.length ? <li className="text-muted">No activity yet.</li> : null}
        </ul>
      </Card>
    </div>
  );
}
