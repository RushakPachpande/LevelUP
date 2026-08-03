import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { formatDuration } from '@/lib/format';
import { PageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type ReportType = 'students' | 'grade' | 'assessment' | 'subject' | 'question';

const TABS: { id: ReportType; label: string }[] = [
  { id: 'students', label: 'Students' },
  { id: 'grade', label: 'Grade' },
  { id: 'assessment', label: 'Assessment' },
  { id: 'subject', label: 'Subject' },
  { id: 'question', label: 'Question' },
];

type Filters = {
  grades: { id: string; label: string }[];
  assessments: { id: string; name: string; gradeId: string }[];
  subjects: { id: string; name: string }[];
};

type ListResponse = {
  type: ReportType;
  rows: Record<string, unknown>[];
  total: number;
  page: number;
  limit: number;
  summary?: Record<string, unknown>;
  grade?: { label: string };
  assessment?: { name: string; passingScore?: number };
  subject?: { name: string };
};

type StudentDetail = {
  student: {
    id: string;
    name: string;
    registrationId: string;
    email?: string | null;
    grade: { label: string };
    status: string;
  };
  assessmentSummaries: {
    assessmentId: string;
    name: string;
    overallPct: number | null;
    result: string | null;
    subjectsCompleted: number;
    passingScore: number;
  }[];
  attempts: {
    id: string;
    subject: { name: string };
    assessment: { name: string };
    status: string;
    score: number | null;
    maxScore: number | null;
    pct: number | null;
    result: string | null;
    durationMinutes: number | null;
    autoSubmitted: boolean;
    responses: {
      id: string;
      questionText: string;
      answer: unknown;
      isCorrect: boolean | null;
      timeSpentMs: number;
      needsReview: boolean;
    }[];
  }[];
};

function resultTone(result: string | null | undefined): 'success' | 'danger' | 'default' {
  if (result === 'pass') return 'success';
  if (result === 'fail') return 'danger';
  return 'default';
}

export function ReportsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [type, setType] = useState<ReportType>('students');
  const [gradeId, setGradeId] = useState('');
  const [assessmentId, setAssessmentId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 400);
  const [page, setPage] = useState(1);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const filters = useQuery({
    queryKey: ['report-filters', assessmentId],
    enabled: !!token,
    queryFn: () =>
      api<Filters>(
        `/api/reports/filters${assessmentId ? `?assessmentId=${assessmentId}` : ''}`,
        { token },
      ),
  });

  const listEnabled = useMemo(() => {
    if (!token) return false;
    if (type === 'grade') return !!gradeId;
    if (type === 'assessment') return !!assessmentId;
    if (type === 'subject') return !!assessmentId && !!subjectId;
    return true;
  }, [token, type, gradeId, assessmentId, subjectId]);

  const listQuery = useQuery({
    queryKey: ['report-list', type, gradeId, assessmentId, subjectId, debouncedQ, page],
    enabled: listEnabled,
    queryFn: () => {
      const params = new URLSearchParams({
        type,
        page: String(page),
        limit: '20',
      });
      if (debouncedQ) params.set('q', debouncedQ);
      if (gradeId) params.set('gradeId', gradeId);
      if (assessmentId) params.set('assessmentId', assessmentId);
      if (subjectId) params.set('subjectId', subjectId);
      return api<ListResponse>(`/api/reports/list?${params}`, { token });
    },
  });

  const detail = useQuery({
    queryKey: ['report-student', selectedStudentId],
    enabled: !!selectedStudentId,
    queryFn: () => api<StudentDetail>(`/api/reports/student/${selectedStudentId}`, { token }),
  });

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
    onSuccess: () => {
      toast.success('Score saved');
      qc.invalidateQueries({ queryKey: ['review-queue'] });
      qc.invalidateQueries({ queryKey: ['report-list'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Score failed'),
  });

  async function download(format: 'csv' | 'xlsx') {
    try {
      const params = new URLSearchParams({ format });
      if (assessmentId) params.set('assessmentId', assessmentId);
      if (gradeId) params.set('gradeId', gradeId);
      if (subjectId) params.set('subjectId', subjectId);
      const res = await fetch(`${API_URL}/api/reports/export?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `report.${format === 'csv' ? 'csv' : 'xlsx'}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${format.toUpperCase()}`);
    } catch {
      toast.error('Export failed');
    }
  }

  function changeTab(next: ReportType) {
    setType(next);
    setPage(1);
    setSelectedStudentId(null);
  }

  const totalPages = listQuery.data ? Math.max(1, Math.ceil(listQuery.data.total / listQuery.data.limit)) : 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Browse student, grade, assessment, subject, and question performance."
        actions={
          <>
            <Button variant="outline" onClick={() => download('csv')}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button variant="outline" onClick={() => download('xlsx')}>
              <Download className="h-4 w-4" />
              Export Excel
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => changeTab(t.id)}
              className={cn(
                'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                type === t.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(type === 'students' || type === 'grade' || type === 'question') && (
            <select
              className="flex h-10 rounded-lg border border-input bg-card px-3 text-sm"
              value={gradeId}
              onChange={(e) => {
                setGradeId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{type === 'grade' ? 'Select grade…' : 'All grades'}</option>
              {(filters.data?.grades ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          )}

          {(type === 'assessment' || type === 'subject' || type === 'question') && (
            <select
              className="flex h-10 rounded-lg border border-input bg-card px-3 text-sm"
              value={assessmentId}
              onChange={(e) => {
                setAssessmentId(e.target.value);
                setSubjectId('');
                setPage(1);
              }}
            >
              <option value="">
                {type === 'assessment' || type === 'subject' ? 'Select assessment…' : 'All assessments'}
              </option>
              {(filters.data?.assessments ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}

          {(type === 'subject' || type === 'question') && (
            <select
              className="flex h-10 rounded-lg border border-input bg-card px-3 text-sm"
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{type === 'subject' ? 'Select subject…' : 'All subjects'}</option>
              {(filters.data?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          <Input
            placeholder="Search…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>

        {!listEnabled ? (
          <p className="text-sm text-muted-foreground">Select the required filters to load this report.</p>
        ) : listQuery.isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : listQuery.error ? (
          <p className="text-sm text-destructive">
            {listQuery.error instanceof Error ? listQuery.error.message : 'Failed to load report.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            {listQuery.data?.summary ? (
              <p className="mb-3 text-sm text-muted-foreground">
                {listQuery.data.grade?.label ? `${listQuery.data.grade.label} · ` : ''}
                {listQuery.data.assessment?.name ? `${listQuery.data.assessment.name} · ` : ''}
                {listQuery.data.subject?.name ? `${listQuery.data.subject.name} · ` : ''}
                {listQuery.data.total} row(s)
              </p>
            ) : (
              <p className="mb-3 text-sm text-muted-foreground">{listQuery.data?.total ?? 0} row(s)</p>
            )}
            <ReportTable
              type={type}
              rows={listQuery.data?.rows ?? []}
              onSelectStudent={(id) => setSelectedStudentId(id)}
            />
            <div className="mt-4 flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
        </CardContent>
      </Card>

      {selectedStudentId && detail.isPending ? (
        <Card>
          <CardContent className="flex items-center gap-2 py-8 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading student report…
          </CardContent>
        </Card>
      ) : null}

      {selectedStudentId && detail.data ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>{detail.data.student.name}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {detail.data.student.registrationId} · {detail.data.student.grade.label} ·{' '}
                {detail.data.student.status}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSelectedStudentId(null)}>
              Close
            </Button>
          </CardHeader>
          <CardContent>

          <div className="space-y-2">
            {detail.data.assessmentSummaries.map((s) => (
              <div key={s.assessmentId} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{s.name}</span>
                <Badge tone={resultTone(s.result)}>{s.result ?? 'n/a'}</Badge>
                <span className="text-muted-foreground">
                  {s.overallPct ?? '—'}% · {s.subjectsCompleted} subjects · pass ≥ {s.passingScore}%
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-4">
            {detail.data.attempts.map((a) => (
              <div key={a.id} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-medium">
                    {a.assessment.name} · {a.subject.name}
                  </h4>
                  <Badge tone={resultTone(a.result)}>{a.result ?? a.status}</Badge>
                  <span className="text-sm text-muted-foreground">
                    {a.score ?? '—'}/{a.maxScore ?? '—'} ({a.pct ?? '—'}%)
                    {a.durationMinutes != null ? ` · ${a.durationMinutes} min` : ''}
                    {a.autoSubmitted ? ' · auto' : ''}
                  </span>
                </div>
                <ul className="mt-3 space-y-2 text-sm">
                  {a.responses.map((r) => (
                    <li key={r.id} className="border-t border-border pt-2">
                      <p className="font-medium">{r.questionText}</p>
                      <p>
                        Answer: {JSON.stringify(r.answer)}{' '}
                        {r.isCorrect == null ? (
                          <Badge>{r.needsReview ? 'review' : 'n/a'}</Badge>
                        ) : (
                          <Badge tone={r.isCorrect ? 'success' : 'danger'}>
                            {r.isCorrect ? 'correct' : 'wrong'}
                          </Badge>
                        )}
                        <span className="ml-2 text-muted-foreground">{formatDuration(r.timeSpentMs)}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {!detail.data.attempts.length ? (
              <p className="text-sm text-muted-foreground">No attempts yet.</p>
            ) : null}
          </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Subjective review queue</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {(review.data?.responses ?? []).map((r) => (
            <div key={r.id} className="rounded-lg border border-border p-3">
              <p className="text-sm text-muted-foreground">
                {r.attempt.student.name} · {r.attempt.subject.name}
              </p>
              <p className="mt-1 font-medium">{r.question.content.text}</p>
              <p className="mt-2 text-sm">Student: {JSON.stringify(r.answer)}</p>
              <p className="text-sm text-muted-foreground">Expected: {JSON.stringify(r.question.correctAnswer)}</p>
              {r.aiFeedback ? (
                <p className="mt-1 text-sm text-primary">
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
          {!review.data?.responses?.length ? (
            <p className="text-sm text-muted-foreground">No items need review.</p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function ReportTable({
  type,
  rows,
  onSelectStudent,
}: {
  type: ReportType;
  rows: Record<string, unknown>[];
  onSelectStudent: (id: string) => void;
}) {
  if (!rows.length) {
    return <p className="text-sm text-muted-foreground">No rows.</p>;
  }

  if (type === 'question') {
    return (
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border text-muted-foreground">
            <th className="py-2">Question</th>
            <th>Subject</th>
            <th>Attempts</th>
            <th>Accuracy</th>
            <th>Avg time</th>
            <th>Review</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.id)} className="border-b border-border">
              <td className="max-w-xs truncate py-2" title={String(r.text ?? '')}>
                {String(r.text ?? '')}
              </td>
              <td>{(r.subject as { name?: string })?.name}</td>
              <td>{String(r.attempts ?? 0)}</td>
              <td>{r.accuracyPct != null ? `${String(r.accuracyPct)}%` : '—'}</td>
              <td>{formatDuration(typeof r.avgTimeMs === 'number' ? r.avgTimeMs : null)}</td>
              <td>{String(r.needsReviewCount ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (type === 'subject') {
    return (
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border text-muted-foreground">
            <th className="py-2">Student</th>
            <th>Reg ID</th>
            <th>Score</th>
            <th>Result</th>
            <th>Time</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={String(r.attemptId)}
              className="cursor-pointer border-b border-border hover:bg-accent/50"
              onClick={() => onSelectStudent(String(r.studentId))}
            >
              <td className="py-2">{String(r.name)}</td>
              <td>{String(r.registrationId)}</td>
              <td>
                {String(r.score ?? '—')}/{String(r.maxScore ?? '—')} ({String(r.pct ?? '—')}%)
              </td>
              <td>
                <Badge tone={resultTone(r.result as string | null)}>{String(r.result ?? '—')}</Badge>
              </td>
              <td>{r.durationMinutes != null ? `${String(r.durationMinutes)} min` : '—'}</td>
              <td>
                {String(r.status)}
                {r.autoSubmitted ? ' (auto)' : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  // students | grade | assessment
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-border text-muted-foreground">
          <th className="py-2">Student</th>
          <th>Reg ID</th>
          <th>Subjects</th>
          <th>Overall</th>
          <th>Result</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr
            key={String(r.id)}
            className="cursor-pointer border-b border-border hover:bg-accent/50"
            onClick={() => onSelectStudent(String(r.id))}
          >
            <td className="py-2">{String(r.name)}</td>
            <td>{String(r.registrationId)}</td>
            <td>
              {String(r.subjectsCompleted ?? 0)}
              {r.totalSubjects != null ? ` / ${String(r.totalSubjects)}` : ''}
            </td>
            <td>{r.overallPct != null ? `${String(r.overallPct)}%` : '—'}</td>
            <td>
              <Badge tone={resultTone(r.result as string | null)}>{String(r.result ?? '—')}</Badge>
            </td>
            <td>{String(r.status ?? '—')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
