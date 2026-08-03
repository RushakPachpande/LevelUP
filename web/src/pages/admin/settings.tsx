import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Pencil, Plus, Power, PowerOff, RefreshCw, Shield, ShieldOff } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ConfirmDialog } from '@/components/confirm-dialog';

type Grade = { id: string; label: string; level: number; isActive: boolean };
type Subject = { id: string; code: string; name: string; sortOrder: number; isActive: boolean };

export function SettingsPage() {
  const { token, user, updateUser } = useAuth();
  const qc = useQueryClient();
  const [totpSetup, setTotpSetup] = useState<{ qr: string; secret: string; replacing?: boolean } | null>(null);
  const [code, setCode] = useState('');
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replaceForm, setReplaceForm] = useState({ password: '', code: '' });
  const [disableOpen, setDisableOpen] = useState(false);
  const [disableForm, setDisableForm] = useState({ password: '', code: '' });
  const [gradeOpen, setGradeOpen] = useState(false);
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [editingGrade, setEditingGrade] = useState<Grade | null>(null);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [gradeForm, setGradeForm] = useState({ label: '', level: 5 });
  const [subjectForm, setSubjectForm] = useState({ code: '', name: '', sortOrder: 1 });
  const [deactivateGrade, setDeactivateGrade] = useState<Grade | null>(null);
  const [deactivateSubject, setDeactivateSubject] = useState<Subject | null>(null);

  // Keep local session in sync with server MFA status (fixes stale “Setup” after enable).
  useEffect(() => {
    if (!token) return;
    void api<{ user: { totpEnabled?: boolean } }>('/api/auth/me', { token })
      .then((data) => {
        if (typeof data.user.totpEnabled === 'boolean') {
          updateUser({ totpEnabled: data.user.totpEnabled });
        }
      })
      .catch(() => {
        // ignore — layout auth guard handles session loss
      });
  }, [token, updateUser]);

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
    mutationFn: (body?: { password?: string; code?: string }) =>
      api<{ qr: string; secret: string; replacing?: boolean }>('/api/auth/admin/totp/setup', {
        method: 'POST',
        token,
        body: JSON.stringify(body ?? {}),
      }),
    onSuccess: (data) => {
      setTotpSetup(data);
      setReplaceOpen(false);
      setReplaceForm({ password: '', code: '' });
      toast.success(
        data.replacing
          ? 'Scan the new QR code. Your current authenticator stays active until you confirm.'
          : 'Scan the QR code, then enter a code to enable 2FA',
      );
    },
    onError: (e: Error) => {
      if (e instanceof ApiError && e.code === 'TOTP_REPLACE_REQUIRED') {
        setReplaceOpen(true);
        return;
      }
      toast.error(e.message || 'Setup failed');
    },
  });

  const enableTotp = useMutation({
    mutationFn: () =>
      api<{ totpEnabled: boolean }>('/api/auth/admin/totp/enable', {
        method: 'POST',
        token,
        body: JSON.stringify({ code }),
      }),
    onSuccess: (data) => {
      setTotpSetup(null);
      setCode('');
      updateUser({ totpEnabled: data.totpEnabled ?? true });
      toast.success('Authenticator enabled');
    },
    onError: (e: Error) => toast.error(e.message || 'Invalid code'),
  });

  const cancelSetup = useMutation({
    mutationFn: () => api('/api/auth/admin/totp/setup/cancel', { method: 'POST', token }),
    onSuccess: () => {
      setTotpSetup(null);
      setCode('');
      toast.message('Pending authenticator setup cancelled');
    },
    onError: (e: Error) => toast.error(e.message || 'Cancel failed'),
  });

  const disableTotp = useMutation({
    mutationFn: () =>
      api<{ totpEnabled: boolean }>('/api/auth/admin/totp/disable', {
        method: 'POST',
        token,
        body: JSON.stringify(disableForm),
      }),
    onSuccess: () => {
      setDisableOpen(false);
      setDisableForm({ password: '', code: '' });
      setTotpSetup(null);
      updateUser({ totpEnabled: false });
      toast.success('Authenticator disabled');
    },
    onError: (e: Error) => toast.error(e.message || 'Disable failed'),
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
      setDeactivateGrade(null);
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
      setDeactivateSubject(null);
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
            {user?.email} · pending setups never disable your current authenticator until confirmed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={user?.totpEnabled ? 'success' : 'danger'}>
              {user?.totpEnabled ? 'Enabled' : 'Disabled'}
            </Badge>
            {!user?.totpEnabled && !totpSetup ? (
              <Button size="sm" onClick={() => setupTotp.mutate({})} disabled={setupTotp.isPending}>
                {setupTotp.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
                Setup authenticator
              </Button>
            ) : null}
            {user?.totpEnabled && !totpSetup ? (
              <>
                <Button size="sm" variant="outline" onClick={() => setReplaceOpen(true)} disabled={setupTotp.isPending}>
                  <RefreshCw className="h-4 w-4" />
                  Replace authenticator
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setDisableOpen(true)}>
                  <ShieldOff className="h-4 w-4" />
                  Disable 2FA
                </Button>
              </>
            ) : null}
          </div>

          {totpSetup ? (
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
              {totpSetup.replacing ? (
                <p className="text-sm text-muted-foreground">
                  Your current authenticator remains active. Confirm the new app below to switch.
                </p>
              ) : null}
              <img src={totpSetup.qr} alt="TOTP QR" className="h-40 w-40 rounded-lg border border-border bg-white" />
              <p className="break-all text-xs text-muted-foreground">Secret: {totpSetup.secret}</p>
              <div className="space-y-2">
                <Label>Code from authenticator</Label>
                <Input
                  placeholder="6-digit code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\s/g, ''))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => enableTotp.mutate()} disabled={enableTotp.isPending || code.length < 6}>
                  {enableTotp.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {totpSetup.replacing ? 'Confirm new authenticator' : 'Enable 2FA'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => cancelSetup.mutate()}
                  disabled={cancelSetup.isPending}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Sheet open={replaceOpen} onOpenChange={setReplaceOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Replace authenticator</SheetTitle>
          </SheetHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              setupTotp.mutate(replaceForm);
            }}
          >
            <SheetBody className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Confirm your password and a code from your <span className="font-medium text-foreground">current</span>{' '}
                authenticator. The active secret is not removed until the new one is verified.
              </p>
              <div className="space-y-2">
                <Label>Password</Label>
                <Input
                  required
                  type="password"
                  value={replaceForm.password}
                  onChange={(e) => setReplaceForm({ ...replaceForm, password: e.target.value })}
                  autoComplete="current-password"
                />
              </div>
              <div className="space-y-2">
                <Label>Current authenticator code</Label>
                <Input
                  required
                  value={replaceForm.code}
                  onChange={(e) => setReplaceForm({ ...replaceForm, code: e.target.value.replace(/\s/g, '') })}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </div>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setReplaceOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={setupTotp.isPending}>
                {setupTotp.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Continue
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <Sheet open={disableOpen} onOpenChange={setDisableOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Disable authenticator</SheetTitle>
          </SheetHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              disableTotp.mutate();
            }}
          >
            <SheetBody className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Enter your password and a current authenticator code to turn off 2FA.
              </p>
              <div className="space-y-2">
                <Label>Password</Label>
                <Input
                  required
                  type="password"
                  value={disableForm.password}
                  onChange={(e) => setDisableForm({ ...disableForm, password: e.target.value })}
                  autoComplete="current-password"
                />
              </div>
              <div className="space-y-2">
                <Label>Authenticator code</Label>
                <Input
                  required
                  value={disableForm.code}
                  onChange={(e) => setDisableForm({ ...disableForm, code: e.target.value.replace(/\s/g, '') })}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </div>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setDisableOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={disableTotp.isPending}>
                {disableTotp.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldOff className="h-4 w-4" />}
                Disable 2FA
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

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
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant={g.isActive ? 'destructive' : 'secondary'}
                        onClick={() => (g.isActive ? setDeactivateGrade(g) : toggleGrade.mutate(g))}
                      >
                        {g.isActive ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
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
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant={s.isActive ? 'destructive' : 'secondary'}
                        onClick={() => (s.isActive ? setDeactivateSubject(s) : toggleSubject.mutate(s))}
                      >
                        {s.isActive ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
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
            className="flex min-h-0 flex-1 flex-col"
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
            className="flex min-h-0 flex-1 flex-col"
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

      <ConfirmDialog
        open={!!deactivateGrade}
        onOpenChange={(v) => !v && setDeactivateGrade(null)}
        title="Deactivate grade?"
        description={`“${deactivateGrade?.label ?? ''}” will be hidden from new student/assessment forms. Existing records stay linked.`}
        confirmLabel="Deactivate"
        variant="destructive"
        loading={toggleGrade.isPending}
        onConfirm={() => deactivateGrade && toggleGrade.mutate(deactivateGrade)}
      />
      <ConfirmDialog
        open={!!deactivateSubject}
        onOpenChange={(v) => !v && setDeactivateSubject(null)}
        title="Deactivate subject?"
        description={`“${deactivateSubject?.name ?? ''}” will be hidden from new assessment rounds. Existing links remain.`}
        confirmLabel="Deactivate"
        variant="destructive"
        loading={toggleSubject.isPending}
        onConfirm={() => deactivateSubject && toggleSubject.mutate(deactivateSubject)}
      />
    </div>
  );
}
