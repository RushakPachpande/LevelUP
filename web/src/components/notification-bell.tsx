import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { cn } from '@/lib/utils';

type Notification = {
  id: string;
  title: string;
  body?: string | null;
  readAt?: string | null;
  createdAt: string;
};

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

export function NotificationBell() {
  const { token, user } = useAuth();
  const qc = useQueryClient();
  const { data, refetch } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () =>
      api<{ notifications: Notification[]; unread: number }>('/api/notifications', { token }),
    enabled: !!token && !!user?.id,
    refetchInterval: 30_000,
  });

  async function markOne(id: string) {
    await api(`/api/notifications/${id}/read`, { method: 'POST', token });
    await refetch();
    qc.invalidateQueries({ queryKey: ['notifications', user?.id] });
  }

  async function markAll() {
    await api('/api/notifications/read-all', { method: 'POST', token });
    await refetch();
  }

  const items = data?.notifications ?? [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" title="Notifications" aria-label="Notifications">
          <Bell className="h-4 w-4" />
          {data?.unread ? (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] text-primary-foreground">
              {data.unread > 9 ? '9+' : data.unread}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-medium">Notifications</p>
          {data?.unread ? (
            <button type="button" className="text-xs text-primary hover:underline" onClick={() => void markAll()}>
              Mark all read
            </button>
          ) : null}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {!items.length ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">No notifications</p>
          ) : (
            items.map((n) => (
              <DropdownMenuItem
                key={n.id}
                className={cn(
                  'flex cursor-pointer flex-col items-start gap-0.5 rounded-none px-3 py-2.5',
                  !n.readAt && 'bg-secondary/50',
                )}
                onSelect={(e) => {
                  e.preventDefault();
                  if (!n.readAt) void markOne(n.id);
                }}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <span className="text-sm font-medium leading-snug">{n.title}</span>
                  {!n.readAt ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" /> : null}
                </div>
                {n.body ? <span className="text-xs text-muted-foreground">{n.body}</span> : null}
                <span className="text-[11px] text-muted-foreground">{relativeTime(n.createdAt)}</span>
              </DropdownMenuItem>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
