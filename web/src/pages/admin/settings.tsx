import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

export function SettingsPage() {
  const { token, user } = useAuth();
  const [totpSetup, setTotpSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');

  const grades = useQuery({
    queryKey: ['grades'],
    enabled: !!token,
    queryFn: () =>
      api<{ grades: { id: string; label: string; level: number; isActive: boolean }[] }>('/api/settings/grades', {
        token,
      }),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    enabled: !!token,
    queryFn: () =>
      api<{ subjects: { id: string; code: string; name: string; sortOrder: number; isActive: boolean }[] }>(
        '/api/settings/subjects',
        { token },
      ),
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
              <img src={totpSetup.qr} alt="TOTP QR" className="h-40 w-40 rounded-lg border border-border" />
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
          <CardHeader>
            <CardTitle>Grades</CardTitle>
          </CardHeader>
          <CardContent>
            {grades.isPending ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : (
              <ul className="space-y-2 text-sm">
                {(grades.data?.grades ?? []).map((g) => (
                  <li key={g.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <span>
                      {g.label} (level {g.level})
                    </span>
                    <Badge tone={g.isActive ? 'success' : 'danger'}>{g.isActive ? 'Active' : 'Off'}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Subjects</CardTitle>
          </CardHeader>
          <CardContent>
            {subjects.isPending ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : (
              <ul className="space-y-2 text-sm">
                {(subjects.data?.subjects ?? []).map((s) => (
                  <li key={s.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <span>
                      {s.sortOrder}. {s.name} ({s.code})
                    </span>
                    <Badge tone={s.isActive ? 'success' : 'danger'}>{s.isActive ? 'Active' : 'Off'}</Badge>
                  </li>
                ))}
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
    </div>
  );
}
