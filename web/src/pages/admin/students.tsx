import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function StudentsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [form, setForm] = useState({ registrationId: '', name: '', email: '', phone: '', gradeId: '' });

  const grades = useQuery({
    queryKey: ['grades'],
    queryFn: () => api<{ grades: { id: string; label: string }[] }>('/api/settings/grades', { token }),
  });

  const students = useQuery({
    queryKey: ['students', q],
    queryFn: () =>
      api<{ students: { id: string; registrationId: string; name: string; isActive: boolean; grade: { label: string } }[] }>(
        `/api/students?q=${encodeURIComponent(q)}`,
        { token },
      ),
  });

  const createMut = useMutation({
    mutationFn: () =>
      api('/api/students', {
        method: 'POST',
        token,
        body: JSON.stringify({
          ...form,
          email: form.email || null,
          phone: form.phone || null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['students'] });
      setForm({ registrationId: '', name: '', email: '', phone: '', gradeId: form.gradeId });
    },
  });

  async function importFile(file: File) {
    const fd = new FormData();
    fd.append('file', file);
    await fetch(`${API_URL}/api/students/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    qc.invalidateQueries({ queryKey: ['students'] });
  }

  function onCreate(e: FormEvent) {
    e.preventDefault();
    createMut.mutate();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-semibold">Students</h2>
        <div className="flex flex-wrap gap-2">
          <a className="text-sm text-brand-700 underline" href={`${API_URL}/api/students/samples/csv`}>
            Sample CSV
          </a>
          <a className="text-sm text-brand-700 underline" href={`${API_URL}/api/students/samples/xlsx`}>
            Sample Excel
          </a>
          <label className="cursor-pointer rounded-lg border border-black/10 bg-white px-3 py-2 text-sm">
            Import CSV/Excel
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])}
            />
          </label>
        </div>
      </div>

      <Card>
        <Input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      </Card>

      <Card>
        <h3 className="mb-3 font-semibold">Add student</h3>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={onCreate}>
          <Input
            placeholder="Registration ID"
            value={form.registrationId}
            onChange={(e) => setForm({ ...form, registrationId: e.target.value })}
            required
          />
          <Input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <Input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <select
            className="rounded-lg border border-black/10 px-3 py-2 text-sm"
            value={form.gradeId}
            onChange={(e) => setForm({ ...form, gradeId: e.target.value })}
            required
          >
            <option value="">Select grade</option>
            {(grades.data?.grades ?? []).map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
          <Button type="submit">Create</Button>
        </form>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/5 text-muted">
                <th className="py-2">Reg ID</th>
                <th>Name</th>
                <th>Grade</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(students.data?.students ?? []).map((s) => (
                <tr key={s.id} className="border-b border-black/5">
                  <td className="py-2">{s.registrationId}</td>
                  <td>{s.name}</td>
                  <td>{s.grade.label}</td>
                  <td>
                    <Badge tone={s.isActive ? 'success' : 'danger'}>{s.isActive ? 'Active' : 'Inactive'}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
