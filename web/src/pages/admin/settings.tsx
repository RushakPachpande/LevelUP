import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function SettingsPage() {
  const { token, user } = useAuth();
  const [totpSetup, setTotpSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');

  const grades = useQuery({
    queryKey: ['grades'],
    queryFn: () =>
      api<{ grades: { id: string; label: string; level: number; isActive: boolean }[] }>('/api/settings/grades', {
        token,
      }),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () =>
      api<{ subjects: { id: string; code: string; name: string; sortOrder: number; isActive: boolean }[] }>(
        '/api/settings/subjects',
        { token },
      ),
  });

  const setupTotp = useMutation({
    mutationFn: () => api<{ qr: string; secret: string }>('/api/auth/admin/totp/setup', { method: 'POST', token }),
    onSuccess: (data) => setTotpSetup(data),
  });

  const enableTotp = useMutation({
    mutationFn: () =>
      api('/api/auth/admin/totp/enable', { method: 'POST', token, body: JSON.stringify({ code }) }),
    onSuccess: () => {
      setTotpSetup(null);
      setCode('');
    },
  });

  return (
    <div className="space-y-6">
      <h2 className="font-display text-3xl font-semibold">Settings</h2>

      <Card>
        <h3 className="font-semibold">Authenticator (2FA)</h3>
        <p className="mt-1 text-sm text-muted">
          Current: {user?.totpEnabled ? 'Enabled' : 'Disabled'} · {user?.email}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setupTotp.mutate()}>
            Setup authenticator
          </Button>
        </div>
        {totpSetup ? (
          <div className="mt-4 space-y-3">
            <img src={totpSetup.qr} alt="TOTP QR" className="h-40 w-40 rounded-lg border" />
            <p className="text-xs text-muted">Secret: {totpSetup.secret}</p>
            <Input placeholder="Enter code to enable" value={code} onChange={(e) => setCode(e.target.value)} />
            <Button size="sm" onClick={() => enableTotp.mutate()}>
              Enable 2FA
            </Button>
          </div>
        ) : null}
      </Card>

      <Card>
        <h3 className="mb-3 font-semibold">Grades</h3>
        <ul className="space-y-2 text-sm">
          {(grades.data?.grades ?? []).map((g) => (
            <li key={g.id} className="flex items-center justify-between">
              <span>
                {g.label} (level {g.level})
              </span>
              <Badge tone={g.isActive ? 'success' : 'danger'}>{g.isActive ? 'Active' : 'Off'}</Badge>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h3 className="mb-3 font-semibold">Subjects</h3>
        <ul className="space-y-2 text-sm">
          {(subjects.data?.subjects ?? []).map((s) => (
            <li key={s.id} className="flex items-center justify-between">
              <span>
                {s.sortOrder}. {s.name} ({s.code})
              </span>
              <Badge tone={s.isActive ? 'success' : 'danger'}>{s.isActive ? 'Active' : 'Off'}</Badge>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h3 className="font-semibold">Storage</h3>
        <p className="mt-1 text-sm text-muted">
          Local disk uploads are active. Set STORAGE_PROVIDER=s3 later for cloud buckets (stub ready in API).
        </p>
      </Card>
    </div>
  );
}
