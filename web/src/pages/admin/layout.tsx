import { useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ClipboardList,
  FileQuestion,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  BookOpenCheck,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { NotificationBell } from '@/components/notification-bell';
import { ThemeToggle } from '@/components/theme-toggle';

const links = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/questions', label: 'Questions', icon: FileQuestion },
  { to: '/admin/assessments', label: 'Assessments', icon: BookOpenCheck },
  { to: '/admin/reports', label: 'Reports', icon: ClipboardList },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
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
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const loc = useLocation();
  const current = links.find((l) => (l.end ? loc.pathname === l.to : loc.pathname.startsWith(l.to)));

  if (!user || user.role === 'student') return <Navigate to="/admin/login" replace />;

  return (
    <div className="min-h-svh md:grid md:grid-cols-[260px_1fr]">
      <aside className="hidden border-r border-border bg-card/90 md:flex md:flex-col">
        <div className="px-5 py-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">LevelUp</p>
          <h1 className="mt-1 font-display text-xl font-semibold">Admin Panel</h1>
          <p className="mt-1 truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        <Separator />
        <div className="flex-1 px-3 py-4">
          <NavLinks />
        </div>
        <div className="border-t border-border p-4">
          <Button variant="outline" className="w-full justify-start" onClick={logout}>
            <LogOut className="h-4 w-4" />
            Log out
          </Button>
        </div>
      </aside>

      <div className="flex min-h-svh flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-border bg-card/85 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>
            <div>
              <p className="text-sm font-medium">{current?.label ?? 'Admin'}</p>
              <p className="hidden text-xs text-muted-foreground sm:block">Manage assessments and students</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <NotificationBell />
            <div className="hidden rounded-lg border border-border bg-secondary/60 px-3 py-1.5 text-right sm:block">
              <p className="text-xs font-medium">{user.name}</p>
              <p className="text-[11px] text-muted-foreground">{user.role.replace('_', ' ')}</p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="max-w-xs p-0">
          <SheetHeader>
            <SheetTitle>LevelUp Admin</SheetTitle>
          </SheetHeader>
          <SheetBody>
            <NavLinks onNavigate={() => setMobileOpen(false)} />
            <Button variant="outline" className="mt-6 w-full" onClick={logout}>
              <LogOut className="h-4 w-4" />
              Log out
            </Button>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </div>
  );
}
