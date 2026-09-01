import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Loader2, Pencil, Plus, UserCog, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/admin/page-header';
import { DataTable, RetryBlock, type Column } from '@/components/admin/data-table';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { PasswordConfirmDialog } from '@/components/password-confirm-dialog';

type AdminUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  avatarUrl?: string | null;
};

export function UsersPage() {
  const { token, user: me, updateUser } = useAuth();
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'admin' as 'admin' | 'master' });
  const [editTarget, setEditTarget] = useState<AdminUser | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    isActive: true,
    role: 'admin' as 'admin' | 'master',
  });
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUser | null>(null);
  const [deactivatePassword, setDeactivatePassword] = useState('');

  const users = useQuery({
    queryKey: ['admin-users'],
    enabled: !!token,
    queryFn: () => api<{ users: AdminUser[] }>('/api/users', { token }),
  });

  const createMut = useMutation({
    mutationFn: () =>
      api('/api/users', {
        method: 'POST',
        token,
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      toast.success('User created');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      setCreateOpen(false);
      setForm({ name: '', email: '', password: '', role: 'admin' });
    },
    onError: (e: Error) => toast.error(e.message || 'Create failed'),
  });

  const editMut = useMutation({
    mutationFn: () =>
      api<{ user: AdminUser }>(`/api/users/${editTarget!.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          name: editForm.name.trim(),
          email: editForm.email.trim(),
          isActive: editForm.isActive,
          role: editForm.role,
        }),
      }),
    onSuccess: (data) => {
      toast.success('User updated');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      if (data.user.id === me?.id) {
        updateUser({ name: data.user.name, email: data.user.email, role: data.user.role });
      }
      setEditTarget(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Update failed'),
  });

  const toggleMut = useMutation({
    mutationFn: ({ user, password }: { user: AdminUser; password?: string }) =>
      api(`/api/users/${user.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          isActive: !user.isActive,
          ...(user.isActive && password ? { password } : {}),
        }),
      }),
    onSuccess: () => {
      toast.success('User updated');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      setDeactivateTarget(null);
      setDeactivatePassword('');
    },
    onError: (e: Error) => toast.error(e.message || 'Update failed'),
  });

  const resetMut = useMutation({
    mutationFn: () =>
      api(`/api/users/${resetTarget!.id}/reset-password`, {
        method: 'POST',
        token,
        body: JSON.stringify({ newPassword }),
      }),
    onSuccess: () => {
      toast.success('Password reset');
      setResetTarget(null);
      setNewPassword('');
    },
    onError: (e: Error) => toast.error(e.message || 'Reset failed'),
  });

  function openEdit(u: AdminUser) {
    setEditTarget(u);
    setEditForm({
      name: u.name,
      email: u.email,
      isActive: u.isActive,
      role: u.role === 'master' ? 'master' : 'admin',
    });
  }

  const columns = useMemo<Column<AdminUser>[]>(
    () => [
      {
        key: 'user',
        header: 'User',
        cell: (u) => (
          <div className="flex items-center gap-3">
            <Avatar name={u.name} src={u.avatarUrl} size="sm" />
            <div>
              <p className="font-medium">{u.name}</p>
              <p className="text-xs text-muted-foreground">{u.email}</p>
            </div>
          </div>
        ),
      },
      {
        key: 'role',
        header: 'Role',
        cell: (u) => <Badge>{u.role === 'master' ? 'Master' : 'Admin'}</Badge>,
      },
      {
        key: 'status',
        header: 'Status',
        cell: (u) => (
          <Badge tone={u.isActive ? 'success' : 'danger'}>{u.isActive ? 'Active' : 'Inactive'}</Badge>
        ),
      },
      {
        key: 'last',
        header: 'Last login',
        cell: (u) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: '',
        className: 'text-right',
        cell: (u) => (
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => openEdit(u)}>
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
            <Button size="sm" variant="outline" onClick={() => setResetTarget(u)}>
              <KeyRound className="h-4 w-4" />
              Reset password
            </Button>
            {u.id !== me?.id ? (
              <Button
                size="sm"
                variant={u.isActive ? 'destructive' : 'secondary'}
                onClick={() =>
                  u.isActive
                    ? (setDeactivatePassword(''), setDeactivateTarget(u))
                    : toggleMut.mutate({ user: u })
                }
              >
                {u.isActive ? <UserX className="h-4 w-4" /> : <UserCog className="h-4 w-4" />}
                {u.isActive ? 'Deactivate' : 'Activate'}
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [me?.id, toggleMut],
  );

  function onCreate(e: FormEvent) {
    e.preventDefault();
    createMut.mutate();
  }

  function onEdit(e: FormEvent) {
    e.preventDefault();
    editMut.mutate();
  }

  const editingSelf = editTarget?.id === me?.id;

  return (
    <div>
      <PageHeader
        title="Users"
        description="Create admin and master accounts and reset passwords. Passwords are stored hashed."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add user
          </Button>
        }
      />

      {users.isError ? (
        <RetryBlock
          message={users.error instanceof Error ? users.error.message : 'Failed to load users.'}
          onRetry={() => users.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={users.data?.users ?? []}
          loading={users.isPending}
          emptyTitle="No users yet"
          emptyDescription="Create another account to share access."
        />
      )}

      <Dialog
        open={!!editTarget}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>
              Update profile details for {editTarget?.name ?? 'this user'}. Password changes use Reset password.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={onEdit}>
            <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
              <Avatar name={editForm.name || editTarget?.name} src={editTarget?.avatarUrl} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{editForm.name || '—'}</p>
                <p className="truncate text-xs text-muted-foreground">{editForm.email || '—'}</p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-name">Name</Label>
              <Input
                id="edit-name"
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-email">Email</Label>
              <Input
                id="edit-email"
                required
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-role">Role</Label>
              <Select
                value={editForm.role}
                onValueChange={(v) =>
                  setEditForm({ ...editForm, role: v === 'master' ? 'master' : 'admin' })
                }
              >
                <SelectTrigger id="edit-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="master">Master</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Master can manage assessments and reports only.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-status">Status</Label>
              <Select
                value={editForm.isActive ? 'active' : 'inactive'}
                disabled={editingSelf}
                onValueChange={(v) => setEditForm({ ...editForm, isActive: v === 'active' })}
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
              {editingSelf ? (
                <p className="text-xs text-muted-foreground">You cannot deactivate your own account here.</p>
              ) : null}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={editMut.isPending}>
                {editMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}
                Save changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Add user</SheetTitle>
          </SheetHeader>
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={onCreate}>
            <SheetBody className="space-y-4">
              <div className="space-y-2">
                <Label>Name</Label>
                <Input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Role</Label>
                <Select
                  value={form.role}
                  onValueChange={(v) =>
                    setForm({ ...form, role: v === 'master' ? 'master' : 'admin' })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="master">Master</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Master can manage assessments and reports only.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Password</Label>
                <Input
                  required
                  type="password"
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  autoComplete="new-password"
                />
                <p className="text-xs text-muted-foreground">Minimum 8 characters. Stored hashed.</p>
              </div>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Create
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <Sheet
        open={!!resetTarget}
        onOpenChange={(v) => {
          if (!v) {
            setResetTarget(null);
            setNewPassword('');
          }
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Reset password</SheetTitle>
          </SheetHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              resetMut.mutate();
            }}
          >
            <SheetBody className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Set a new password for <span className="font-medium text-foreground">{resetTarget?.name}</span> (
                {resetTarget?.email}). They will be signed out of other sessions.
              </p>
              <div className="space-y-2">
                <Label>New password</Label>
                <Input
                  required
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={resetMut.isPending || newPassword.length < 8}>
                {resetMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Reset password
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
        title="Deactivate user?"
        description={`“${deactivateTarget?.name ?? ''}” will no longer be able to sign in.`}
        password={deactivatePassword}
        onPasswordChange={setDeactivatePassword}
        confirmLabel="Deactivate"
        loading={toggleMut.isPending}
        onConfirm={() => {
          if (deactivateTarget) {
            toggleMut.mutate({ user: deactivateTarget, password: deactivatePassword });
          }
        }}
      />
    </div>
  );
}
