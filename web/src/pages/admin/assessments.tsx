import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { useDebounce } from '@/hooks/use-debounce';
import { PageHeader } from '@/components/admin/page-header';
import { AdminPagination } from '@/components/admin/pagination';
import { DataTable, RetryBlock, type Column } from '@/components/admin/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
  maxRestarts?: number | null;
  instructions?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  gradeId: string;
  grade: { id: string; label: string };
  subjects: { subjectId: string; sortOrder: number; subject: { id: string; name: string } }[];
};

type RestartMode = 'unlimited' | 'disabled' | 'limited';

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
  restartMode: RestartMode;
  maxRestartsLimited: number;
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
  restartMode: 'unlimited',
  maxRestartsLimited: 5,
  instructions: '',
  startsAt: '',
  endsAt: '',
  subjectIds: [],
};

function maxRestartsFromForm(form: FormState): number | null {
  if (form.restartMode === 'unlimited') return null;
  if (form.restartMode === 'disabled') return 0;
  return Math.max(0, Number(form.maxRestartsLimited) || 0);
}

function restartModeFromValue(maxRestarts: number | null | undefined): RestartMode {
  if (maxRestarts == null) return 'unlimited';
  if (maxRestarts === 0) return 'disabled';
  return 'limited';
}

function statusTone(status: string): 'success' | 'warn' | 'danger' | 'default' {
  if (status === 'published') return 'success';
  if (status === 'draft') return 'warn';
  if (status === 'closed') return 'danger';
  return 'default';
}

function statusLabel(status: string) {
  if (status === 'published') return 'Published';
  if (status === 'draft') return 'Draft';
  if (status === 'closed') return 'Closed';
  return status;
}

export function AssessmentsPage() {
  const { token } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [dragSubjectId, setDragSubjectId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [statusConfirm, setStatusConfirm] = useState<{
    id: string;
    action: 'publish' | 'close';
    label: string;
  } | null>(null);

  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 300);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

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
    queryFn: () =>
      api<{ assessments: Assessment[]; timerFunction?: string }>('/api/assessments', { token }),
  });
  const timerFunction = assessments.data?.timerFunction ?? 'start-over';

  const activeGrades = useMemo(
    () => (grades.data?.grades ?? []).filter((g) => g.isActive !== false),
    [grades.data?.grades],
  );
  const activeSubjects = useMemo(
    () => (subjects.data?.subjects ?? []).filter((s) => s.isActive !== false),
    [subjects.data?.subjects],
  );

  const filtered = useMemo(() => {
    let rows = assessments.data?.assessments ?? [];
    const needle = debouncedQ.trim().toLowerCase();
    if (needle) {
      rows = rows.filter(
        (a) =>
          a.name.toLowerCase().includes(needle) || a.grade.label.toLowerCase().includes(needle),
      );
    }
    if (statusFilter !== 'all') {
      rows = rows.filter((a) => a.status === statusFilter);
    }
    if (gradeFilter !== 'all') {
      rows = rows.filter((a) => a.gradeId === gradeFilter || a.grade.id === gradeFilter);
    }
    return rows;
  }, [assessments.data?.assessments, debouncedQ, statusFilter, gradeFilter]);

  const total = filtered.length;
  const pageRows = useMemo(() => {
    const start = (page - 1) * limit;
    return filtered.slice(start, start + limit);
  }, [filtered, page, limit]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, statusFilter, gradeFilter]);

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
        restartMode: restartModeFromValue(a.maxRestarts),
        maxRestartsLimited: a.maxRestarts && a.maxRestarts > 0 ? a.maxRestarts : 5,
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
        maxRestarts: maxRestartsFromForm(form),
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
        className: 'min-w-[10rem]',
        cell: (a) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{a.name}</p>
            <div className="mt-1">
              <Badge tone="default" className="font-normal">
                {a.grade.label}
              </Badge>
            </div>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        className: 'whitespace-nowrap',
        cell: (a) => <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>,
      },
      {
        key: 'config',
        header: 'Config',
        className: 'hidden md:table-cell',
        cell: (a) => (
          <span
            className="text-sm text-muted-foreground"
            title={`${a.questionsPerSubject} questions · ${a.timerMinutes} min · pass ${a.passingScore}%`}
          >
            {a.questionsPerSubject} q · {a.timerMinutes}m · {a.passingScore}%
          </span>
        ),
      },
      {
        key: 'subjects',
        header: 'Subjects',
        className: 'hidden lg:table-cell max-w-[14rem]',
        cell: (a) => {
          const chain = a.subjects.map((s) => s.subject.name).join(' → ');
          return (
            <span className="block truncate text-sm text-muted-foreground" title={chain}>
              {chain || '—'}
            </span>
          );
        },
      },
      {
        key: 'scores',
        header: 'Scores',
        className: 'hidden sm:table-cell whitespace-nowrap',
        cell: (a) => (
          <Badge tone={a.showScoresToStudent ? 'success' : 'default'}>
            {a.showScoresToStudent ? 'Visible' : 'Hidden'}
          </Badge>
        ),
      },
      {
        key: 'actions',
        header: '',
        className: 'text-right',
        cell: (a) => (
          <div
            className="flex flex-nowrap items-center justify-end gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <Button size="sm" variant="outline" onClick={() => nav(`/admin/assessments/${a.id}`)}>
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Open</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => openEdit(a.id)}>
              <Pencil className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Edit</span>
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
                <span className="hidden sm:inline">{a.status === 'closed' ? 'Republish' : 'Publish'}</span>
              </Button>
            ) : null}
            {a.status === 'published' ? (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setStatusConfirm({ id: a.id, action: 'close', label: 'Close' })}
              >
                <PowerOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Close</span>
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [nav],
  );

  function toggleSubject(id: string) {
    setForm((f) => ({
      ...f,
      subjectIds: f.subjectIds.includes(id) ? f.subjectIds.filter((x) => x !== id) : [...f.subjectIds, id],
    }));
  }

  function moveSubject(id: string, direction: -1 | 1) {
    setForm((f) => {
      const idx = f.subjectIds.indexOf(id);
      if (idx < 0) return f;
      const next = idx + direction;
      if (next < 0 || next >= f.subjectIds.length) return f;
      const subjectIds = [...f.subjectIds];
      [subjectIds[idx], subjectIds[next]] = [subjectIds[next], subjectIds[idx]];
      return { ...f, subjectIds };
    });
  }

  function reorderSubject(fromId: string, toId: string) {
    setForm((f) => {
      const from = f.subjectIds.indexOf(fromId);
      const to = f.subjectIds.indexOf(toId);
      if (from < 0 || to < 0 || from === to) return f;
      const subjectIds = [...f.subjectIds];
      const [item] = subjectIds.splice(from, 1);
      subjectIds.splice(to, 0, item);
      return { ...f, subjectIds };
    });
  }

  function clearSubjectDrag() {
    setDragSubjectId(null);
    setDropTargetId(null);
  }

  const subjectsForOrder = useMemo(() => {
    const byId = new Map(activeSubjects.map((s) => [s.id, s]));
    const selected = form.subjectIds.map((id) => byId.get(id)).filter(Boolean) as {
      id: string;
      name: string;
      isActive: boolean;
    }[];
    const selectedSet = new Set(form.subjectIds);
    const unselected = activeSubjects.filter((s) => !selectedSet.has(s.id));
    return [...selected, ...unselected];
  }, [activeSubjects, form.subjectIds]);

  return (
    <div>
      <PageHeader
        title="Assessments"
        description={
          assessments.isPending
            ? 'Create, configure, publish, and update grade assessments.'
            : `${total} assessment${total === 1 ? '' : 's'}${debouncedQ || statusFilter !== 'all' || gradeFilter !== 'all' ? ' matching filters' : ''} · Server timer mode: ${timerFunction}`
        }
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New assessment
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by name or grade…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:shrink-0 sm:flex-row sm:items-center">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="published">Published</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select value={gradeFilter} onValueChange={setGradeFilter}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue placeholder="Grade" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">All grades</SelectItem>
                {activeGrades.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      {assessments.isError ? (
        <RetryBlock
          message={assessments.error instanceof Error ? assessments.error.message : 'Failed to load assessments.'}
          onRetry={() => assessments.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={pageRows}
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
          footer={
            total > 0 ? (
              <AdminPagination
                page={page}
                limit={limit}
                total={total}
                onPageChange={setPage}
                onLimitChange={(n) => {
                  setLimit(n);
                  setPage(1);
                }}
              />
            ) : null
          }
        />
      )}

      <Sheet
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) clearSubjectDrag();
        }}
      >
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
                <Select
                  value={form.gradeId || undefined}
                  onValueChange={(v) => setForm({ ...form, gradeId: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select grade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {activeGrades.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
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
                <Textarea
                  value={form.instructions}
                  onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ['shuffleQuestions', 'Shuffle questions'],
                    ['shuffleOptions', 'Shuffle options'],
                    ['showScoresToStudent', 'Show scores to students'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                  >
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
                <Label>Max restarts (per subject)</Label>
                <p className="text-xs text-muted-foreground">
                  Applies when server <code className="text-foreground">TIMER_FUNCTION=start-over</code>. Current
                  mode: {timerFunction}.
                </p>
                <Select
                  value={form.restartMode}
                  onValueChange={(v) => setForm({ ...form, restartMode: v as RestartMode })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="unlimited">Unlimited restarts</SelectItem>
                      <SelectItem value="disabled">Disable restarts (lock after first interrupt)</SelectItem>
                      <SelectItem value="limited">Limited restarts</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {form.restartMode === 'limited' ? (
                  <Input
                    type="number"
                    min={1}
                    value={form.maxRestartsLimited}
                    onChange={(e) => setForm({ ...form, maxRestartsLimited: Number(e.target.value) })}
                  />
                ) : null}
              </div>
              <div className="space-y-2">
                <Label>Subject order</Label>
                <p className="text-xs text-muted-foreground">
                  Check subjects to include, then drag or use the arrows to set the order students take them.
                </p>
                <div
                  className="space-y-2"
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      setDropTargetId(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    clearSubjectDrag();
                  }}
                  onDragOver={(e) => {
                    if (dragSubjectId) e.preventDefault();
                  }}
                >
                  {subjectsForOrder.map((s) => {
                    const selectedIdx = form.subjectIds.indexOf(s.id);
                    const selected = selectedIdx >= 0;
                    const isDragging = dragSubjectId === s.id;
                    const isDropTarget = selected && dropTargetId === s.id && dragSubjectId !== s.id;
                    return (
                      <div
                        key={s.id}
                        className={cn(
                          'flex items-center gap-2 rounded-lg border border-border px-2 py-2 text-sm transition-colors',
                          isDragging && 'opacity-50',
                          isDropTarget && 'border-primary bg-accent',
                        )}
                        onDragOver={
                          selected
                            ? (e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragSubjectId && dragSubjectId !== s.id) setDropTargetId(s.id);
                              }
                            : undefined
                        }
                        onDrop={
                          selected
                            ? (e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                const fromId = e.dataTransfer.getData('text/plain') || dragSubjectId;
                                if (fromId && fromId !== s.id) reorderSubject(fromId, s.id);
                                clearSubjectDrag();
                              }
                            : undefined
                        }
                      >
                        {selected ? (
                          <button
                            type="button"
                            draggable
                            aria-label={`Drag to reorder ${s.name}`}
                            className="inline-flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground active:cursor-grabbing"
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', s.id);
                              setDragSubjectId(s.id);
                            }}
                            onDragEnd={clearSubjectDrag}
                          >
                            <GripVertical className="h-4 w-4" />
                          </button>
                        ) : (
                          <span className="inline-flex h-7 w-7 shrink-0" aria-hidden />
                        )}
                        <label className="flex min-w-0 flex-1 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleSubject(s.id)}
                          />
                          <span className="truncate">{s.name}</span>
                        </label>
                        {selected ? (
                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              disabled={selectedIdx === 0}
                              aria-label={`Move ${s.name} up`}
                              onClick={() => moveSubject(s.id, -1)}
                            >
                              <ChevronUp className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              disabled={selectedIdx === form.subjectIds.length - 1}
                              aria-label={`Move ${s.name} down`}
                              onClick={() => moveSubject(s.id, 1)}
                            >
                              <ChevronDown className="h-4 w-4" />
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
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
