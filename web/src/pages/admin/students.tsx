import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Loader2, Plus, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { PageHeader } from '@/components/admin/page-header';
import { DataTable, RetryBlock, type Column } from '@/components/admin/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

type Student = {
  id: string;
  registrationId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  isActive: boolean;
  grade: { id: string; label: string };
};

export function StudentsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 400);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ registrationId: '', name: '', email: '', phone: '', gradeId: '' });
  const [importing, setImporting] = useState(false);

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
    queryKey: ['students', debouncedQ],
    enabled: !!token,
    queryFn: () =>
      api<{ students: Student[] }>(`/api/students?q=${encodeURIComponent(debouncedQ)}`, { token }),
  });

  const createMut = useMutation({
    mutationFn: () =>
      api('/api/students', {
        method: 'POST',
        token,
        body: JSON.stringify({
          ...form,
          email: form.email || null,
          phone: form.phone || null,
        }),
      }),
    onSuccess: () => {
      toast.success('Student created');
      qc.invalidateQueries({ queryKey: ['students'] });
      setOpen(false);
      setForm({ registrationId: '', name: '', email: '', phone: '', gradeId: form.gradeId });
    },
    onError: (e: Error) => toast.error(e.message || 'Create failed'),
  });

  async function importFile(file: File) {
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/api/students/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      toast.success(`Imported: ${data.created} created, ${data.updated} updated`);
      qc.invalidateQueries({ queryKey: ['students'] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  }

  const columns = useMemo<Column<Student>[]>(
    () => [
      { key: 'reg', header: 'Reg ID', cell: (s) => s.registrationId },
      { key: 'name', header: 'Name', cell: (s) => s.name },
      { key: 'grade', header: 'Grade', cell: (s) => s.grade.label },
      {
        key: 'contact',
        header: 'Contact',
        cell: (s) => <span className="text-muted-foreground">{s.email || s.phone || '—'}</span>,
      },
      {
        key: 'status',
        header: 'Status',
        cell: (s) => <Badge tone={s.isActive ? 'success' : 'danger'}>{s.isActive ? 'Active' : 'Inactive'}</Badge>,
      },
    ],
    [],
  );

  function onCreate(e: FormEvent) {
    e.preventDefault();
    createMut.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Students"
        description="Search, create, and bulk-import student records."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`${API_URL}/api/students/samples/csv`}>
                <Download className="h-4 w-4" />
                Sample CSV
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`${API_URL}/api/students/samples/xlsx`}>
                <Download className="h-4 w-4" />
                Sample Excel
              </a>
            </Button>
            <label>
              <Button variant="secondary" asChild disabled={importing}>
                <span>
                  {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  Import
                </span>
              </Button>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])}
              />
            </label>
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Add student
            </Button>
          </>
        }
      />

      <div className="mb-4 max-w-md">
        <Input placeholder="Search by name, reg ID, email…" value={q} onChange={(e) => setQ(e.target.value)} />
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
          emptyDescription="Add a student or import a CSV/Excel file."
          emptyAction={
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Add student
            </Button>
          }
        />
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Add student</SheetTitle>
          </SheetHeader>
          <form onSubmit={onCreate}>
            <SheetBody className="space-y-4">
              <div className="space-y-2">
                <Label>Registration ID</Label>
                <Input
                  required
                  value={form.registrationId}
                  onChange={(e) => setForm({ ...form, registrationId: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Name</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Grade</Label>
                <select
                  required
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
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Create
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
