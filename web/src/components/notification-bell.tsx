import { useQuery } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from './ui/button';

export function NotificationBell() {
  const { token } = useAuth();
  const { data, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      api<{ notifications: { id: string; title: string; body?: string; readAt?: string }[]; unread: number }>(
        '/api/notifications',
        { token },
      ),
    enabled: !!token,
    refetchInterval: 30_000,
  });

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="sm"
        onClick={async () => {
          await api('/api/notifications/read-all', { method: 'POST', token });
          refetch();
        }}
        title="Mark all read"
      >
        <Bell className="h-4 w-4" />
        {data?.unread ? (
          <span className="ml-1 rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">{data.unread}</span>
        ) : null}
      </Button>
    </div>
  );
}
