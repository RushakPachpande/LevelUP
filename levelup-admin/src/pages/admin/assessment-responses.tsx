import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardList, FilterX, Loader2, Search, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { progressStatusLabel, progressStatusTone } from '@/lib/labels';
import { PageHeader } from '@/components/admin/page-header';
import { RetryBlock } from '@/components/admin/data-table';
import {
  DeleteAttemptDialog,
  type DeleteAttemptTarget,
} from '@/components/delete-attempt-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type AssessmentAttemptsPayload = {
  assessment: {
    id: string;
    name: string;
    status: string;
    subjects: { id: string; name: string; sortOrder: number }[];
  };
  attempts: {
    id: string;
    status: string;
    autoSubmitted: boolean;
    score: number | null;
    maxScore: number | null;
    startedAt: string;
    submittedAt: string | null;
    student: { id: string; name: string; registrationId: string };
    subject: { id: string; name: string };
  }[];
};

function formatSubmitted(iso: string | null) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return '—';
  }
}

export function AssessmentResponsesPage() {
  const { assessmentId } = useParams();
  const { token, user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const canDelete = user?.role === 'admin';

  const [subjectId, setSubjectId] = useState('');
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 1000);
  const searchQ = debouncedQ.trim();
  const [deleteTarget, setDeleteTarget] = useState<DeleteAttemptTarget | null>(null);

  const list = useQuery({
    queryKey: ['assessment-attempts', assessmentId, subjectId, searchQ],
    enabled: !!token && !!assessmentId,
    queryFn: () => {
      const params = new URLSearchParams({ assessmentId: assessmentId! });
      if (subjectId) params.set('subjectId', subjectId);
      if (searchQ) params.set('q', searchQ);
      return api<AssessmentAttemptsPayload>(`/api/reports/assessment-attempts?${params}`, { token });
    },
  });

  const subjects = list.data?.assessment.subjects ?? [];
  const attempts = list.data?.attempts ?? [];

  const hasFilters = !!subjectId || searchQ.length > 0;

  const emptyMessage = useMemo(() => {
    if (hasFilters) return 'No attempts match these filters.';
    return 'No student attempts for this assessment yet.';
  }, [hasFilters]);

  function clearFilters() {
    setSubjectId('');
    setQ('');
  }

  if (list.isError) {
    return (
      <RetryBlock
        message={list.error instanceof Error ? list.error.message : 'Failed to load responses.'}
        onRetry={() => list.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => nav(`/admin/assessments/${assessmentId}`)}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
      </div>

      <PageHeader
        title={list.data?.assessment.name ? `${list.data.assessment.name} · Responses` : 'Responses'}
        description="View subject attempts and grant a re-attempt by deleting a student's responses."
      />

      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by name or registration ID…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:shrink-0 sm:flex-row sm:items-center">
              <Select
                value={subjectId || undefined}
                onValueChange={(v) => setSubjectId(v === 'all' ? '' : v)}
              >
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="All subjects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">All subjects</SelectItem>
                    {subjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasFilters && !q}
                onClick={clearFilters}
              >
                <FilterX className="h-4 w-4" />
                Clear filters
              </Button>
            </div>
          </div>

          {list.isPending ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : attempts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-5 py-10 text-center text-sm text-muted-foreground">
              <ClipboardList className="mx-auto mb-2 h-8 w-8 opacity-40" />
              {emptyMessage}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Student</TableHead>
                    <TableHead className="whitespace-nowrap">Reg ID</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="whitespace-nowrap">Score</TableHead>
                    <TableHead className="whitespace-nowrap">Submitted</TableHead>
                    <TableHead className="whitespace-nowrap">Auto</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {attempts.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">{a.student.name}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {a.student.registrationId}
                      </TableCell>
                      <TableCell>{a.subject.name}</TableCell>
                      <TableCell>
                        <Badge tone={progressStatusTone(a.status)}>
                          {progressStatusLabel(a.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {a.score != null && a.maxScore != null
                          ? `${a.score}/${a.maxScore}`
                          : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {formatSubmitted(a.submittedAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {a.autoSubmitted ? 'Yes' : 'No'}
                      </TableCell>
                      <TableCell className="text-right">
                        {canDelete ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() =>
                              setDeleteTarget({
                                attemptId: a.id,
                                studentName: a.student.name,
                                subjectName: a.subject.name,
                                assessmentName: list.data?.assessment.name ?? 'Assessment',
                              })
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">Admin only</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {list.isFetching && !list.isPending ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Updating…
            </p>
          ) : null}
        </CardContent>
      </Card>

      <DeleteAttemptDialog
        target={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onDeleted={() => {
          void qc.invalidateQueries({ queryKey: ['assessment-attempts', assessmentId] });
          void qc.invalidateQueries({ queryKey: ['report-student'] });
          void qc.invalidateQueries({ queryKey: ['report-list'] });
          void qc.invalidateQueries({ queryKey: ['reports-dashboard'] });
        }}
      />
    </div>
  );
}
