import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { motion } from 'framer-motion';
import {
  ClipboardList,
  ImagePlus,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Settings,
  Shield,
  Trash2,
  Users,
  BookOpenCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { BrandLogo } from '@/components/brand-logo';
import { NotificationBell } from '@/components/notification-bell';
import { ThemeToggle } from '@/components/theme-toggle';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { UPLOAD_LIMITS, assertFileSize, formatMb } from '@/lib/upload-limits';

const allLinks = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true, roles: ['admin', 'master'] as const },
  { to: '/admin/students', label: 'Students', icon: Users, roles: ['admin'] as const },
  { to: '/admin/assessments', label: 'Assessments', icon: BookOpenCheck, roles: ['admin', 'master'] as const },
  { to: '/admin/users', label: 'Users', icon: Shield, roles: ['admin'] as const },
  { to: '/admin/reports', label: 'Reports', icon: ClipboardList, roles: ['admin', 'master'] as const },
  { to: '/admin/settings', label: 'Settings', icon: Settings, roles: ['admin'] as const },
];

const ADMIN_ONLY_PREFIXES = ['/admin/students', '/admin/users', '/admin/settings'];

function roleLabel(role: string) {
  if (role === 'master') return 'Master';
  if (role === 'admin') return 'Admin';
  return role;
}

function NavLinks({
  links,
  onNavigate,
}: {
  links: typeof allLinks;
  onNavigate?: () => void;
}) {
  const loc = useLocation();
  return (
    <nav className="flex flex-col gap-1">
      {links.map((l) => {
        const active = l.end ? loc.pathname === l.to : loc.pathname.startsWith(l.to);
        const Icon = l.icon;
        return (
          <Link
            key={l.to}
            to={l.to}
            onClick={onNavigate}
            className={cn(
              'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              active ? 'text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            {active ? (
              <motion.span
                layoutId="admin-nav-pill"
                className="absolute inset-0 rounded-lg bg-primary"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              />
            ) : null}
            <span className="relative z-10 flex items-center gap-3">
              <Icon className="h-4 w-4" />
              {l.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminLayout() {
  const { user, token, ready, logout, updateUser } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '' });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const loc = useLocation();
  const links = allLinks.filter((l) => user && (l.roles as readonly string[]).includes(user.role));
  const current = links.find((l) => (l.end ? loc.pathname === l.to : loc.pathname.startsWith(l.to)));
  const adminOnlyPath = ADMIN_ONLY_PREFIXES.some(
    (p) => loc.pathname === p || loc.pathname.startsWith(`${p}/`),
  );

  if (!ready) {
    return (
      <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">Loading…</div>
    );
  }
  if (!user || user.role === 'student') return <Navigate to="/admin/login" replace />;
  if (user.role !== 'admin' && user.role !== 'master') return <Navigate to="/admin/login" replace />;
  if (user.role === 'master' && adminOnlyPath) {
    return <Navigate to="/admin" replace />;
  }

  async function confirmLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      setLogoutOpen(false);
    }
  }

  async function onChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordSaving(true);
    try {
      await api('/api/users/me/change-password', {
        method: 'POST',
        token,
        body: JSON.stringify(passwordForm),
      });
      toast.success('Password updated');
      setPasswordOpen(false);
      setPasswordForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to change password');
    } finally {
      setPasswordSaving(false);
    }
  }

  async function onAvatarFile(file: File) {
    setAvatarBusy(true);
    try {
      assertFileSize(file, UPLOAD_LIMITS.avatarBytes, 'Avatar');
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/api/users/me/avatar`, {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      updateUser({ avatarUrl: data.user.avatarUrl, name: data.user.name });
      toast.success('Avatar updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function clearAvatar() {
    setAvatarBusy(true);
    try {
      const data = await api<{ user: { avatarUrl: string | null; name: string } }>('/api/users/me/avatar', {
        method: 'DELETE',
        token,
      });
      updateUser({ avatarUrl: data.user.avatarUrl });
      toast.success('Avatar removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove avatar');
    } finally {
      setAvatarBusy(false);
    }
  }

  return (
    <div className="min-h-svh md:grid md:grid-cols-[260px_1fr]">
      <aside className="hidden border-r border-border bg-card/90 md:flex md:flex-col">
        <div className="space-y-3 px-5 py-5">
          <BrandLogo size="chrome" className="max-w-full" />
          <div className="min-w-0 border-t border-border pt-3">
            <h1 className="font-display text-xl font-semibold leading-tight">Admin Panel</h1>
            <p className="mt-1 truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <Separator />
        <div className="flex-1 px-3 py-4">
          <NavLinks links={links} />
        </div>
      </aside>

      <div className="flex min-h-svh flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-border bg-card/85 px-4 backdrop-blur md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="ghost" size="icon" className="shrink-0 md:hidden" onClick={() => setMobileOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>
            <BrandLogo size="chrome" className="shrink-0 md:hidden" />
            <div className="min-w-0 border-l border-border pl-3 md:border-l-0 md:pl-0">
              <p className="truncate text-sm font-medium leading-tight">{current?.label ?? 'Admin'}</p>
              <p className="mt-0.5 hidden truncate text-xs text-muted-foreground sm:block">
                {user.role === 'master' ? 'Manage assessments and reports' : 'Manage assessments and students'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-lg border border-border bg-secondary/60 py-1 pl-1 pr-2 text-left transition-colors hover:bg-accent"
                >
                  <Avatar name={user.name} src={user.avatarUrl} size="sm" />
                  <span className="hidden sm:block">
                    <span className="block text-xs font-medium leading-tight">{user.name}</span>
                    <span className="block text-[11px] text-muted-foreground">{roleLabel(user.role)}</span>
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem
                  onSelect={() => avatarInputRef.current?.click()}
                  disabled={avatarBusy}
                >
                  <ImagePlus className="mr-2 h-4 w-4" />
                  {user.avatarUrl ? 'Change photo' : 'Upload photo'}
                  <span className="ml-auto pl-2 text-[10px] text-muted-foreground">
                    max {formatMb(UPLOAD_LIMITS.avatarBytes)}
                  </span>
                </DropdownMenuItem>
                {user.avatarUrl ? (
                  <DropdownMenuItem onSelect={() => clearAvatar()} disabled={avatarBusy}>
                    <Trash2 className="mr-2 h-4 w-4 text-destructive" />
                    Remove photo
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={() => setPasswordOpen(true)}>
                  <KeyRound className="mr-2 h-4 w-4" />
                  Change password
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() => setLogoutOpen(true)}
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void onAvatarFile(file);
              }}
            />
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="max-w-xs p-0">
          <SheetHeader>
            <SheetTitle className="sr-only">Zapienz LevelUP Admin</SheetTitle>
            <div className="space-y-3">
              <BrandLogo size="chrome" className="max-w-55" />
              <div className="min-w-0 border-t border-border pt-3">
                <p className="font-display text-base font-semibold leading-tight">Admin Panel</p>
                <p className="mt-1 truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>
          </SheetHeader>
          <SheetBody>
            <NavLinks links={links} onNavigate={() => setMobileOpen(false)} />
            <Button
              variant="destructive"
              className="mt-6 w-full"
              onClick={() => {
                setMobileOpen(false);
                setLogoutOpen(true);
              }}
            >
              <LogOut className="h-4 w-4" />
              Log out
            </Button>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <Sheet open={passwordOpen} onOpenChange={setPasswordOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Change password</SheetTitle>
          </SheetHeader>
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={onChangePassword}>
            <SheetBody className="space-y-4">
              <div className="space-y-2">
                <Label>Current password</Label>
                <Input
                  required
                  type="password"
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  autoComplete="current-password"
                />
              </div>
              <div className="space-y-2">
                <Label>New password</Label>
                <Input
                  required
                  type="password"
                  minLength={8}
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                  autoComplete="new-password"
                />
              </div>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setPasswordOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={passwordSaving}>
                {passwordSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Save
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="Log out?"
        description="You will need to sign in again to manage the admin panel."
        confirmLabel="Log out"
        variant="destructive"
        loading={loggingOut}
        onConfirm={confirmLogout}
      />
    </div>
  );
}
