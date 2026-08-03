import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Upload,
  UserCog,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { PageHeader } from '@/components/admin/page-header';
import { AdminPagination } from '@/components/admin/pagination';
import { DataTable, RetryBlock, type Column } from '@/components/admin/data-table';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { UPLOAD_LIMITS, assertFileSize, formatMb } from '@/lib/upload-limits';

type Student = {
  id: string;
  registrationId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  isActive: boolean;
  gradeId: string;
  grade: { id: string; label: string };
};

type StudentForm = {
  registrationId: string;
  name: string;
  email: string;
  phone: string;
  gradeId: string;
};

const emptyForm: StudentForm = {
  registrationId: '',
  name: '',
  email: '',
  phone: '',
  gradeId: '',
};

export function StudentsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 400);
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentForm>(emptyForm);
  const [importing, setImporting] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<Student | null>(null);

  const grades = useQuery({
    queryKey: ['grades'],
    enabled: !!token,
    queryFn: () =>
      api<{ grades: { id: string; label: string; isActive: boolean }[] }>('/api/settings/grades', { token }),
  });
  const activeGrades = useMemo(
    () => (grades.data?.grades ?? []).filter((g) => g.isActive !== false),
    [grades.data?.grades],
  );

  const students = useQuery({
    queryKey: ['students', debouncedQ, gradeFilter, page, limit],
    enabled: !!token,
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (debouncedQ) params.set('q', debouncedQ);
      if (gradeFilter !== 'all') params.set('gradeId', gradeFilter);
      return api<{ students: Student[]; total: number; page: number; limit: number }>(
        `/api/students?${params}`,
        { token },
      );
    },
  });

  const saveMut = useMutation({
    mutationFn: () => {
      const body = {
        registrationId: form.registrationId.trim(),
        name: form.name.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        gradeId: form.gradeId,
      };
      if (editing) {
        return api<{ student: Student }>(`/api/students/${editing.id}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify(body),
        });
      }
      return api<{ student: Student }>('/api/students', {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      toast.success(editing ? 'Student updated' : 'Student created');
      qc.invalidateQueries({ queryKey: ['students'] });
      closeSheet();
    },
    onError: (e: Error) => toast.error(e.message || 'Save failed'),
  });

  const toggleMut = useMutation({
    mutationFn: (s: Student) =>
      api(`/api/students/${s.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ isActive: !s.isActive }),
      }),
    onSuccess: (_, s) => {
      toast.success(s.isActive ? 'Student deactivated' : 'Student activated');
      qc.invalidateQueries({ queryKey: ['students'] });
      setDeactivateTarget(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Update failed'),
  });

  function openCreate() {
    setEditing(null);
    setForm({
      ...emptyForm,
      gradeId: gradeFilter !== 'all' ? gradeFilter : activeGrades[0]?.id ?? '',
    });
    setSheetOpen(true);
  }

  function openEdit(s: Student) {
    setEditing(s);
    setForm({
      registrationId: s.registrationId,
      name: s.name,
      email: s.email ?? '',
      phone: s.phone ?? '',
      gradeId: s.gradeId || s.grade.id,
    });
    setSheetOpen(true);
  }

  function closeSheet() {
    setSheetOpen(false);
    setEditing(null);
    setForm(emptyForm);
  }

  async function importFile(file: File) {
    setImporting(true);
    try {
      assertFileSize(file, UPLOAD_LIMITS.importBytes, 'Import file');
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/api/students/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      const errCount = Array.isArray(data.errors) ? data.errors.length : 0;
      toast.success(
        `Imported: ${data.created} created, ${data.updated} updated${errCount ? ` (${errCount} row errors)` : ''}`,
      );
      qc.invalidateQueries({ queryKey: ['students'] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const columns = useMemo<Column<Student>[]>(
    () => [
      {
        key: 'student',
        header: 'Student',
        cell: (s) => (
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={s.name} size="sm" />
            <div className="min-w-0">
              <p className="truncate font-medium">{s.name}</p>
              <p className="font-mono text-xs text-muted-foreground">{s.registrationId}</p>
            </div>
          </div>
        ),
      },
      {
        key: 'grade',
        header: 'Grade',
        cell: (s) => <Badge variant="secondary">{s.grade.label}</Badge>,
      },
      {
        key: 'contact',
        header: 'Contact',
        className: 'hidden md:table-cell',
        cell: (s) => {
          if (!s.email && !s.phone) {
            return <span className="text-muted-foreground">—</span>;
          }
          return (
            <div className="flex flex-col gap-1 text-sm">
              {s.email ? (
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Mail className="size-3.5 shrink-0" />
                  <span className="truncate">{s.email}</span>
                </span>
              ) : null}
              {s.phone ? (
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Phone className="size-3.5 shrink-0" />
                  <span className="truncate">{s.phone}</span>
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        cell: (s) => (
          <Badge tone={s.isActive ? 'success' : 'danger'}>{s.isActive ? 'Active' : 'Inactive'}</Badge>
        ),
      },
      {
        key: 'actions',
        header: '',
        className: 'text-right',
        cell: (s) => (
          <div className="flex flex-wrap justify-end gap-2" onClick={(e) => e.stopPropagation()}>
            <Button size="sm" variant="outline" onClick={() => openEdit(s)}>
              <Pencil className="h-4 w-4" />
              <span className="hidden sm:inline">Edit</span>
            </Button>
            <Button
              size="sm"
              variant={s.isActive ? 'destructive' : 'secondary'}
              onClick={() => (s.isActive ? setDeactivateTarget(s) : toggleMut.mutate(s))}
            >
              {s.isActive ? <UserX className="h-4 w-4" /> : <UserCog className="h-4 w-4" />}
              <span className="hidden sm:inline">{s.isActive ? 'Deactivate' : 'Activate'}</span>
            </Button>
          </div>
        ),
      },
    ],
    [toggleMut],
  );

  function onSave(e: FormEvent) {
    e.preventDefault();
    if (!form.gradeId) {
      toast.error('Select a grade');
      return;
    }
    saveMut.mutate();
  }

  const total = students.data?.total ?? 0;

  return (
    <div>
      <PageHeader
        title="Students"
        description={
          students.isSuccess
            ? `${total.toLocaleString()} student${total === 1 ? '' : 's'} · search, edit, or import CSV/Excel (max ${formatMb(UPLOAD_LIMITS.importBytes)}).`
            : `Search, create, and bulk-import student records (CSV/Excel up to ${formatMb(UPLOAD_LIMITS.importBytes)}).`
        }
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <Download className="h-4 w-4" />
                  Samples
                  <ChevronDown className="h-4 w-4 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <a href={`${API_URL}/api/students/samples/csv`}>
                    <FileText className="mr-2 h-4 w-4" />
                    Sample CSV
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${API_URL}/api/students/samples/xlsx`}>
                    <FileSpreadsheet className="mr-2 h-4 w-4" />
                    Sample Excel
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])}
            />
            <Button
              variant="secondary"
              disabled={importing}
              title={`CSV or Excel, max ${formatMb(UPLOAD_LIMITS.importBytes)}`}
              onClick={() => fileRef.current?.click()}
            >
              {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Import
            </Button>

            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add student
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by name, reg ID, email…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={gradeFilter}
          onValueChange={(v) => {
            setGradeFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="All grades" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All grades</SelectItem>
            {activeGrades.map((g) => (
              <SelectItem key={g.id} value={g.id}>
                {g.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {students.isError ? (
        <RetryBlock
          message={students.error instanceof Error ? students.error.message : 'Failed to load students.'}
          onRetry={() => students.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={students.data?.students ?? []}
          loading={students.isPending}
          emptyTitle="No students found"
          emptyDescription={
            q || gradeFilter !== 'all'
              ? 'Try a different search or clear the grade filter.'
              : 'Add a student or import a CSV/Excel file to get started.'
          }
          emptyAction={
            !q && gradeFilter === 'all' ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add student
              </Button>
            ) : undefined
          }
          footer={
            <AdminPagination
              page={page}
              limit={limit}
              total={total}
              onPageChange={setPage}
              onLimitChange={(next) => {
                setLimit(next);
                setPage(1);
              }}
            />
          }
        />
      )}

      <Sheet
        open={sheetOpen}
        onOpenChange={(open) => {
          if (!open) closeSheet();
          else setSheetOpen(true);
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{editing ? 'Edit student' : 'Add student'}</SheetTitle>
            <SheetDescription>
              {editing
                ? 'Update registration details. Registration ID is used for student sign-in.'
                : 'Create a student record. They sign in with their Registration ID.'}
            </SheetDescription>
          </SheetHeader>
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={onSave}>
            <SheetBody className="flex flex-col gap-4">
              {editing ? (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                  <Avatar name={form.name || editing.name} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{form.name || '—'}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {form.registrationId || '—'}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <Label htmlFor="student-reg">Registration ID</Label>
                <Input
                  id="student-reg"
                  required
                  value={form.registrationId}
                  onChange={(e) => setForm({ ...form, registrationId: e.target.value })}
                  placeholder="e.g. REG5001"
                  autoComplete="off"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="student-name">Name</Label>
                <Input
                  id="student-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Full name"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="student-email">Email</Label>
                  <Input
                    id="student-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="Optional"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="student-phone">Phone</Label>
                  <Input
                    id="student-phone"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="Optional"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label>Grade</Label>
                <Select value={form.gradeId || undefined} onValueChange={(v) => setForm({ ...form, gradeId: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select grade" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeGrades.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={closeSheet}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMut.isPending || !form.gradeId}>
                {saveMut.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : editing ? (
                  <Pencil className="h-4 w-4" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                {editing ? 'Save changes' : 'Create'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={!!deactivateTarget}
        onOpenChange={(v) => !v && setDeactivateTarget(null)}
        title="Deactivate student?"
        description={`“${deactivateTarget?.name ?? ''}” (${deactivateTarget?.registrationId ?? ''}) will no longer be able to sign in.`}
        confirmLabel="Deactivate"
        variant="destructive"
        loading={toggleMut.isPending}
        onConfirm={() => {
          if (deactivateTarget) toggleMut.mutate(deactivateTarget);
        }}
      />
    </div>
  );
}
