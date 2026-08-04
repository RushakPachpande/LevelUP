import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, Loader2, Search, Trash2, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { formatDuration } from '@/lib/format';
import {
  progressStatusLabel,
  progressStatusTone,
  resultLabel,
  resultTone,
  timerFunctionLabel,
} from '@/lib/labels';
import { PageHeader } from '@/components/admin/page-header';
import { AdminPagination } from '@/components/admin/pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog } from '@/components/confirm-dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
    subject: { id: string; name: string };
    assessment: { id: string; name: string };
    assessmentId: string;
    subjectId: string;
    status: string;
    score: number | null;
    maxScore: number | null;
    pct: number | null;
    result: string | null;
    durationMinutes: number | null;
    autoSubmitted: boolean;
    restartCount?: number;
    maxRestarts?: number | null;
    restartsRemaining?: number | null;
    restartsExhausted?: boolean;
    responses: {
      id: string;
      questionText: string;
      answer: unknown;
      isCorrect: boolean | null;
      timeSpentMs: number;
      needsReview: boolean;
    }[];
  }[];
  restarts?: {
    assessmentId: string;
    assessmentName: string;
    subjectId: string;
    subjectName: string;
    restartCount: number;
    maxRestarts: number | null;
    restartsRemaining: number | null;
    restartsExhausted: boolean;
  }[];
};

function formatAnswer(answer: unknown): string {
  if (answer == null || answer === '') return '—';
  if (typeof answer === 'string' || typeof answer === 'number' || typeof answer === 'boolean') {
    return String(answer);
  }
  if (Array.isArray(answer)) return answer.map(String).join(', ');
  try {
    return JSON.stringify(answer);
  } catch {
    return String(answer);
  }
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
  const searchQ = debouncedQ.trim();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [exportConfirmOpen, setExportConfirmOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pruneOpen, setPruneOpen] = useState(false);
  const [prunePassword, setPrunePassword] = useState('');

  useEffect(() => {
    setPage(1);
  }, [searchQ]);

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
    queryKey: ['report-list', type, gradeId, assessmentId, subjectId, searchQ, page, limit],
    enabled: listEnabled,
    placeholderData: keepPreviousData,
    queryFn: () => {
      const params = new URLSearchParams({
        type,
        page: String(page),
        limit: String(limit),
      });
      if (searchQ) params.set('q', searchQ);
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

  const resetRestartsMut = useMutation({
    mutationFn: ({
      studentId,
      subjectId,
      assessmentId,
    }: {
      studentId: string;
      subjectId: string;
      assessmentId: string;
    }) =>
      api(`/api/reports/students/${studentId}/subjects/${subjectId}/reset-restarts`, {
        method: 'POST',
        token,
        body: JSON.stringify({ assessmentId }),
      }),
    onSuccess: () => {
      toast.success('Restart counter reset');
      qc.invalidateQueries({ queryKey: ['report-student', selectedStudentId] });
    },
    onError: (e: Error) => toast.error(e.message || 'Reset failed'),
  });

  const pruneMut = useMutation({
    mutationFn: (password: string) =>
      api<{ ok: true; deleted: Record<string, number> }>('/api/reports/prune', {
        method: 'POST',
        token,
        body: JSON.stringify({ password, confirm: true }),
      }),
    onSuccess: (data) => {
      toast.success(
        `Pruned ${data.deleted.attempts ?? 0} attempts and ${data.deleted.responses ?? 0} responses`,
      );
      setPruneOpen(false);
      setPrunePassword('');
      qc.invalidateQueries({ queryKey: ['report-list'] });
      qc.invalidateQueries({ queryKey: ['report-student'] });
      qc.invalidateQueries({ queryKey: ['review-queue'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Prune failed — no data was changed'),
  });

  async function downloadExcel() {
    setExporting(true);
    try {
      const params = new URLSearchParams({ format: 'xlsx' });
      if (assessmentId) params.set('assessmentId', assessmentId);
      if (gradeId) params.set('gradeId', gradeId);
      if (subjectId) params.set('subjectId', subjectId);
      const res = await fetch(`${API_URL}/api/reports/export?${params}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const match = /filename="([^"]+)"/i.exec(disposition);
      a.download = match?.[1] || 'reports.xlsx';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported Excel');
      setExportConfirmOpen(false);
    } catch {
      toast.error('Export failed');
    } finally {
      setExporting(false);
    }
  }

  function changeTab(next: ReportType) {
    setType(next);
    setPage(1);
    setSelectedStudentId(null);
  }


  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Browse student, grade, assessment, subject, and question performance."
        actions={
          <>
            <Button
              variant="outline"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => {
                setPrunePassword('');
                setPruneOpen(true);
              }}
            >
              <Trash2 className="h-4 w-4" />
              Prune reports
            </Button>
            <Button variant="outline" onClick={() => setExportConfirmOpen(true)}>
              <Download className="h-4 w-4" />
              Export Excel
            </Button>
          </>
        }
      />

      <ConfirmDialog
        open={exportConfirmOpen}
        onOpenChange={(open) => {
          if (!exporting) setExportConfirmOpen(open);
        }}
        title="Export Excel report?"
        description="Download an Excel file for the current report filters (one sheet per subject)."
        confirmLabel="Export"
        loading={exporting}
        onConfirm={downloadExcel}
      />

      <AlertDialog
        open={pruneOpen}
        onOpenChange={(open) => {
          if (pruneMut.isPending) return;
          setPruneOpen(open);
          if (!open) setPrunePassword('');
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Prune all attempt data?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes every student attempt, response, and restart counter for this
              school, and resets student assessment status. Questions, assessments, and students stay.
              Enter your admin password to continue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-1">
            <Label htmlFor="prune-password">Admin password</Label>
            <Input
              id="prune-password"
              type="password"
              autoComplete="current-password"
              value={prunePassword}
              disabled={pruneMut.isPending}
              onChange={(e) => setPrunePassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && prunePassword.trim() && !pruneMut.isPending) {
                  e.preventDefault();
                  pruneMut.mutate(prunePassword);
                }
              }}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pruneMut.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={!prunePassword.trim() || pruneMut.isPending}
              onClick={(e) => {
                e.preventDefault();
                pruneMut.mutate(prunePassword);
              }}
            >
              {pruneMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Prune all attempts
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:shrink-0 sm:flex-row sm:items-center">
            {(type === 'students' || type === 'grade' || type === 'question') && (
              <Select
                value={gradeId || undefined}
                onValueChange={(v) => {
                  setGradeId(v === 'all' ? '' : v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue placeholder={type === 'grade' ? 'Select grade…' : 'All grades'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {type !== 'grade' ? <SelectItem value="all">All grades</SelectItem> : null}
                    {(filters.data?.grades ?? []).map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}

            {(type === 'assessment' || type === 'subject' || type === 'question') && (
              <Select
                value={assessmentId || undefined}
                onValueChange={(v) => {
                  setAssessmentId(v === 'all' ? '' : v);
                  setSubjectId('');
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue
                    placeholder={
                      type === 'assessment' || type === 'subject' ? 'Select assessment…' : 'All assessments'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {type === 'question' ? <SelectItem value="all">All assessments</SelectItem> : null}
                    {(filters.data?.assessments ?? []).map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}

            {(type === 'subject' || type === 'question') && (
              <Select
                value={subjectId || undefined}
                onValueChange={(v) => {
                  setSubjectId(v === 'all' ? '' : v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue placeholder={type === 'subject' ? 'Select subject…' : 'All subjects'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {type !== 'subject' ? <SelectItem value="all">All subjects</SelectItem> : null}
                    {(filters.data?.subjects ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}
          </div>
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
          <div>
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
              footer={
                <AdminPagination
                  page={page}
                  limit={limit}
                  total={listQuery.data?.total ?? 0}
                  onPageChange={setPage}
                  onLimitChange={(next) => {
                    setLimit(next);
                    setPage(1);
                  }}
                />
              }
            />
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
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-border bg-muted/20">
            <div className="space-y-1">
              <CardTitle className="font-display text-2xl">{detail.data.student.name}</CardTitle>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{detail.data.student.registrationId}</span>
                <span>·</span>
                <span>{detail.data.student.grade.label}</span>
                <Badge tone={progressStatusTone(detail.data.student.status)}>
                  {progressStatusLabel(detail.data.student.status)}
                </Badge>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => setSelectedStudentId(null)}>
              <X className="h-4 w-4" />
              Close
            </Button>
          </CardHeader>
          <CardContent className="space-y-6 pt-5">
            {detail.data.assessmentSummaries.length ? (
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Assessment summary
                </h3>
                <div className="overflow-hidden rounded-xl border border-border">
                  <Table className="min-w-0">
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Assessment</TableHead>
                        <TableHead className="whitespace-nowrap">Result</TableHead>
                        <TableHead className="whitespace-nowrap">Overall</TableHead>
                        <TableHead className="whitespace-nowrap">Subjects</TableHead>
                        <TableHead className="whitespace-nowrap">Pass mark</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.data.assessmentSummaries.map((s) => (
                        <TableRow key={s.assessmentId}>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          <TableCell>
                            <Badge tone={resultTone(s.result)}>
                              {s.result ? resultLabel(s.result) : 'n/a'}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {s.overallPct != null ? `${s.overallPct}%` : '—'}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{s.subjectsCompleted}</TableCell>
                          <TableCell className="whitespace-nowrap">≥ {s.passingScore}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </section>
            ) : null}

            {(detail.data.restarts?.length ?? 0) > 0 ? (
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Restart counters ({timerFunctionLabel('start-over')} mode)
                </h3>
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {detail.data.restarts!.map((r) => (
                    <li
                      key={`${r.assessmentId}-${r.subjectId}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <p className="font-medium">
                          {r.assessmentName}
                          <span className="text-muted-foreground"> · {r.subjectName}</span>
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Restarts: {r.restartCount}
                          {r.maxRestarts == null
                            ? ' · unlimited'
                            : ` · remaining ${r.restartsRemaining ?? 0} of ${r.maxRestarts}`}
                          {r.restartsExhausted ? ' · exhausted' : ''}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={resetRestartsMut.isPending || r.restartCount === 0}
                        onClick={() =>
                          resetRestartsMut.mutate({
                            studentId: selectedStudentId!,
                            subjectId: r.subjectId,
                            assessmentId: r.assessmentId,
                          })
                        }
                      >
                        Reset counter
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Subject attempts
              </h3>
              {detail.data.attempts.map((a) => (
                <div key={a.id} className="overflow-hidden rounded-xl border border-border">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-3.5">
                    <div>
                      <p className="font-medium">
                        {a.assessment.name}
                        <span className="text-muted-foreground"> · {a.subject.name}</span>
                      </p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {a.score ?? '—'}/{a.maxScore ?? '—'} ({a.pct ?? '—'}%)
                        {a.durationMinutes != null ? ` · ${a.durationMinutes} min` : ''}
                        {a.autoSubmitted ? ' · Auto-submitted' : ''}
                        {typeof a.restartCount === 'number'
                          ? ` · restarts ${a.restartCount}${
                              a.maxRestarts == null
                                ? ' (unlimited)'
                                : ` / ${a.maxRestarts}${a.restartsExhausted ? ' exhausted' : ''}`
                            }`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={a.result ? resultTone(a.result) : progressStatusTone(a.status)}>
                        {a.result ? resultLabel(a.result) : progressStatusLabel(a.status)}
                      </Badge>
                      {typeof a.restartCount === 'number' && a.restartCount > 0 ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={resetRestartsMut.isPending}
                          onClick={() =>
                            resetRestartsMut.mutate({
                              studentId: selectedStudentId!,
                              subjectId: a.subjectId,
                              assessmentId: a.assessmentId,
                            })
                          }
                        >
                          Reset restarts
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {a.responses.length ? (
                    <Table className="min-w-0">
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>Question</TableHead>
                          <TableHead>Answer</TableHead>
                          <TableHead className="whitespace-nowrap">Result</TableHead>
                          <TableHead className="whitespace-nowrap">Time</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {a.responses.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell className="max-w-xs font-medium">{r.questionText}</TableCell>
                            <TableCell className="max-w-sm break-words text-muted-foreground">
                              {formatAnswer(r.answer)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {r.isCorrect == null ? (
                                <Badge tone={r.needsReview ? 'warn' : 'default'}>
                                  {r.needsReview ? 'Needs review' : 'N/A'}
                                </Badge>
                              ) : r.isCorrect ? (
                                <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Correct
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-sm font-medium text-destructive">
                                  <XCircle className="h-3.5 w-3.5" />
                                  Wrong
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">
                              {formatDuration(r.timeSpentMs)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <p className="px-5 py-4 text-sm text-muted-foreground">No responses recorded.</p>
                  )}
                </div>
              ))}
              {!detail.data.attempts.length ? (
                <p className="rounded-xl border border-dashed border-border px-5 py-8 text-center text-sm text-muted-foreground">
                  No attempts yet.
                </p>
              ) : null}
            </section>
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
  footer,
}: {
  type: ReportType;
  rows: Record<string, unknown>[];
  onSelectStudent: (id: string) => void;
  footer?: ReactNode;
}) {
  if (!rows.length) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
        No rows for this report.
      </div>
    );
  }

  let body: ReactNode;

  if (type === 'question') {
    body = (
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Question</TableHead>
            <TableHead>Subject</TableHead>
            <TableHead className="whitespace-nowrap">Attempts</TableHead>
            <TableHead className="whitespace-nowrap">Accuracy</TableHead>
            <TableHead className="whitespace-nowrap">Avg time</TableHead>
            <TableHead className="whitespace-nowrap">Review</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={String(r.id)}>
              <TableCell className="max-w-[16rem] truncate font-medium" title={String(r.text ?? '')}>
                {String(r.text ?? '')}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {(r.subject as { name?: string })?.name}
              </TableCell>
              <TableCell className="whitespace-nowrap">{String(r.attempts ?? 0)}</TableCell>
              <TableCell className="whitespace-nowrap">
                {r.accuracyPct != null ? `${String(r.accuracyPct)}%` : '—'}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {formatDuration(typeof r.avgTimeMs === 'number' ? r.avgTimeMs : null)}
              </TableCell>
              <TableCell className="whitespace-nowrap">{String(r.needsReviewCount ?? 0)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  } else if (type === 'subject') {
    body = (
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Student</TableHead>
            <TableHead className="whitespace-nowrap">Reg ID</TableHead>
            <TableHead className="whitespace-nowrap">Score</TableHead>
            <TableHead className="whitespace-nowrap">Result</TableHead>
            <TableHead className="whitespace-nowrap">Time</TableHead>
            <TableHead className="whitespace-nowrap">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow
              key={String(r.attemptId)}
              className="cursor-pointer"
              onClick={() => onSelectStudent(String(r.studentId))}
            >
              <TableCell className="font-medium">{String(r.name)}</TableCell>
              <TableCell className="whitespace-nowrap">{String(r.registrationId)}</TableCell>
              <TableCell className="whitespace-nowrap">
                {String(r.score ?? '—')}/{String(r.maxScore ?? '—')} ({String(r.pct ?? '—')}%)
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <Badge tone={resultTone(r.result as string | null)}>
                  {resultLabel(r.result as string | null)}
                </Badge>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {r.durationMinutes != null ? `${String(r.durationMinutes)} min` : '—'}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={progressStatusTone(r.status as string)}>
                    {progressStatusLabel(r.status as string)}
                  </Badge>
                  {r.autoSubmitted ? <Badge tone="warn">Auto</Badge> : null}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  } else {
    body = (
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Student</TableHead>
            <TableHead className="whitespace-nowrap">Reg ID</TableHead>
            <TableHead className="whitespace-nowrap">Subjects</TableHead>
            <TableHead className="whitespace-nowrap">Overall</TableHead>
            <TableHead className="whitespace-nowrap">Result</TableHead>
            <TableHead className="whitespace-nowrap">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow
              key={String(r.id)}
              className="cursor-pointer"
              onClick={() => onSelectStudent(String(r.id))}
            >
              <TableCell className="font-medium">{String(r.name)}</TableCell>
              <TableCell className="whitespace-nowrap">{String(r.registrationId)}</TableCell>
              <TableCell className="whitespace-nowrap">
                {String(r.subjectsCompleted ?? 0)}
                {r.totalSubjects != null ? ` / ${String(r.totalSubjects)}` : ''}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {r.overallPct != null ? `${String(r.overallPct)}%` : '—'}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <Badge tone={resultTone(r.result as string | null)}>
                  {resultLabel(r.result as string | null)}
                </Badge>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <Badge tone={progressStatusTone(r.status as string | null)}>
                  {progressStatusLabel(r.status as string | null)}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {body}
      {footer}
    </div>
  );
}
