import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardList, FileQuestion, Loader2, Power, PowerOff, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { assessmentStatusLabel, assessmentStatusTone } from '@/lib/labels';
import { PageHeader } from '@/components/admin/page-header';
import { RetryBlock } from '@/components/admin/data-table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { PasswordConfirmDialog } from '@/components/password-confirm-dialog';

type Assessment = {
  id: string;
  name: string;
  status: string;
  timerMinutes: number;
  questionsPerSubject: number;
  passingScore: number;
  showScoresToStudent: boolean;
  allowPrevious?: boolean;
  instructions?: string | null;
  gradeId: string;
  grade: { id: string; label: string };
  subjects: { subjectId: string; sortOrder: number; subject: { id: string; name: string } }[];
};

export function AssessmentDetailPage() {
  const { assessmentId } = useParams();
  const { token } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();

  const assessment = useQuery({
    queryKey: ['assessment', assessmentId],
    enabled: !!token && !!assessmentId,
    queryFn: () => api<{ assessment: Assessment }>(`/api/assessments/${assessmentId}`, { token }),
  });

  const [statusConfirm, setStatusConfirm] = useState<'publish' | 'close' | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  const statusMut = useMutation({
    mutationFn: (action: 'publish' | 'close') =>
      api(`/api/assessments/${assessmentId}/${action}`, { method: 'POST', token }),
    onSuccess: (_, action) => {
      toast.success(action === 'publish' ? 'Assessment published / reopened' : 'Assessment closed');
      qc.invalidateQueries({ queryKey: ['assessment', assessmentId] });
      qc.invalidateQueries({ queryKey: ['assessments'] });
      setStatusConfirm(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Action failed'),
  });

  const deleteMut = useMutation({
    mutationFn: () =>
      api(`/api/assessments/${assessmentId}`, {
        method: 'DELETE',
        token,
        body: JSON.stringify({ password: deletePassword, confirm: true }),
      }),
    onSuccess: () => {
      toast.success('Assessment deleted');
      qc.invalidateQueries({ queryKey: ['assessments'] });
      nav('/admin/assessments');
    },
    onError: (e: Error) => toast.error(e.message || 'Delete failed'),
  });

  const a = assessment.data?.assessment;

  if (assessment.isError) {
    return (
      <RetryBlock
        message={assessment.error instanceof Error ? assessment.error.message : 'Failed to load assessment.'}
        onRetry={() => assessment.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => nav('/admin/assessments')}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
      </div>

      <PageHeader
        title={a?.name ?? 'Assessment'}
        description={
          a
            ? `${a.grade.label} · ${a.questionsPerSubject} questions/round · ${a.timerMinutes}m timer`
            : 'Loading…'
        }
        actions={
          a ? (
            <>
              <Badge tone={assessmentStatusTone(a.status)}>{assessmentStatusLabel(a.status)}</Badge>
              <Button size="sm" variant="outline" asChild>
                <Link to={`/admin/assessments/${a.id}/responses`}>
                  <ClipboardList className="h-4 w-4" />
                  Responses
                </Link>
              </Button>
              {a.status === 'draft' || a.status === 'closed' ? (
                <Button size="sm" disabled={statusMut.isPending} onClick={() => setStatusConfirm('publish')}>
                  {statusMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
                  {a.status === 'closed' ? 'Republish' : 'Publish'}
                </Button>
              ) : null}
              {a.status === 'published' ? (
                <Button size="sm" variant="destructive" disabled={statusMut.isPending} onClick={() => setStatusConfirm('close')}>
                  <PowerOff className="h-4 w-4" />
                  Close
                </Button>
              ) : null}
              {a.status === 'draft' || a.status === 'closed' ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={deleteMut.isPending}
                  onClick={() => {
                    setDeletePassword('');
                    setDeleteOpen(true);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              ) : null}
            </>
          ) : null
        }
      />

      {assessment.isPending || !a ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Overview</CardTitle>
              <CardDescription>Grade-scoped assessment. Students in other grades cannot access it.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <p className="text-muted-foreground">Grade</p>
                <p className="font-medium">{a.grade.label}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Pass mark</p>
                <p className="font-medium">{a.passingScore}%</p>
              </div>
              <div>
                <p className="text-muted-foreground">Results to students</p>
                <p className="font-medium">{a.showScoresToStudent ? 'Visible' : 'Hidden'}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Previous question</p>
                <p className="font-medium">{a.allowPrevious ? 'Allowed' : 'Disabled'}</p>
              </div>
              {a.instructions ? (
                <div className="sm:col-span-2 lg:col-span-3">
                  <p className="text-muted-foreground">Instructions</p>
                  <p className="mt-1">{a.instructions}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Rounds</CardTitle>
              <CardDescription>
                Each round is a subject segment. Manage questions for that grade and subject only.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!a.subjects.length ? (
                <p className="text-sm text-muted-foreground">No rounds configured. Edit the assessment to add subjects.</p>
              ) : (
                <ul className="space-y-2">
                  {a.subjects.map((round, idx) => (
                    <li
                      key={round.subjectId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-4 py-3"
                    >
                      <div>
                        <p className="font-medium">
                          Round {idx + 1}: {round.subject.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Order {round.sortOrder} · {a.questionsPerSubject} questions from this subject bank
                        </p>
                      </div>
                      <Button size="sm" asChild>
                        <Link to={`/admin/assessments/${a.id}/rounds/${round.subjectId}/questions`}>
                          <FileQuestion className="h-4 w-4" />
                          Questions
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <PasswordConfirmDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (deleteMut.isPending) return;
          if (!open) {
            setDeleteOpen(false);
            setDeletePassword('');
          }
        }}
        title="Delete assessment?"
        description="This removes the assessment and its attempts. Questions linked only to this assessment will be unlinked. Enter your admin password to confirm."
        password={deletePassword}
        onPasswordChange={setDeletePassword}
        confirmLabel="Delete assessment"
        loading={deleteMut.isPending}
        onConfirm={() => deleteMut.mutate()}
      />

      <ConfirmDialog
        open={statusConfirm === 'publish'}
        onOpenChange={(v) => !v && setStatusConfirm(null)}
        title={a?.status === 'closed' ? 'Republish assessment?' : 'Publish assessment?'}
        description={
          a?.status === 'closed'
            ? 'Students will see this assessment again within the start/end window.'
            : 'Students in the selected grades will be able to take this assessment once it is within the window.'
        }
        confirmLabel={a?.status === 'closed' ? 'Republish' : 'Publish'}
        loading={statusMut.isPending}
        onConfirm={() => statusMut.mutate('publish')}
      />
      <ConfirmDialog
        open={statusConfirm === 'close'}
        onOpenChange={(v) => !v && setStatusConfirm(null)}
        title="Close assessment?"
        description="Students will no longer be able to start or continue this assessment."
        confirmLabel="Close"
        variant="destructive"
        loading={statusMut.isPending}
        onConfirm={() => statusMut.mutate('close')}
      />
    </div>
  );
}
