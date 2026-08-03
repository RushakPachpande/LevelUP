import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function AssessmentsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [showScores, setShowScores] = useState(false);

  const grades = useQuery({
    queryKey: ['grades'],
    queryFn: () => api<{ grades: { id: string; label: string }[] }>('/api/settings/grades', { token }),
  });

  const assessments = useQuery({
    queryKey: ['assessments'],
    queryFn: () =>
      api<{
        assessments: {
          id: string;
          name: string;
          status: string;
          showScoresToStudent: boolean;
          timerMinutes: number;
          questionsPerSubject: number;
          grade: { label: string };
          subjects: { subject: { name: string } }[];
        }[];
      }>('/api/assessments', { token }),
  });

  const createMut = useMutation({
    mutationFn: () =>
      api('/api/assessments', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name,
          gradeId,
          showScoresToStudent: showScores,
          questionsPerSubject: 5,
          timerMinutes: 60,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['assessments'] });
      setName('');
    },
  });

  async function setStatus(id: string, action: 'publish' | 'close') {
    await api(`/api/assessments/${id}/${action}`, { method: 'POST', token });
    qc.invalidateQueries({ queryKey: ['assessments'] });
  }

  async function toggleScores(id: string, current: boolean) {
    await api(`/api/assessments/${id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ showScoresToStudent: !current }),
    });
    qc.invalidateQueries({ queryKey: ['assessments'] });
  }

  function onCreate(e: FormEvent) {
    e.preventDefault();
    createMut.mutate();
  }

  return (
    <div className="space-y-6">
      <h2 className="font-display text-3xl font-semibold">Assessments</h2>
      <Card>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={onCreate}>
          <Input placeholder="Assessment name" value={name} onChange={(e) => setName(e.target.value)} required />
          <select className="rounded-lg border border-black/10 px-3 py-2" value={gradeId} onChange={(e) => setGradeId(e.target.value)} required>
            <option value="">Grade</option>
            {(grades.data?.grades ?? []).map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showScores} onChange={(e) => setShowScores(e.target.checked)} />
            Show scores to students
          </label>
          <Button type="submit">Create draft</Button>
        </form>
      </Card>

      <div className="space-y-4">
        {(assessments.data?.assessments ?? []).map((a) => (
          <Card key={a.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{a.name}</h3>
                <p className="text-sm text-muted">
                  {a.grade.label} · {a.questionsPerSubject} q/subject · {a.timerMinutes} min
                </p>
                <p className="mt-1 text-sm text-muted">
                  Subjects: {a.subjects.map((s) => s.subject.name).join(' → ')}
                </p>
              </div>
              <Badge tone={a.status === 'published' ? 'success' : a.status === 'closed' ? 'danger' : 'default'}>
                {a.status}
              </Badge>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {a.status === 'draft' ? (
                <Button size="sm" onClick={() => setStatus(a.id, 'publish')}>
                  Publish
                </Button>
              ) : null}
              {a.status === 'published' ? (
                <Button size="sm" variant="secondary" onClick={() => setStatus(a.id, 'close')}>
                  Close
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" onClick={() => toggleScores(a.id, a.showScoresToStudent)}>
                Scores: {a.showScoresToStudent ? 'On' : 'Off'}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
