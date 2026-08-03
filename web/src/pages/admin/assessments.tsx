import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Loader2, Pencil, Plus, Power, PowerOff } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/admin/page-header';
import { DataTable, RetryBlock, type Column } from '@/components/admin/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { ConfirmDialog } from '@/components/confirm-dialog';

type Assessment = {
  id: string;
  name: string;
  status: string;
  showScoresToStudent: boolean;
  timerMinutes: number;
  warningMinutes: number;
  questionsPerSubject: number;
  passingScore: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  instructions?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  gradeId: string;
  grade: { id: string; label: string };
  subjects: { subjectId: string; sortOrder: number; subject: { id: string; name: string } }[];
};

type FormState = {
  name: string;
  gradeId: string;
  questionsPerSubject: number;
  timerMinutes: number;
  warningMinutes: number;
  passingScore: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showScoresToStudent: boolean;
  instructions: string;
  startsAt: string;
  endsAt: string;
  subjectIds: string[];
};

const emptyForm: FormState = {
  name: '',
  gradeId: '',
  questionsPerSubject: 5,
  timerMinutes: 60,
  warningMinutes: 5,
  passingScore: 40,
  shuffleQuestions: true,
  shuffleOptions: true,
  showScoresToStudent: false,
  instructions: '',
  startsAt: '',
  endsAt: '',
  subjectIds: [],
};

function statusTone(status: string): 'success' | 'warn' | 'danger' | 'default' {
  if (status === 'published') return 'success';
  if (status === 'draft') return 'warn';
  if (status === 'closed') return 'danger';
  return 'default';
}

export function AssessmentsPage() {
  const { token } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [statusConfirm, setStatusConfirm] = useState<{
    id: string;
    action: 'publish' | 'close';
    label: string;
  } | null>(null);

  const grades = useQuery({
    queryKey: ['grades'],
    enabled: !!token,
    queryFn: () =>
      api<{ grades: { id: string; label: string; isActive: boolean }[] }>('/api/settings/grades', { token }),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    enabled: !!token,
    queryFn: () =>
      api<{ subjects: { id: string; name: string; isActive: boolean }[] }>('/api/settings/subjects', {
        token,
      }),
  });
  const assessments = useQuery({
    queryKey: ['assessments'],
    enabled: !!token,
    queryFn: () => api<{ assessments: Assessment[] }>('/api/assessments', { token }),
  });

  const activeGrades = useMemo(
    () => (grades.data?.grades ?? []).filter((g) => g.isActive !== false),
    [grades.data?.grades],
  );
  const activeSubjects = useMemo(
    () => (subjects.data?.subjects ?? []).filter((s) => s.isActive !== false),
    [subjects.data?.subjects],
  );

  useEffect(() => {
    if (!form.subjectIds.length && activeSubjects.length) {
      setForm((f) => ({ ...f, subjectIds: activeSubjects.map((s) => s.id) }));
    }
  }, [activeSubjects, form.subjectIds.length]);

  function openCreate() {
    setEditingId(null);
    setForm({
      ...emptyForm,
      subjectIds: activeSubjects.map((s) => s.id),
    });
    setOpen(true);
  }

  async function openEdit(id: string) {
    setEditingId(id);
    setOpen(true);
    try {
      const res = await api<{ assessment: Assessment }>(`/api/assessments/${id}`, { token });
      const a = res.assessment;
      setForm({
        name: a.name,
        gradeId: a.gradeId || a.grade.id,
        questionsPerSubject: a.questionsPerSubject,
        timerMinutes: a.timerMinutes,
        warningMinutes: a.warningMinutes,
        passingScore: a.passingScore,
        shuffleQuestions: a.shuffleQuestions,
        shuffleOptions: a.shuffleOptions,
        showScoresToStudent: a.showScoresToStudent,
        instructions: a.instructions ?? '',
        startsAt: a.startsAt ?? '',
        endsAt: a.endsAt ?? '',
        subjectIds: a.subjects.map((s) => s.subjectId || s.subject.id),
      });
    } catch {
      toast.error('Failed to load assessment');
      setOpen(false);
    }
  }

  const saveMut = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        gradeId: form.gradeId,
        questionsPerSubject: Number(form.questionsPerSubject),
        timerMinutes: Number(form.timerMinutes),
        warningMinutes: Number(form.warningMinutes),
        passingScore: Number(form.passingScore),
        shuffleQuestions: form.shuffleQuestions,
        shuffleOptions: form.shuffleOptions,
        showScoresToStudent: form.showScoresToStudent,
        instructions: form.instructions || null,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        subjectIds: form.subjectIds,
      };
      if (editingId) {
        return api(`/api/assessments/${editingId}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify(payload),
        });
      }
      return api('/api/assessments', { method: 'POST', token, body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      toast.success(editingId ? 'Assessment updated' : 'Assessment created');
      qc.invalidateQueries({ queryKey: ['assessments'] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message || 'Save failed'),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'publish' | 'close' }) =>
      api(`/api/assessments/${id}/${action}`, { method: 'POST', token }),
    onSuccess: (_, vars) => {
      toast.success(vars.action === 'publish' ? 'Assessment published / reopened' : 'Assessment closed');
      qc.invalidateQueries({ queryKey: ['assessments'] });
      setStatusConfirm(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Action failed'),
  });

  const columns = useMemo<Column<Assessment>[]>(
    () => [
      {
        key: 'name',
        header: 'Name',
        cell: (a) => (
          <div>
            <p className="font-medium">{a.name}</p>
            <p className="text-xs text-muted-foreground">{a.grade.label}</p>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        cell: (a) => <Badge tone={statusTone(a.status)}>{a.status}</Badge>,
      },
      {
        key: 'config',
        header: 'Config',
        cell: (a) => (
          <span className="text-muted-foreground">
            {a.questionsPerSubject} q · {a.timerMinutes}m · pass {a.passingScore}%
          </span>
        ),
      },
      {
        key: 'subjects',
        header: 'Subjects',
        cell: (a) => a.subjects.map((s) => s.subject.name).join(' → '),
      },
      {
        key: 'scores',
        header: 'Scores',
        cell: (a) => (a.showScoresToStudent ? 'Visible' : 'Hidden'),
      },
      {
        key: 'actions',
        header: 'Actions',
        cell: (a) => (
          <div className="flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
            <Button size="sm" variant="outline" onClick={() => nav(`/admin/assessments/${a.id}`)}>
              <Eye className="h-3.5 w-3.5" />
              Open
            </Button>
            <Button size="sm" variant="outline" onClick={() => openEdit(a.id)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            {a.status === 'draft' || a.status === 'closed' ? (
              <Button
                size="sm"
                onClick={() =>
                  setStatusConfirm({
                    id: a.id,
                    action: 'publish',
                    label: a.status === 'closed' ? 'Republish' : 'Publish',
                  })
                }
              >
                <Power className="h-3.5 w-3.5" />
                {a.status === 'closed' ? 'Republish' : 'Publish'}
              </Button>
            ) : null}
            {a.status === 'published' ? (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setStatusConfirm({ id: a.id, action: 'close', label: 'Close' })}
              >
                <PowerOff className="h-3.5 w-3.5" />
                Close
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [statusMut, nav],
  );

  function toggleSubject(id: string) {
    setForm((f) => ({
      ...f,
      subjectIds: f.subjectIds.includes(id) ? f.subjectIds.filter((x) => x !== id) : [...f.subjectIds, id],
    }));
  }

  return (
    <div>
      <PageHeader
        title="Assessments"
        description="Create, configure, publish, and update grade assessments."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New assessment
          </Button>
        }
      />

      {assessments.isError ? (
        <RetryBlock
          message={assessments.error instanceof Error ? assessments.error.message : 'Failed to load assessments.'}
          onRetry={() => assessments.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={assessments.data?.assessments ?? []}
          loading={assessments.isPending}
          emptyTitle="No assessments yet"
          emptyDescription="Create your first assessment for a grade."
          onRowClick={(a) => nav(`/admin/assessments/${a.id}`)}
          emptyAction={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create assessment
            </Button>
          }
        />
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="max-w-xl">
          <SheetHeader>
            <SheetTitle>{editingId ? 'Edit assessment' : 'Create assessment'}</SheetTitle>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col">
          <SheetBody className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Grade</Label>
              <select
                className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
                value={form.gradeId}
                onChange={(e) => setForm({ ...form, gradeId: e.target.value })}
              >
                <option value="">Select grade</option>
                {activeGrades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Questions / subject</Label>
                <Input
                  type="number"
                  value={form.questionsPerSubject}
                  onChange={(e) => setForm({ ...form, questionsPerSubject: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <Label>Timer (minutes)</Label>
                <Input
                  type="number"
                  value={form.timerMinutes}
                  onChange={(e) => setForm({ ...form, timerMinutes: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <Label>Warning (minutes)</Label>
                <Input
                  type="number"
                  value={form.warningMinutes}
                  onChange={(e) => setForm({ ...form, warningMinutes: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <Label>Passing score %</Label>
                <Input
                  type="number"
                  value={form.passingScore}
                  onChange={(e) => setForm({ ...form, passingScore: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Starts at</Label>
                <DateTimePicker
                  value={form.startsAt ? new Date(form.startsAt) : null}
                  onChange={(d) => setForm({ ...form, startsAt: d ? d.toISOString() : '' })}
                  placeholder="Optional start date & time"
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Ends at</Label>
                <DateTimePicker
                  value={form.endsAt ? new Date(form.endsAt) : null}
                  onChange={(d) => setForm({ ...form, endsAt: d ? d.toISOString() : '' })}
                  placeholder="Optional end date & time"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Instructions</Label>
              <Textarea value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ['shuffleQuestions', 'Shuffle questions'],
                  ['shuffleOptions', 'Shuffle options'],
                  ['showScoresToStudent', 'Show scores to students'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="space-y-2">
              <Label>Subject order</Label>
              <div className="space-y-2">
                {activeSubjects.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                    <input type="checkbox" checked={form.subjectIds.includes(s.id)} onChange={() => toggleSubject(s.id)} />
                    {s.name}
                  </label>
                ))}
              </div>
            </div>
          </SheetBody>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={saveMut.isPending || !form.name || !form.gradeId || !form.subjectIds.length}
              onClick={() => saveMut.mutate()}
            >
              {saveMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editingId ? 'Save changes' : 'Create'}
            </Button>
          </SheetFooter>
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={!!statusConfirm}
        onOpenChange={(v) => !v && setStatusConfirm(null)}
        title={`${statusConfirm?.label ?? 'Confirm'} assessment?`}
        description={
          statusConfirm?.action === 'close'
            ? 'Students will no longer be able to start this assessment.'
            : 'Students in this grade will be able to take the assessment once published.'
        }
        confirmLabel={statusConfirm?.label ?? 'Confirm'}
        variant={statusConfirm?.action === 'close' ? 'destructive' : 'default'}
        loading={statusMut.isPending}
        onConfirm={() => {
          if (statusConfirm) statusMut.mutate({ id: statusConfirm.id, action: statusConfirm.action });
        }}
      />
    </div>
  );
}
