import { FormEvent, useMemo, useState } from 'react';
import { Link, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SUBJECT_LABELS, SUBJECT_ORDER, QuestionType } from '@levelup/shared';
import { api, downloadUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Card, Input, Page, Select, Stat, TextArea } from '../components/ui';

export function AdminLoginPage() {
  const { setAdminSession, adminToken } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('school@demo.local');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');

  const login = useMutation({
    mutationFn: () =>
      api<{
        accessToken: string;
        user: {
          id: string;
          email: string;
          name: string;
          role: 'platform_admin' | 'school_admin';
          schoolId?: string | null;
        };
      }>('/auth/admin/login', { body: { email, password } }),
    onSuccess: (data) => {
      setAdminSession(data.accessToken, data.user);
      navigate('/admin');
    },
    onError: () => setError('Invalid credentials'),
  });

  if (adminToken) return <Navigate to="/admin" replace />;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    login.mutate();
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <div className="mb-6 text-center">
        <div className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">LevelUp</div>
        <h1 className="mt-2 text-3xl font-bold">Admin Sign In</h1>
      </div>
      <Card>
        <form className="space-y-4" onSubmit={onSubmit}>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Email</span>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Password</span>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
          <Button className="w-full" disabled={login.isPending}>
            Sign in
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-[var(--muted)]">
          Student? <Link className="underline text-[var(--accent)]" to="/login">Go to student login</Link>
        </p>
      </Card>
    </div>
  );
}

export function AdminLayout() {
  const { admin, adminToken, logoutAdmin } = useAuth();
  if (!adminToken || !admin) return <Navigate to="/admin/login" replace />;

  const links = [
    ['', 'Dashboard'],
    ...(admin.role === 'platform_admin' ? ([['schools', 'Schools']] as const) : []),
    ['students', 'Students'],
    ['questions', 'Questions'],
    ['assessments', 'Assessments'],
    ['reports', 'Reports'],
    ['sessions', 'Active Sessions'],
    ['audit', 'Audit Logs'],
  ] as const;

  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-[var(--line)] bg-[#123528] text-white md:border-b-0 md:border-r">
        <div className="px-5 py-6">
          <div className="text-xs uppercase tracking-[0.25em] text-[#9dceb8]">LevelUp</div>
          <div className="mt-1 font-semibold">{admin.name}</div>
          <div className="text-xs text-[#9dceb8]">{admin.role.replace('_', ' ')}</div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-4 md:flex-col">
          {links.map(([path, label]) => (
            <Link
              key={path}
              to={path ? `/admin/${path}` : '/admin'}
              className="rounded-md px-3 py-2 text-sm hover:bg-white/10"
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="px-5 pb-6">
          <Button variant="secondary" className="w-full" onClick={logoutAdmin}>
            Sign out
          </Button>
        </div>
      </aside>
      <main className="px-4 py-6 md:px-8">
        <Outlet />
      </main>
    </div>
  );
}

function useSchoolId() {
  const { admin, adminToken } = useAuth();
  const [schoolId, setSchoolId] = useState(admin?.schoolId || '');
  const schools = useQuery({
    queryKey: ['schools'],
    queryFn: () => api<{ id: string; name: string; code: string }[]>('/schools', { token: adminToken }),
    enabled: admin?.role === 'platform_admin',
  });

  const effective = admin?.role === 'school_admin' ? admin.schoolId || '' : schoolId;
  return { admin, schoolId: effective, setSchoolId, schools: schools.data || [] };
}

export function AdminDashboardPage() {
  const { adminToken } = useAuth();
  const { schoolId, setSchoolId, schools, admin } = useSchoolId();
  const q = useQuery({
    queryKey: ['dashboard', schoolId],
    queryFn: () =>
      api<{
        students: number;
        questions: number;
        assessments: number;
        activeSessions: number;
        completionPct: number;
        averageScore: number;
        averageTimeMs: number;
        recentActivity: { action: string; createdAt: string; user?: { name: string } | null }[];
      }>(`/dashboard?schoolId=${schoolId}`, { token: adminToken }),
    enabled: !!schoolId,
  });

  return (
    <Page
      title="Admin Dashboard"
      subtitle="Overview of students, assessments, and live activity"
      actions={
        admin?.role === 'platform_admin' ? (
          <Select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className="w-56">
            <option value="">Select school</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        ) : null
      }
    >
      {!schoolId ? <p className="text-[var(--muted)]">Select a school to view metrics.</p> : null}
      {q.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Students" value={q.data.students} />
            <Stat label="Questions" value={q.data.questions} />
            <Stat label="Assessments" value={q.data.assessments} />
            <Stat label="Active Sessions" value={q.data.activeSessions} />
            <Stat label="Completion %" value={`${q.data.completionPct}%`} />
            <Stat label="Avg Score" value={`${q.data.averageScore}%`} />
            <Stat label="Avg Time" value={`${Math.round(q.data.averageTimeMs / 60000)} min`} />
          </div>
          <Card>
            <h2 className="font-semibold">Recent activity</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {q.data.recentActivity.map((a, i) => (
                <li key={i} className="flex justify-between gap-3 border-b border-[var(--line)] py-2">
                  <span>
                    {a.action} {a.user?.name ? `· ${a.user.name}` : ''}
                  </span>
                  <span className="text-[var(--muted)]">{new Date(a.createdAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : null}
    </Page>
  );
}

export function StudentsPage() {
  const { adminToken } = useAuth();
  const { schoolId, setSchoolId, schools, admin } = useSchoolId();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [form, setForm] = useState({ registrationId: '', name: '', grade: 5, email: '' });

  const list = useQuery({
    queryKey: ['students', schoolId, q],
    queryFn: () =>
      api<
        {
          id: string;
          registrationId: string;
          name: string;
          grade: number;
          isActive: boolean;
          status: string;
        }[]
      >(`/students?schoolId=${schoolId}&q=${encodeURIComponent(q)}`, { token: adminToken }),
    enabled: !!schoolId,
  });

  const create = useMutation({
    mutationFn: () =>
      api(`/students?schoolId=${schoolId}`, {
        token: adminToken,
        body: form,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['students'] });
      setForm({ registrationId: '', name: '', grade: 5, email: '' });
    },
  });

  const importFile = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api(`/students/import?schoolId=${schoolId}`, { token: adminToken, formData: fd });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['students'] }),
  });

  return (
    <Page
      title="Students"
      actions={
        admin?.role === 'platform_admin' ? (
          <Select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className="w-56">
            <option value="">Select school</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        ) : null
      }
    >
      <div className="flex flex-wrap gap-3">
        <Input className="max-w-xs" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="inline-flex cursor-pointer items-center rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm">
          Import CSV/Excel
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && importFile.mutate(e.target.files[0])}
          />
        </label>
      </div>

      <Card>
        <h2 className="mb-3 font-semibold">Add student</h2>
        <div className="grid gap-3 md:grid-cols-4">
          <Input
            placeholder="Registration ID"
            value={form.registrationId}
            onChange={(e) => setForm({ ...form, registrationId: e.target.value })}
          />
          <Input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Select
            value={form.grade}
            onChange={(e) => setForm({ ...form, grade: Number(e.target.value) })}
          >
            {[5, 6, 7, 8].map((g) => (
              <option key={g} value={g}>
                Grade {g}
              </option>
            ))}
          </Select>
          <Button disabled={!schoolId || create.isPending} onClick={() => create.mutate()}>
            Add
          </Button>
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                <th className="py-2">Reg ID</th>
                <th>Name</th>
                <th>Grade</th>
                <th>Status</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {(list.data || []).map((s) => (
                <tr key={s.id} className="border-b border-[var(--line)]">
                  <td className="py-2 font-mono">{s.registrationId}</td>
                  <td>{s.name}</td>
                  <td>{s.grade}</td>
                  <td>{s.status}</td>
                  <td>{s.isActive ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </Page>
  );
}

export function QuestionsPage() {
  const { adminToken } = useAuth();
  const { schoolId, setSchoolId, schools, admin } = useSchoolId();
  const qc = useQueryClient();
  const [subject, setSubject] = useState('english');
  const [grade, setGrade] = useState(5);
  const [form, setForm] = useState({
    text: '',
    type: 'single_mcq' as string,
    a: '',
    b: '',
    c: '',
    d: '',
    correct: 'a',
  });

  const list = useQuery({
    queryKey: ['questions', schoolId, grade, subject],
    queryFn: () =>
      api<{ id: string; type: string; subject: string; content: { text?: string } }[]>(
        `/questions?schoolId=${schoolId}&grade=${grade}&subject=${subject}`,
        { token: adminToken },
      ),
    enabled: !!schoolId,
  });

  const create = useMutation({
    mutationFn: () => {
      const options = [
        { id: 'a', text: form.a },
        { id: 'b', text: form.b },
        { id: 'c', text: form.c },
        { id: 'd', text: form.d },
      ].filter((o) => o.text);
      return api(`/questions?schoolId=${schoolId}`, {
        token: adminToken,
        body: {
          grade,
          subject,
          type: form.type,
          content: { text: form.text, options: options.length ? options : undefined },
          correctAnswer:
            form.type === 'true_false'
              ? form.correct === 'true'
              : form.type === 'numerical'
                ? Number(form.correct)
                : form.type === 'short_text' || form.type === 'long_text'
                  ? null
                  : form.correct,
        },
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['questions'] }),
  });

  const importFile = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api(`/questions/import?schoolId=${schoolId}`, { token: adminToken, formData: fd });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['questions'] }),
  });

  return (
    <Page
      title="Question Bank"
      actions={
        <div className="flex flex-wrap gap-2">
          {admin?.role === 'platform_admin' ? (
            <Select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className="w-48">
              <option value="">School</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          ) : null}
          <Select value={grade} onChange={(e) => setGrade(Number(e.target.value))} className="w-28">
            {[5, 6, 7, 8].map((g) => (
              <option key={g} value={g}>
                G{g}
              </option>
            ))}
          </Select>
          <Select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-40">
            {SUBJECT_ORDER.map((s) => (
              <option key={s} value={s}>
                {SUBJECT_LABELS[s]}
              </option>
            ))}
          </Select>
        </div>
      }
    >
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Add question</h2>
          <label className="cursor-pointer text-sm text-[var(--accent)] underline">
            Import CSV
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && importFile.mutate(e.target.files[0])}
            />
          </label>
        </div>
        <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
          {Object.values(QuestionType).map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
        <TextArea
          placeholder="Question text"
          value={form.text}
          onChange={(e) => setForm({ ...form, text: e.target.value })}
        />
        {['single_mcq', 'multiple_mcq', 'image_mcq', 'image_selection'].includes(form.type) ? (
          <div className="grid gap-2 md:grid-cols-2">
            {(['a', 'b', 'c', 'd'] as const).map((k) => (
              <Input
                key={k}
                placeholder={`Option ${k.toUpperCase()}`}
                value={form[k]}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              />
            ))}
          </div>
        ) : null}
        <Input
          placeholder="Correct answer (a / true / number)"
          value={form.correct}
          onChange={(e) => setForm({ ...form, correct: e.target.value })}
        />
        <Button disabled={!schoolId || create.isPending} onClick={() => create.mutate()}>
          Save question
        </Button>
      </Card>

      <Card>
        <ul className="space-y-3 text-sm">
          {(list.data || []).map((q) => (
            <li key={q.id} className="border-b border-[var(--line)] pb-2">
              <span className="mr-2 rounded bg-[#eef4f0] px-2 py-0.5 text-xs">{q.type}</span>
              {q.content?.text}
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}

export function AssessmentsPage() {
  const { adminToken } = useAuth();
  const { schoolId, setSchoolId, schools, admin } = useSchoolId();
  const qc = useQueryClient();
  const [name, setName] = useState('New Assessment');
  const [grade, setGrade] = useState(5);

  const list = useQuery({
    queryKey: ['assessments', schoolId],
    queryFn: () =>
      api<
        {
          id: string;
          name: string;
          grade: number;
          status: string;
          questionsPerSubject: number;
          timerMinutes: number;
        }[]
      >(`/assessments?schoolId=${schoolId}`, { token: adminToken }),
    enabled: !!schoolId,
  });

  const create = useMutation({
    mutationFn: () =>
      api(`/assessments?schoolId=${schoolId}`, {
        token: adminToken,
        body: { name, grade, questionsPerSubject: 5, timerMinutes: 60 },
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['assessments'] }),
  });

  const publish = useMutation({
    mutationFn: (id: string) =>
      api(`/assessments/${id}/publish?schoolId=${schoolId}`, { token: adminToken, method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['assessments'] }),
  });

  const close = useMutation({
    mutationFn: (id: string) =>
      api(`/assessments/${id}/close?schoolId=${schoolId}`, { token: adminToken, method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['assessments'] }),
  });

  return (
    <Page
      title="Assessments"
      actions={
        admin?.role === 'platform_admin' ? (
          <Select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className="w-56">
            <option value="">Select school</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        ) : null
      }
    >
      <Card className="flex flex-wrap gap-3">
        <Input value={name} onChange={(e) => setName(e.target.value)} className="max-w-xs" />
        <Select value={grade} onChange={(e) => setGrade(Number(e.target.value))} className="w-28">
          {[5, 6, 7, 8].map((g) => (
            <option key={g} value={g}>
              Grade {g}
            </option>
          ))}
        </Select>
        <Button disabled={!schoolId} onClick={() => create.mutate()}>
          Create
        </Button>
      </Card>
      <div className="space-y-3">
        {(list.data || []).map((a) => (
          <Card key={a.id} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold">{a.name}</div>
              <div className="text-sm text-[var(--muted)]">
                Grade {a.grade} · {a.questionsPerSubject} Q/subject · {a.timerMinutes} min · {a.status}
              </div>
            </div>
            <div className="flex gap-2">
              {a.status === 'draft' ? (
                <Button onClick={() => publish.mutate(a.id)}>Publish</Button>
              ) : null}
              {a.status === 'published' ? (
                <Button variant="secondary" onClick={() => close.mutate(a.id)}>
                  Close
                </Button>
              ) : null}
            </div>
          </Card>
        ))}
      </div>
    </Page>
  );
}

export function ReportsPage() {
  const { adminToken } = useAuth();
  const { schoolId, setSchoolId, schools, admin } = useSchoolId();
  const questions = useQuery({
    queryKey: ['question-report', schoolId],
    queryFn: () =>
      api<{ questionId: string; total: number; correct: number; accuracy: number | null }[]>(
        `/reports/questions?schoolId=${schoolId}`,
        { token: adminToken },
      ),
    enabled: !!schoolId,
  });

  async function exportFile(kind: 'csv' | 'excel') {
    if (!adminToken || !schoolId) return;
    const res = await downloadUrl(`/reports/export/${kind}?schoolId=${schoolId}`, adminToken);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = kind === 'csv' ? 'levelup-report.csv' : 'levelup-report.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Page
      title="Reports"
      actions={
        <div className="flex gap-2">
          {admin?.role === 'platform_admin' ? (
            <Select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className="w-48">
              <option value="">School</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          ) : null}
          <Button variant="secondary" disabled={!schoolId} onClick={() => exportFile('csv')}>
            Export CSV
          </Button>
          <Button disabled={!schoolId} onClick={() => exportFile('excel')}>
            Export Excel
          </Button>
        </div>
      }
    >
      <Card>
        <h2 className="mb-3 font-semibold">Question performance</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                <th className="py-2">Question</th>
                <th>Attempts</th>
                <th>Correct</th>
                <th>Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {(questions.data || []).map((r) => (
                <tr key={r.questionId} className="border-b border-[var(--line)]">
                  <td className="py-2 font-mono text-xs">{r.questionId.slice(0, 8)}…</td>
                  <td>{r.total}</td>
                  <td>{r.correct}</td>
                  <td>{r.accuracy == null ? '—' : `${Math.round(r.accuracy)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </Page>
  );
}

export function SessionsPage() {
  const { adminToken } = useAuth();
  const { schoolId, setSchoolId, schools, admin } = useSchoolId();
  const sessions = useQuery({
    queryKey: ['sessions', schoolId],
    queryFn: () =>
      api<
        {
          id: string;
          subject: string;
          deadlineAt: string;
          student: { name: string; registrationId: string; grade: number };
          assessment: { name: string };
        }[]
      >(`/sessions/active?schoolId=${schoolId}`, { token: adminToken }),
    enabled: !!schoolId,
    refetchInterval: 10_000,
  });

  return (
    <Page
      title="Active Sessions"
      subtitle="Polling every 10s"
      actions={
        admin?.role === 'platform_admin' ? (
          <Select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className="w-56">
            <option value="">Select school</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        ) : null
      }
    >
      <Card>
        <ul className="space-y-3 text-sm">
          {(sessions.data || []).map((s) => (
            <li key={s.id} className="flex flex-wrap justify-between gap-2 border-b border-[var(--line)] pb-2">
              <div>
                <div className="font-semibold">
                  {s.student.name} ({s.student.registrationId})
                </div>
                <div className="text-[var(--muted)]">
                  Grade {s.student.grade} · {s.subject} · {s.assessment.name}
                </div>
              </div>
              <div className="text-[var(--muted)]">Deadline {new Date(s.deadlineAt).toLocaleTimeString()}</div>
            </li>
          ))}
          {!sessions.data?.length ? <li className="text-[var(--muted)]">No active sessions</li> : null}
        </ul>
      </Card>
    </Page>
  );
}

export function AuditPage() {
  const { adminToken, admin } = useAuth();
  const { schoolId, setSchoolId, schools } = useSchoolId();
  const logs = useQuery({
    queryKey: ['audit', schoolId],
    queryFn: () =>
      api<
        {
          id: string;
          action: string;
          createdAt: string;
          user?: { name: string; email: string } | null;
        }[]
      >(`/audit-logs?schoolId=${schoolId || ''}`, { token: adminToken }),
  });

  const filtered = useMemo(() => logs.data || [], [logs.data]);

  return (
    <Page
      title="Audit Logs"
      actions={
        admin?.role === 'platform_admin' ? (
          <Select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className="w-56">
            <option value="">All / select school</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        ) : null
      }
    >
      <Card>
        <ul className="space-y-2 text-sm">
          {filtered.map((l) => (
            <li key={l.id} className="flex justify-between gap-3 border-b border-[var(--line)] py-2">
              <span>
                {l.action} {l.user ? `· ${l.user.name}` : ''}
              </span>
              <span className="text-[var(--muted)]">{new Date(l.createdAt).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}

export function SchoolsPage() {
  const { adminToken, admin } = useAuth();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const list = useQuery({
    queryKey: ['schools'],
    queryFn: () => api<{ id: string; name: string; code: string; isActive: boolean }[]>('/schools', { token: adminToken }),
    enabled: admin?.role === 'platform_admin',
  });
  const create = useMutation({
    mutationFn: () => api('/schools', { token: adminToken, body: { name, code } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['schools'] });
      setName('');
      setCode('');
    },
  });

  if (admin?.role !== 'platform_admin') return <Navigate to="/admin" replace />;

  return (
    <Page title="Schools">
      <Card className="flex flex-wrap gap-3">
        <Input placeholder="School name" value={name} onChange={(e) => setName(e.target.value)} />
        <Input placeholder="code (e.g. demo)" value={code} onChange={(e) => setCode(e.target.value)} />
        <Button onClick={() => create.mutate()}>Create school</Button>
      </Card>
      <Card>
        <ul className="space-y-2 text-sm">
          {(list.data || []).map((s) => (
            <li key={s.id} className="flex justify-between border-b border-[var(--line)] py-2">
              <span>
                {s.name} <span className="font-mono text-[var(--muted)]">({s.code})</span>
              </span>
              <span>{s.isActive ? 'Active' : 'Inactive'}</span>
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}
