import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export function ReportsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();

  const review = useQuery({
    queryKey: ['review-queue'],
    queryFn: () =>
      api<{
        responses: {
          id: string;
          answer: unknown;
          aiScore?: number;
          aiFeedback?: string;
          question: { content: { text?: string }; correctAnswer: unknown };
          attempt: { student: { name: string }; subject: { name: string } };
        }[];
      }>('/api/reports/review-queue', { token }),
  });

  const scoreMut = useMutation({
    mutationFn: ({ id, manualScore }: { id: string; manualScore: number }) =>
      api(`/api/reports/responses/${id}/score`, {
        method: 'POST',
        token,
        body: JSON.stringify({ manualScore }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['review-queue'] }),
  });

  async function download(format: 'csv' | 'xlsx') {
    const res = await fetch(`${API_URL}/api/reports/export?format=${format}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `report.${format === 'csv' ? 'csv' : 'xlsx'}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-semibold">Reports</h2>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => download('csv')}>
            Export CSV
          </Button>
          <Button variant="secondary" onClick={() => download('xlsx')}>
            Export Excel
          </Button>
        </div>
      </div>

      <Card>
        <h3 className="font-semibold">Subjective review queue</h3>
        <div className="mt-4 space-y-4">
          {(review.data?.responses ?? []).map((r) => (
            <div key={r.id} className="rounded-lg border border-black/5 p-3">
              <p className="text-sm text-muted">
                {r.attempt.student.name} · {r.attempt.subject.name}
              </p>
              <p className="mt-1 font-medium">{r.question.content.text}</p>
              <p className="mt-2 text-sm">Student: {JSON.stringify(r.answer)}</p>
              <p className="text-sm text-muted">Expected: {JSON.stringify(r.question.correctAnswer)}</p>
              {r.aiFeedback ? (
                <p className="mt-1 text-sm text-brand-700">
                  AI ({r.aiScore}): {r.aiFeedback}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => scoreMut.mutate({ id: r.id, manualScore: 1 })}>
                  Mark correct
                </Button>
                <Button size="sm" variant="secondary" onClick={() => scoreMut.mutate({ id: r.id, manualScore: 0 })}>
                  Mark incorrect
                </Button>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    scoreMut.mutate({ id: r.id, manualScore: Number(fd.get('score')) });
                  }}
                >
                  <Input name="score" type="number" min={0} max={1} step={0.1} placeholder="0–1" className="w-24" />
                  <Button size="sm" variant="ghost" type="submit">
                    Save score
                  </Button>
                </form>
              </div>
            </div>
          ))}
          {!review.data?.responses?.length ? <p className="text-sm text-muted">No items need review.</p> : null}
        </div>
      </Card>
    </div>
  );
}
