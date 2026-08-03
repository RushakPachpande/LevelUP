import { SUBJECT_LABELS, type SubjectCode } from '@levelup/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { FormEvent, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Card, Input } from '../components/ui';

export function StudentLoginPage() {
  const { setStudentSession, studentToken } = useAuth();
  const navigate = useNavigate();
  const [schoolCode, setSchoolCode] = useState('demo');
  const [registrationId, setRegistrationId] = useState('');
  const [error, setError] = useState('');

  const login = useMutation({
    mutationFn: () =>
      api<{
        accessToken: string;
        student: {
          id: string;
          name: string;
          registrationId: string;
          grade: number;
          schoolId: string;
          schoolName: string;
          schoolCode: string;
        };
      }>('/auth/student/login', {
        body: { schoolCode, registrationId },
      }),
    onSuccess: (data) => {
      setStudentSession(data.accessToken, data.student);
      navigate('/student');
    },
    onError: () => setError('Unable to sign in'),
  });

  if (studentToken) return <Navigate to="/student" replace />;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    login.mutate();
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-10">
      <div className="mb-8 text-center">
        <div className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">LevelUp</div>
        <h1 className="mt-2 text-3xl font-bold">Student Assessment Login</h1>
        <p className="mt-2 text-[var(--muted)]">Enter your school code and registration ID to begin.</p>
      </div>
      <Card>
        <form className="space-y-4" onSubmit={onSubmit}>
          <label className="block space-y-1">
            <span className="text-sm font-medium">School code</span>
            <Input value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)} required />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Registration ID</span>
            <Input
              value={registrationId}
              onChange={(e) => setRegistrationId(e.target.value)}
              placeholder="e.g. STU5001"
              required
            />
          </label>
          {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
          <Button className="w-full" disabled={login.isPending}>
            {login.isPending ? 'Signing in…' : 'Continue'}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-[var(--muted)]">
          Admin? <Link className="text-[var(--accent)] underline" to="/admin/login">Sign in here</Link>
        </p>
      </Card>
    </div>
  );
}

type Dashboard = {
  student: { name: string; grade: number; status: string };
  assessment: { name: string; instructions?: string | null; timerMinutes: number };
  completedSubjects: SubjectCode[];
  pendingSubjects: SubjectCode[];
  nextSubject: SubjectCode | null;
  canResume: boolean;
  assessmentComplete: boolean;
};

export function StudentDashboardPage() {
  const { studentToken, student, logoutStudent } = useAuth();
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({
    queryKey: ['student-dashboard'],
    queryFn: () => api<Dashboard>('/student/dashboard', { token: studentToken }),
    enabled: !!studentToken,
  });

  const start = useMutation({
    mutationFn: () => api('/attempts/start', { token: studentToken, body: {} }),
    onSuccess: () => navigate('/student/assessment'),
  });

  if (!studentToken) return <Navigate to="/login" replace />;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">LevelUp</div>
          <h1 className="text-2xl font-bold">Welcome, {student?.name}</h1>
        </div>
        <Button variant="ghost" onClick={logoutStudent}>
          Sign out
        </Button>
      </div>

      {isLoading ? <p>Loading…</p> : null}
      {error ? <p className="text-[var(--danger)]">Failed to load dashboard</p> : null}

      {data ? (
        <div className="space-y-4">
          <Card>
            <div className="text-sm text-[var(--muted)]">Grade {data.student.grade}</div>
            <h2 className="text-xl font-semibold">{data.assessment.name}</h2>
            <p className="mt-2 text-[var(--muted)]">
              {data.assessment.instructions || 'Complete each subject in order. Timer starts when you begin a subject.'}
            </p>
            <p className="mt-2 text-sm">Timer per subject: {data.assessment.timerMinutes} minutes</p>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            <Card>
              <h3 className="font-semibold">Completed</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {data.completedSubjects.length ? (
                  data.completedSubjects.map((s) => <li key={s}>{SUBJECT_LABELS[s]}</li>)
                ) : (
                  <li className="text-[var(--muted)]">None yet</li>
                )}
              </ul>
            </Card>
            <Card>
              <h3 className="font-semibold">Pending</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {data.pendingSubjects.length ? (
                  data.pendingSubjects.map((s) => <li key={s}>{SUBJECT_LABELS[s]}</li>)
                ) : (
                  <li className="text-[var(--muted)]">All done</li>
                )}
              </ul>
            </Card>
          </div>

          {data.assessmentComplete ? (
            <Card className="text-center">
              <h2 className="text-xl font-bold">Assessment Complete</h2>
              <p className="mt-2 text-[var(--muted)]">Thank you for completing your assessment.</p>
              <Button className="mt-4" onClick={() => navigate('/student/complete')}>
                View thank you
              </Button>
            </Card>
          ) : (
            <Button className="w-full py-3 text-base" disabled={start.isPending} onClick={() => start.mutate()}>
              {data.canResume ? 'Resume assessment' : `Start ${data.nextSubject ? SUBJECT_LABELS[data.nextSubject] : 'assessment'}`}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}

type AttemptPayload = {
  completed?: boolean;
  assessmentComplete?: boolean;
  subject?: string;
  attempt?: {
    id: string;
    subject: SubjectCode;
    currentIndex: number;
    totalQuestions: number;
    remainingMs: number;
    warningMinutes: number;
    deadlineAt: string;
  };
  question?: {
    id: string;
    type: string;
    content: {
      text?: string;
      imageUrl?: string;
      options?: { id: string; text?: string; imageUrl?: string }[];
    };
  } | null;
};

export function AssessmentPage() {
  const { studentToken } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState<string | string[] | number | boolean | null>(null);
  const [startedAt] = useState(() => Date.now());
  const [questionStartedAt, setQuestionStartedAt] = useState(() => Date.now());
  const [tick, setTick] = useState(Date.now());

  const { data, refetch, isLoading } = useQuery({
    queryKey: ['current-attempt'],
    queryFn: () => api<AttemptPayload>('/attempts/current', { token: studentToken }),
    enabled: !!studentToken,
    refetchInterval: 15_000,
  });

  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const submitAnswer = useMutation({
    mutationFn: () =>
      api<AttemptPayload>('/attempts/current/answers', {
        token: studentToken,
        body: {
          questionId: data?.question?.id,
          answer,
          timeSpentMs: Date.now() - questionStartedAt,
          meta: {
            browser: navigator.userAgent,
            device: /Mobi|Android/i.test(navigator.userAgent) ? 'mobile' : 'desktop',
            networkState: (navigator as Navigator & { connection?: { effectiveType?: string } }).connection
              ?.effectiveType,
          },
        },
      }),
    onSuccess: (result) => {
      setAnswer(null);
      setQuestionStartedAt(Date.now());
      if (result.completed) {
        queryClient.invalidateQueries({ queryKey: ['student-dashboard'] });
        if (result.assessmentComplete) navigate('/student/complete');
        else navigate('/student/subject-complete');
      } else {
        refetch();
      }
    },
  });

  if (!studentToken) return <Navigate to="/login" replace />;
  if (isLoading) return <div className="p-8">Loading assessment…</div>;
  if (!data?.attempt || !data.question) {
    return (
      <div className="p-8">
        <p>No active attempt.</p>
        <Button className="mt-4" onClick={() => navigate('/student')}>
          Back to dashboard
        </Button>
      </div>
    );
  }

  const remainingMs = Math.max(0, new Date(data.attempt.deadlineAt).getTime() - tick);
  const mins = Math.floor(remainingMs / 60000);
  const secs = Math.floor((remainingMs % 60000) / 1000);
  const warn = remainingMs <= data.attempt.warningMinutes * 60_000;
  const q = data.question;

  function toggleMulti(id: string) {
    setAnswer((prev) => {
      const arr = Array.isArray(prev) ? prev : [];
      return arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];
    });
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm text-[var(--muted)]">{SUBJECT_LABELS[data.attempt.subject]}</div>
          <div className="font-semibold">
            Question {data.attempt.currentIndex + 1} of {data.attempt.totalQuestions}
          </div>
        </div>
        <div className={`rounded-md px-3 py-2 font-mono text-lg font-bold ${warn ? 'bg-amber-100 text-[var(--warn)]' : 'bg-white border border-[var(--line)]'}`}>
          {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
        </div>
      </div>

      <Card className="space-y-4">
        <p className="text-lg font-medium">{q.content.text}</p>
        {q.content.imageUrl ? (
          <img src={q.content.imageUrl} alt="" className="max-h-64 rounded-md object-contain" />
        ) : null}

        {q.type === 'short_text' || q.type === 'long_text' ? (
          <textarea
            className="min-h-28 w-full rounded-md border border-[var(--line)] p-3"
            value={typeof answer === 'string' ? answer : ''}
            onChange={(e) => setAnswer(e.target.value)}
          />
        ) : null}

        {q.type === 'numerical' ? (
          <Input
            type="number"
            value={answer === null || answer === undefined ? '' : String(answer)}
            onChange={(e) => setAnswer(e.target.value === '' ? null : Number(e.target.value))}
          />
        ) : null}

        {q.type === 'true_false' ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                className={`rounded-md border px-4 py-3 text-left ${answer === v ? 'border-[var(--accent)] bg-[#e8f5ee]' : 'border-[var(--line)] bg-white'}`}
                onClick={() => setAnswer(v)}
              >
                {v ? 'True' : 'False'}
              </button>
            ))}
          </div>
        ) : null}

        {q.content.options?.length &&
        ['single_mcq', 'image_mcq', 'image_selection', 'multiple_mcq'].includes(q.type) ? (
          <div className="space-y-2">
            {q.content.options.map((opt) => {
              const selected =
                q.type === 'multiple_mcq'
                  ? Array.isArray(answer) && answer.includes(opt.id)
                  : answer === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`flex w-full items-start gap-3 rounded-md border px-4 py-3 text-left ${selected ? 'border-[var(--accent)] bg-[#e8f5ee]' : 'border-[var(--line)] bg-white'}`}
                  onClick={() =>
                    q.type === 'multiple_mcq' ? toggleMulti(opt.id) : setAnswer(opt.id)
                  }
                >
                  <span className="font-semibold uppercase text-[var(--muted)]">{opt.id}</span>
                  <span className="flex-1">
                    {opt.text}
                    {opt.imageUrl ? (
                      <img src={opt.imageUrl} alt="" className="mt-2 max-h-32 rounded object-contain" />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        <Button
          className="w-full"
          disabled={answer === null || answer === '' || (Array.isArray(answer) && !answer.length) || submitAnswer.isPending}
          onClick={() => submitAnswer.mutate()}
        >
          Submit & Next
        </Button>
        <p className="text-xs text-[var(--muted)]">
          Session started {new Date(startedAt).toLocaleTimeString()}. Answers save immediately. No going back.
        </p>
      </Card>
    </div>
  );
}

export function SubjectCompletePage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <Card className="text-center">
        <h1 className="text-2xl font-bold">Subject Completed</h1>
        <p className="mt-2 text-[var(--muted)]">Your answers have been saved. Continue to the next subject when ready.</p>
        <Button className="mt-6 w-full" onClick={() => navigate('/student')}>
          Back to dashboard
        </Button>
      </Card>
    </div>
  );
}

export function AssessmentCompletePage() {
  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <Card className="text-center">
        <div className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">LevelUp</div>
        <h1 className="mt-2 text-3xl font-bold">Thank You</h1>
        <p className="mt-3 text-[var(--muted)]">You have successfully completed your assessment.</p>
      </Card>
    </div>
  );
}
