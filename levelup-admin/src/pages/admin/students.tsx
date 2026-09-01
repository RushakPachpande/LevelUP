import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  FilterX,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCog,
  UserX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { PageHeader } from '@/components/admin/page-header';
import { AdminPagination } from '@/components/admin/pagination';
import { DataTable, RetryBlock, type Column } from '@/components/admin/data-table';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { PasswordConfirmDialog } from '@/components/password-confirm-dialog';
import { ManualAdminPasswordInput } from '@/components/manual-admin-password-input';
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
  const debouncedQ = useDebounce(q, 1000);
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
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deletePassword, setDeletePassword] = useState('');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [selectionMode, setSelectionMode] = useState<'none' | 'page' | 'all'>('none');
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkRemoveOpen, setBulkRemoveOpen] = useState(false);
  const [bulkPassword, setBulkPassword] = useState('');
  const [bulkGradeId, setBulkGradeId] = useState('none');
  const [bulkSchoolMode, setBulkSchoolMode] = useState<'none' | 'set'>('none');
  const [bulkSchoolName, setBulkSchoolName] = useState('');
  const [bulkStatus, setBulkStatus] = useState<'none' | 'active' | 'inactive'>('none');
  const [bulkRemoveMode, setBulkRemoveMode] = useState<'deactivate' | 'delete'>('deactivate');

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
    mutationFn: ({ student, password }: { student: Student; password?: string }) =>
      api(`/api/students/${student.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          isActive: !student.isActive,
          ...(student.isActive && password ? { password } : {}),
        }),
      }),
    onSuccess: (_, { student }) => {
      toast.success(student.isActive ? 'Student deactivated' : 'Student activated');
      qc.invalidateQueries({ queryKey: ['students'] });
      setDeactivateTarget(null);
      setDeactivatePassword('');
    },
    onError: (e: Error) => toast.error(e.message || 'Update failed'),
  });

  const deleteMut = useMutation({
    mutationFn: () =>
      api(`/api/students/${deleteTarget!.id}`, {
        method: 'DELETE',
        token,
        body: JSON.stringify({ password: deletePassword, confirm: true }),
      }),
    onSuccess: () => {
      toast.success('Student permanently deleted');
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['student-school-names'] });
      setDeleteTarget(null);
      setDeletePassword('');
      clearSelection();
    },
    onError: (e: Error) => toast.error(e.message || 'Delete failed'),
  });

  const pageStudents = students.data?.students ?? [];
  const selectedCount = selectedIds.size;
  const pageIds = useMemo(() => pageStudents.map((s) => s.id), [pageStudents]);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const somePageSelected = pageIds.some((id) => selectedIds.has(id));
  const isManualPartial = selectionMode === 'none' && selectedCount > 0 && !allPageSelected;
  const headerChecked = selectionMode === 'all' || (selectionMode === 'page' && allPageSelected);
  const headerIndeterminate =
    isManualPartial ||
    (selectionMode === 'page' && somePageSelected && !allPageSelected) ||
    (selectionMode === 'none' && somePageSelected && !allPageSelected);

  function clearSelection() {
    setSelectedIds(new Set());
    setSelectionMode('none');
  }

  function toggleRow(id: string) {
    setSelectionMode('none');
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function selectAllMatching() {
    const params = new URLSearchParams();
    if (searchQ) params.set('q', searchQ);
    if (gradeFilter !== 'all') params.set('gradeId', gradeFilter);
    if (schoolFilter !== 'all') params.set('schoolName', schoolFilter);
    const res = await api<{ ids: string[]; total: number; capped: boolean; cap: number }>(
      `/api/students/ids?${params}`,
      { token },
    );
    if (res.capped) {
      toast.error(`Only the first ${res.cap} students can be selected at once. Narrow your filters.`);
    }
    setSelectedIds(new Set(res.ids));
    setSelectionMode('all');
  }

  function toggleHeaderCheckbox() {
    if (selectionMode === 'all') {
      clearSelection();
      return;
    }
    if (selectionMode === 'page' && allPageSelected) {
      void selectAllMatching().catch((e: Error) => toast.error(e.message || 'Could not select all'));
      return;
    }
    setSelectedIds(new Set(pageIds));
    setSelectionMode('page');
  }

  function resetBulkEditForm() {
    setBulkPassword('');
    setBulkGradeId('none');
    setBulkSchoolMode('none');
    setBulkSchoolName('');
    setBulkStatus('none');
  }

  function resetBulkRemoveForm() {
    setBulkPassword('');
    setBulkRemoveMode('deactivate');
  }

  function openBulkEdit() {
    if (selectionMode === 'all' && (students.data?.total ?? 0) > 500) {
      toast.error('Too many students match (max 500). Narrow your filters.');
      return;
    }
    if (selectedCount > 500) {
      toast.error('You can only update 500 students at a time.');
      return;
    }
    resetBulkEditForm();
    setBulkEditOpen(true);
  }

  function openBulkRemove() {
    if (selectionMode === 'all' && (students.data?.total ?? 0) > 500) {
      toast.error('Too many students match (max 500). Narrow your filters.');
      return;
    }
    if (selectedCount > 500) {
      toast.error('You can only remove 500 students at a time.');
      return;
    }
    resetBulkRemoveForm();
    setBulkRemoveOpen(true);
  }

  const bulkHasChanges =
    bulkGradeId !== 'none' || bulkSchoolMode === 'set' || bulkStatus !== 'none';

  const bulkUpdateMut = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        ids: [...selectedIds],
        password: bulkPassword,
        confirm: true,
      };
      if (bulkGradeId !== 'none') body.gradeId = bulkGradeId;
      if (bulkSchoolMode === 'set') body.schoolName = bulkSchoolName.trim() || null;
      if (bulkStatus === 'active') body.isActive = true;
      if (bulkStatus === 'inactive') body.isActive = false;
      return api<{ updated: number }>('/api/students/bulk-update', {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
    },
    onSuccess: (data) => {
      toast.success(`Updated ${data.updated} student${data.updated === 1 ? '' : 's'}`);
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['student-school-names'] });
      setBulkEditOpen(false);
      resetBulkEditForm();
      clearSelection();
    },
    onError: (e: Error) => {
      toast.error(e instanceof ApiError && e.status === 403 ? 'Invalid password' : e.message || 'Bulk update failed');
    },
  });

  const bulkRemoveMut = useMutation({
    mutationFn: () =>
      api<{ mode: 'deactivate' | 'delete'; affected: number }>('/api/students/bulk-remove', {
        method: 'POST',
        token,
        body: JSON.stringify({
          ids: [...selectedIds],
          password: bulkPassword,
          confirm: true,
          mode: bulkRemoveMode,
        }),
      }),
    onSuccess: (data) => {
      toast.success(
        data.mode === 'delete'
          ? `Deleted ${data.affected} student${data.affected === 1 ? '' : 's'}`
          : `Deactivated ${data.affected} student${data.affected === 1 ? '' : 's'}`,
      );
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['student-school-names'] });
      setBulkRemoveOpen(false);
      resetBulkRemoveForm();
      clearSelection();
    },
    onError: (e: Error) => {
      toast.error(e instanceof ApiError && e.status === 403 ? 'Invalid password' : e.message || 'Bulk remove failed');
    },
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
        key: 'select',
        header: (
          <input
            type="checkbox"
            className="size-4 rounded border-border"
            checked={headerChecked}
            ref={(el) => {
              if (el) el.indeterminate = headerIndeterminate;
            }}
            onChange={toggleHeaderCheckbox}
            aria-label="Select students"
          />
        ),
        className: 'w-10',
        cell: (s) => (
          <input
            type="checkbox"
            className="size-4 rounded border-border"
            checked={selectedIds.has(s.id)}
            onChange={() => toggleRow(s.id)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Select ${s.name}`}
          />
        ),
      },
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
              onClick={() =>
                s.isActive
                  ? (setDeactivatePassword(''), setDeactivateTarget(s))
                  : toggleMut.mutate({ student: s })
              }
            >
              {s.isActive ? <UserX className="h-4 w-4" /> : <UserCog className="h-4 w-4" />}
              <span className="hidden sm:inline">{s.isActive ? 'Deactivate' : 'Activate'}</span>
            </Button>
            {s.isActive ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setDeletePassword('');
                  setDeleteTarget(s);
                }}
              >
                <Trash2 className="h-4 w-4" />
                <span className="hidden sm:inline">Delete</span>
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [selectedIds, headerChecked, headerIndeterminate, toggleMut],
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
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          disabled={!q && gradeFilter === 'all' && schoolFilter === 'all'}
          title="Clear filters"
          aria-label="Clear filters"
          onClick={() => {
            setQ('');
            setGradeFilter('all');
            setSchoolFilter('all');
            setPage(1);
          }}
        >
          <FilterX className="h-4 w-4" />
        </Button>
      </div>

      {selectedCount > 0 ? (
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium">
            {selectedCount.toLocaleString()} selected
            {selectionMode === 'all' ? (
              <span className="font-normal text-muted-foreground"> · all matching filters</span>
            ) : selectionMode === 'page' && allPageSelected ? (
              <span className="font-normal text-muted-foreground"> · this page</span>
            ) : isManualPartial || headerIndeterminate ? (
              <span className="font-normal text-muted-foreground"> · partial</span>
            ) : null}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={clearSelection}>
              <X className="h-4 w-4" />
              Clear
            </Button>
            <Button size="sm" variant="secondary" onClick={openBulkEdit}>
              <Pencil className="h-4 w-4" />
              Edit selected
            </Button>
            <Button size="sm" variant="destructive" onClick={openBulkRemove}>
              <Trash2 className="h-4 w-4" />
              Remove selected
            </Button>
          </div>
        </div>
      ) : null}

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

      <PasswordConfirmDialog
        open={!!deactivateTarget}
        onOpenChange={(open) => {
          if (toggleMut.isPending) return;
          if (!open) {
            setDeactivateTarget(null);
            setDeactivatePassword('');
          }
        }}
        title="Deactivate student?"
        description={`“${deactivateTarget?.name ?? ''}” (${deactivateTarget?.registrationId ?? ''}) will no longer be able to sign in.`}
        password={deactivatePassword}
        onPasswordChange={setDeactivatePassword}
        confirmLabel="Deactivate"
        loading={toggleMut.isPending}
        onConfirm={() => {
          if (deactivateTarget) toggleMut.mutate({ student: deactivateTarget, password: deactivatePassword });
        }}
      />

      <PasswordConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (deleteMut.isPending) return;
          if (!open) {
            setDeleteTarget(null);
            setDeletePassword('');
          }
        }}
        title="Permanently delete student?"
        description={`“${deleteTarget?.name ?? ''}” and all attempt records will be removed. This cannot be undone.`}
        password={deletePassword}
        onPasswordChange={setDeletePassword}
        confirmLabel="Delete permanently"
        loading={deleteMut.isPending}
        onConfirm={() => deleteMut.mutate()}
      />

      <AlertDialog
        open={bulkEditOpen}
        onOpenChange={(open) => {
          if (bulkUpdateMut.isPending) return;
          setBulkEditOpen(open);
          if (!open) resetBulkEditForm();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Edit {selectedCount} student{selectedCount === 1 ? '' : 's'}?</AlertDialogTitle>
            <AlertDialogDescription>
              Only fields you change will be applied. Enter your admin password to confirm — nothing runs until the
              password is verified.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-4 py-1">
            <div className="flex flex-col gap-2">
              <Label>Grade</Label>
              <Select value={bulkGradeId} onValueChange={setBulkGradeId}>
                <SelectTrigger>
                  <SelectValue placeholder="No change" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="none">No change</SelectItem>
                    {activeGrades.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label>School name</Label>
              <Select
                value={bulkSchoolMode}
                onValueChange={(v) => setBulkSchoolMode(v as 'none' | 'set')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="none">No change</SelectItem>
                    <SelectItem value="set">Set school name</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              {bulkSchoolMode === 'set' ? (
                <Input
                  value={bulkSchoolName}
                  onChange={(e) => setBulkSchoolName(e.target.value)}
                  placeholder="Leave empty to clear"
                  maxLength={200}
                  disabled={bulkUpdateMut.isPending}
                />
              ) : null}
            </div>
            <div className="flex flex-col gap-2">
              <Label>Status</Label>
              <Select
                value={bulkStatus}
                onValueChange={(v) => setBulkStatus(v as 'none' | 'active' | 'inactive')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="none">No change</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="bulk-edit-password">Admin password</Label>
              <ManualAdminPasswordInput
                id="bulk-edit-password"
                value={bulkPassword}
                disabled={bulkUpdateMut.isPending}
                onChange={setBulkPassword}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    bulkPassword.trim() &&
                    bulkHasChanges &&
                    !bulkUpdateMut.isPending
                  ) {
                    e.preventDefault();
                    bulkUpdateMut.mutate();
                  }
                }}
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkUpdateMut.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!bulkPassword.trim() || !bulkHasChanges || bulkUpdateMut.isPending}
              onClick={(e) => {
                e.preventDefault();
                bulkUpdateMut.mutate();
              }}
            >
              {bulkUpdateMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Apply changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={bulkRemoveOpen}
        onOpenChange={(open) => {
          if (bulkRemoveMut.isPending) return;
          setBulkRemoveOpen(open);
          if (!open) resetBulkRemoveForm();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {selectedCount} student{selectedCount === 1 ? '' : 's'}?</AlertDialogTitle>
            <AlertDialogDescription>
              Choose whether to deactivate or permanently delete the selected students. Enter your admin password to
              continue — nothing happens until the password is verified.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-4 py-1">
            <div className="flex flex-col gap-2">
              <Label>Action</Label>
              <Select
                value={bulkRemoveMode}
                onValueChange={(v) => setBulkRemoveMode(v as 'deactivate' | 'delete')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="deactivate">Deactivate — cannot sign in</SelectItem>
                    <SelectItem value="delete">Permanently delete — removes attempts too</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              {bulkRemoveMode === 'delete' ? (
                <p className="text-xs text-destructive">
                  This cannot be undone. Assessment attempts and responses for these students will also be deleted.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Students stay in the list but cannot sign in until activated again.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="bulk-remove-password">Admin password</Label>
              <ManualAdminPasswordInput
                id="bulk-remove-password"
                value={bulkPassword}
                disabled={bulkRemoveMut.isPending}
                onChange={setBulkPassword}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && bulkPassword.trim() && !bulkRemoveMut.isPending) {
                    e.preventDefault();
                    bulkRemoveMut.mutate();
                  }
                }}
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkRemoveMut.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={!bulkPassword.trim() || bulkRemoveMut.isPending}
              onClick={(e) => {
                e.preventDefault();
                bulkRemoveMut.mutate();
              }}
            >
              {bulkRemoveMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {bulkRemoveMode === 'delete' ? 'Delete permanently' : 'Deactivate'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
