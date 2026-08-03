import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

type Grade = { id: string; label: string; level: number; isActive: boolean };
type Subject = { id: string; code: string; name: string; sortOrder: number; isActive: boolean };

export function SettingsPage() {
  const { token, user } = useAuth();
  const qc = useQueryClient();
  const [totpSetup, setTotpSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [gradeOpen, setGradeOpen] = useState(false);
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [editingGrade, setEditingGrade] = useState<Grade | null>(null);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [gradeForm, setGradeForm] = useState({ label: '', level: 5 });
  const [subjectForm, setSubjectForm] = useState({ code: '', name: '', sortOrder: 1 });

  const grades = useQuery({
    queryKey: ['grades'],
    enabled: !!token,
    queryFn: () => api<{ grades: Grade[] }>('/api/settings/grades', { token }),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    enabled: !!token,
    queryFn: () => api<{ subjects: Subject[] }>('/api/settings/subjects', { token }),
  });

  const setupTotp = useMutation({
    mutationFn: () => api<{ qr: string; secret: string }>('/api/auth/admin/totp/setup', { method: 'POST', token }),
    onSuccess: (data) => {
      setTotpSetup(data);
      toast.success('Scan the QR code, then enter a code to enable 2FA');
    },
    onError: (e: Error) => toast.error(e.message || 'Setup failed'),
  });

  const enableTotp = useMutation({
    mutationFn: () =>
      api('/api/auth/admin/totp/enable', { method: 'POST', token, body: JSON.stringify({ code }) }),
    onSuccess: () => {
      setTotpSetup(null);
      setCode('');
      toast.success('Authenticator enabled');
    },
    onError: (e: Error) => toast.error(e.message || 'Invalid code'),
  });

  const saveGrade = useMutation({
    mutationFn: async () => {
      if (editingGrade) {
        return api(`/api/settings/grades/${editingGrade.id}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify({ label: gradeForm.label }),
        });
      }
      return api('/api/settings/grades', {
        method: 'POST',
        token,
        body: JSON.stringify({ label: gradeForm.label, level: Number(gradeForm.level) }),
      });
    },
    onSuccess: () => {
      toast.success(editingGrade ? 'Grade updated' : 'Grade created');
      qc.invalidateQueries({ queryKey: ['grades'] });
      setGradeOpen(false);
      setEditingGrade(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Save failed'),
  });

  const toggleGrade = useMutation({
    mutationFn: (g: Grade) =>
      api(`/api/settings/grades/${g.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ isActive: !g.isActive }),
      }),
    onSuccess: () => {
      toast.success('Grade updated');
      qc.invalidateQueries({ queryKey: ['grades'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Update failed'),
  });

  const saveSubject = useMutation({
    mutationFn: async () => {
      if (editingSubject) {
        return api(`/api/settings/subjects/${editingSubject.id}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify({ name: subjectForm.name, sortOrder: Number(subjectForm.sortOrder) }),
        });
      }
      return api('/api/settings/subjects', {
        method: 'POST',
        token,
        body: JSON.stringify({
          code: subjectForm.code.trim().toLowerCase(),
          name: subjectForm.name,
          sortOrder: Number(subjectForm.sortOrder),
        }),
      });
    },
    onSuccess: () => {
      toast.success(editingSubject ? 'Subject updated' : 'Subject created');
      qc.invalidateQueries({ queryKey: ['subjects'] });
      setSubjectOpen(false);
      setEditingSubject(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Save failed'),
  });

  const toggleSubject = useMutation({
    mutationFn: (s: Subject) =>
      api(`/api/settings/subjects/${s.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ isActive: !s.isActive }),
      }),
    onSuccess: () => {
      toast.success('Subject updated');
      qc.invalidateQueries({ queryKey: ['subjects'] });
    },
    onError: (e: Error) => toast.error(e.message || 'Update failed'),
  });

  function openCreateGrade() {
    setEditingGrade(null);
    setGradeForm({ label: '', level: 5 });
    setGradeOpen(true);
  }

  function openEditGrade(g: Grade) {
    setEditingGrade(g);
    setGradeForm({ label: g.label, level: g.level });
    setGradeOpen(true);
  }

  function openCreateSubject() {
    setEditingSubject(null);
    const nextOrder = (subjects.data?.subjects?.length ?? 0) + 1;
    setSubjectForm({ code: '', name: '', sortOrder: nextOrder });
    setSubjectOpen(true);
  }

  function openEditSubject(s: Subject) {
    setEditingSubject(s);
    setSubjectForm({ code: s.code, name: s.name, sortOrder: s.sortOrder });
    setSubjectOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="School configuration, subjects, grades, and account security." />

      <Card>
        <CardHeader>
          <CardTitle>Authenticator (2FA)</CardTitle>
          <CardDescription>
            Current: {user?.totpEnabled ? 'Enabled' : 'Disabled'} · {user?.email}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button size="sm" onClick={() => setupTotp.mutate()} disabled={setupTotp.isPending}>
            {setupTotp.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Setup authenticator
          </Button>
          {totpSetup ? (
            <div className="space-y-3 rounded-lg border border-border p-4">
              <img src={totpSetup.qr} alt="TOTP QR" className="h-40 w-40 rounded-lg border border-border bg-white" />
              <p className="text-xs text-muted-foreground">Secret: {totpSetup.secret}</p>
              <Input placeholder="Enter code to enable" value={code} onChange={(e) => setCode(e.target.value)} />
              <Button size="sm" onClick={() => enableTotp.mutate()} disabled={enableTotp.isPending || code.length < 6}>
                {enableTotp.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Enable 2FA
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Grades</CardTitle>
              <CardDescription className="mt-1">Add and activate grade levels for your school.</CardDescription>
            </div>
            <Button size="sm" onClick={openCreateGrade}>
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </CardHeader>
          <CardContent>
            {grades.isPending ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : (
              <ul className="space-y-2 text-sm">
                {(grades.data?.grades ?? []).map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                    <span>
                      {g.label} <span className="text-muted-foreground">(level {g.level})</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge tone={g.isActive ? 'success' : 'danger'}>{g.isActive ? 'Active' : 'Off'}</Badge>
                      <Button size="sm" variant="outline" onClick={() => openEditGrade(g)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toggleGrade.mutate(g)}>
                        {g.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  </li>
                ))}
                {!grades.data?.grades?.length ? (
                  <li className="text-muted-foreground">No grades yet. Add your first grade.</li>
                ) : null}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Subjects</CardTitle>
              <CardDescription className="mt-1">Subjects used across questions and assessments.</CardDescription>
            </div>
            <Button size="sm" onClick={openCreateSubject}>
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </CardHeader>
          <CardContent>
            {subjects.isPending ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : (
              <ul className="space-y-2 text-sm">
                {(subjects.data?.subjects ?? []).map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                    <span>
                      {s.sortOrder}. {s.name}{' '}
                      <span className="text-muted-foreground">({s.code})</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge tone={s.isActive ? 'success' : 'danger'}>{s.isActive ? 'Active' : 'Off'}</Badge>
                      <Button size="sm" variant="outline" onClick={() => openEditSubject(s)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toggleSubject.mutate(s)}>
                        {s.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  </li>
                ))}
                {!subjects.data?.subjects?.length ? (
                  <li className="text-muted-foreground">No subjects yet. Add your first subject.</li>
                ) : null}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Storage</CardTitle>
          <CardDescription>
            Local disk uploads are active. Set STORAGE_PROVIDER=s3 later for cloud buckets (API stub ready).
          </CardDescription>
        </CardHeader>
      </Card>

      <Sheet open={gradeOpen} onOpenChange={setGradeOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{editingGrade ? 'Edit grade' : 'Add grade'}</SheetTitle>
          </SheetHeader>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              saveGrade.mutate();
            }}
          >
            <SheetBody className="space-y-4">
              <div className="space-y-2">
                <Label>Label</Label>
                <Input
                  required
                  value={gradeForm.label}
                  onChange={(e) => setGradeForm({ ...gradeForm, label: e.target.value })}
                  placeholder="Grade 5"
                />
              </div>
              {!editingGrade ? (
                <div className="space-y-2">
                  <Label>Level (unique number)</Label>
                  <Input
                    required
                    type="number"
                    value={gradeForm.level}
                    onChange={(e) => setGradeForm({ ...gradeForm, level: Number(e.target.value) })}
                  />
                </div>
              ) : null}
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setGradeOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveGrade.isPending}>
                {saveGrade.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <Sheet open={subjectOpen} onOpenChange={setSubjectOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{editingSubject ? 'Edit subject' : 'Add subject'}</SheetTitle>
          </SheetHeader>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              saveSubject.mutate();
            }}
          >
            <SheetBody className="space-y-4">
              {!editingSubject ? (
                <div className="space-y-2">
                  <Label>Code</Label>
                  <Input
                    required
                    value={subjectForm.code}
                    onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                    placeholder="english"
                  />
                </div>
              ) : null}
              <div className="space-y-2">
                <Label>Name</Label>
                <Input
                  required
                  value={subjectForm.name}
                  onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                  placeholder="English"
                />
              </div>
              <div className="space-y-2">
                <Label>Sort order</Label>
                <Input
                  required
                  type="number"
                  value={subjectForm.sortOrder}
                  onChange={(e) => setSubjectForm({ ...subjectForm, sortOrder: Number(e.target.value) })}
                />
              </div>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setSubjectOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveSubject.isPending}>
                {saveSubject.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
