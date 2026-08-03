import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { NotificationBell } from '@/components/notification-bell';
import { cn } from '@/lib/utils';

const links = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/students', label: 'Students' },
  { to: '/admin/questions', label: 'Questions' },
  { to: '/admin/assessments', label: 'Assessments' },
  { to: '/admin/reports', label: 'Reports' },
  { to: '/admin/settings', label: 'Settings' },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const loc = useLocation();
  if (!user || user.role === 'student') return <Navigate to="/admin/login" replace />;

  return (
    <div className="min-h-svh md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-black/5 bg-white/80 p-4 md:border-b-0 md:border-r">
        <p className="font-display text-sm uppercase tracking-[0.18em] text-brand-600">LevelUp</p>
        <h1 className="mt-1 font-display text-xl font-semibold">Admin</h1>
        <nav className="mt-6 flex gap-2 overflow-x-auto md:flex-col">
          {links.map((l) => {
            const active = l.end ? loc.pathname === l.to : loc.pathname.startsWith(l.to);
            return (
              <Link
                key={l.to}
                to={l.to}
                className={cn(
                  'rounded-lg px-3 py-2 text-sm whitespace-nowrap',
                  active ? 'bg-brand-600 text-white' : 'hover:bg-brand-50',
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-6 flex items-center gap-2">
          <NotificationBell />
          <Button variant="secondary" size="sm" onClick={logout}>
            Log out
          </Button>
        </div>
      </aside>
      <main className="p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
