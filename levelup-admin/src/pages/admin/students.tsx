import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { REG_ID_HINT, REG_ID_MAX, isValidRegistrationId } from '@/lib/registration-id';

type Student = {
  id: string;
  registrationId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  schoolName?: string | null;
  isActive: boolean;
  gradeId: string;
  grade: { id: string; label: string };
};

type StudentForm = {
  registrationId: string;
  name: string;
  email: string;
  phone: string;
  schoolName: string;
  gradeId: string;
  isActive: boolean;
};

const emptyForm: StudentForm = {
  registrationId: '',
  name: '',
  email: '',
  phone: '',
  schoolName: '',
  gradeId: '',
  isActive: true,
};

export function StudentsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 400);
  const searchQ = debouncedQ.trim();
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [schoolFilter, setSchoolFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentForm>(emptyForm);
  const [importing, setImporting] = useState(false);
  const [sampleDownload, setSampleDownload] = useState<'csv' | 'xlsx' | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Student | null>(null);

  useEffect(() => {
    setPage(1);
  }, [searchQ]);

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

  const schoolNames = useQuery({
    queryKey: ['student-school-names'],
    enabled: !!token,
    queryFn: () => api<{ schoolNames: string[] }>('/api/students/school-names', { token }),
  });

  const students = useQuery({
    queryKey: ['students', searchQ, gradeFilter, schoolFilter, page, limit],
    enabled: !!token,
    placeholderData: keepPreviousData,
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (searchQ) params.set('q', searchQ);
      if (gradeFilter !== 'all') params.set('gradeId', gradeFilter);
      if (schoolFilter !== 'all') params.set('schoolName', schoolFilter);
      return api<{ students: Student[]; total: number; page: number; limit: number }>(
        `/api/students?${params}`,
        { token },
      );
    },
  });

  const createMut = useMutation({
    mutationFn: () =>
      api<{ student: Student }>('/api/students', {
        method: 'POST',
        token,
        body: JSON.stringify({
          registrationId: form.registrationId.trim(),
          name: form.name.trim(),
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          schoolName: form.schoolName.trim() || null,
          gradeId: form.gradeId,
          isActive: true,
        }),
      }),
    onSuccess: () => {
      toast.success('Student created');
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['student-school-names'] });
      closeCreate();
    },
    onError: (e: Error) => toast.error(e.message || 'Create failed'),
  });

  const editMut = useMutation({
    mutationFn: () =>
      api<{ student: Student }>(`/api/students/${editTarget!.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          registrationId: form.registrationId.trim(),
          name: form.name.trim(),
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          schoolName: form.schoolName.trim() || null,
          gradeId: form.gradeId,
          isActive: form.isActive,
        }),
      }),
    onSuccess: () => {
      toast.success('Student updated');
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['student-school-names'] });
      setEditTarget(null);
      setForm(emptyForm);
    },
    onError: (e: Error) => toast.error(e.message || 'Update failed'),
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
    setForm({
      ...emptyForm,
      gradeId: gradeFilter !== 'all' ? gradeFilter : activeGrades[0]?.id ?? '',
      schoolName: schoolFilter !== 'all' ? schoolFilter : '',
    });
    setCreateOpen(true);
  }

  function openEdit(s: Student) {
    setEditTarget(s);
    setForm({
      registrationId: s.registrationId,
      name: s.name,
      email: s.email ?? '',
      phone: s.phone ?? '',
      schoolName: s.schoolName ?? '',
      gradeId: s.gradeId || s.grade.id,
      isActive: s.isActive,
    });
  }

  function closeCreate() {
    setCreateOpen(false);
    setForm(emptyForm);
  }

  function assertRegId(): boolean {
    if (!isValidRegistrationId(form.registrationId)) {
      toast.error(REG_ID_HINT);
      return false;
    }
    return true;
  }

  async function importFile(file: File) {
    setImporting(true);
    try {
      assertFileSize(file, UPLOAD_LIMITS.importBytes, 'Import file');
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/api/students/import`, {
        method: 'POST',
        credentials: 'include',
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
      qc.invalidateQueries({ queryKey: ['student-school-names'] });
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
        key: 'school',
        header: 'School',
        className: 'hidden lg:table-cell',
        cell: (s) =>
          s.schoolName ? (
            <span className="truncate text-sm">{s.schoolName}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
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

  function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!form.gradeId) {
      toast.error('Select a grade');
      return;
    }
    if (!assertRegId()) return;
    createMut.mutate();
  }

  function onEdit(e: FormEvent) {
    e.preventDefault();
    if (!form.gradeId) {
      toast.error('Select a grade');
      return;
    }
    if (!assertRegId()) return;
    editMut.mutate();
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
                <DropdownMenuItem
                  onSelect={() => setSampleDownload('csv')}
                >
                  <FileText className="mr-2 h-4 w-4" />
                  Sample CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setSampleDownload('xlsx')}
                >
                  <FileSpreadsheet className="mr-2 h-4 w-4" />
                  Sample Excel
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
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by name, reg ID, email…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select
          value={gradeFilter}
          onValueChange={(v) => {
            setGradeFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full shrink-0 sm:w-44">
            <SelectValue placeholder="All grades" />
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
        <Select
          value={schoolFilter}
          onValueChange={(v) => {
            setSchoolFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full shrink-0 sm:w-52">
            <SelectValue placeholder="All schools" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">All schools</SelectItem>
              {(schoolNames.data?.schoolNames ?? []).map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectGroup>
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
            q || gradeFilter !== 'all' || schoolFilter !== 'all'
              ? 'Try a different search or clear the filters.'
              : 'Add a student or import a CSV/Excel file to get started.'
          }
          emptyAction={
            !q && gradeFilter === 'all' && schoolFilter === 'all' ? (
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

      <Dialog
        open={!!editTarget}
        onOpenChange={(open) => {
          if (!open) {
            setEditTarget(null);
            setForm(emptyForm);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit student</DialogTitle>
            <DialogDescription>
              Update details including Registration ID (used for student sign-in).
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={onEdit}>
            <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
              <Avatar name={form.name || editTarget?.name} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{form.name || '—'}</p>
                <p className="truncate font-mono text-xs text-muted-foreground">
                  {form.registrationId || '—'}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-reg">Registration ID</Label>
              <Input
                id="edit-reg"
                required
                maxLength={REG_ID_MAX}
                pattern="[A-Za-z0-9_-]{1,25}"
                title={REG_ID_HINT}
                value={form.registrationId}
                onChange={(e) => setForm({ ...form, registrationId: e.target.value })}
                autoComplete="off"
              />
              <p className="text-xs text-muted-foreground">{REG_ID_HINT}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-name">Name</Label>
              <Input
                id="edit-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-phone">Phone</Label>
                <Input
                  id="edit-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-school">School</Label>
              <Input
                id="edit-school"
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                placeholder="Optional"
                maxLength={200}
              />
            </div>
            <div className="space-y-2">
              <Label>Grade</Label>
              <Select value={form.gradeId || undefined} onValueChange={(v) => setForm({ ...form, gradeId: v })}>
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
            <div className="space-y-2">
              <Label htmlFor="edit-status">Status</Label>
              <Select
                value={form.isActive ? 'active' : 'inactive'}
                onValueChange={(v) => setForm({ ...form, isActive: v === 'active' })}
              >
                <SelectTrigger id="edit-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={editMut.isPending || !form.gradeId}>
                {editMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}
                Save changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Sheet
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) closeCreate();
          else setCreateOpen(true);
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Add student</SheetTitle>
            <SheetDescription>Create a student record. They sign in with their Registration ID.</SheetDescription>
          </SheetHeader>
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={onCreate}>
            <SheetBody className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="student-reg">Registration ID</Label>
                <Input
                  id="student-reg"
                  required
                  maxLength={REG_ID_MAX}
                  pattern="[A-Za-z0-9_-]{1,25}"
                  title={REG_ID_HINT}
                  value={form.registrationId}
                  onChange={(e) => setForm({ ...form, registrationId: e.target.value })}
                  placeholder="e.g. REG5001"
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">{REG_ID_HINT}</p>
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
                <Label htmlFor="student-school">School</Label>
                <Input
                  id="student-school"
                  value={form.schoolName}
                  onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                  placeholder="Optional"
                  maxLength={200}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label>Grade</Label>
                <Select value={form.gradeId || undefined} onValueChange={(v) => setForm({ ...form, gradeId: v })}>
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
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={closeCreate}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMut.isPending || !form.gradeId}>
                {createMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Create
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

      <ConfirmDialog
        open={sampleDownload != null}
        onOpenChange={(v) => !v && setSampleDownload(null)}
        title={sampleDownload === 'csv' ? 'Download sample CSV?' : 'Download sample Excel?'}
        description={
          sampleDownload === 'csv'
            ? 'Download the student import template as a CSV file.'
            : 'Download the student import template as an Excel file.'
        }
        confirmLabel="Download"
        onConfirm={() => {
          if (!sampleDownload) return;
          const a = document.createElement('a');
          a.href = `${API_URL}/api/students/samples/${sampleDownload}`;
          a.click();
          setSampleDownload(null);
        }}
      />
    </div>
  );
}
