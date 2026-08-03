import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

export function StudentLoginPage() {
  const { user, loginStudent } = useAuth();
  const nav = useNavigate();
  const [registrationId, setRegistrationId] = useState('');
  const [error, setError] = useState('');
  const [pendingForce, setPendingForce] = useState(false);
  const [loading, setLoading] = useState(false);

  if (user?.role === 'student') return <Navigate to="/student" replace />;
  if (user && user.role !== 'student') return <Navigate to="/admin" replace />;

  async function submit(e: FormEvent, force = false) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await loginStudent(registrationId.trim(), force);
      if (result.requiresForce) {
        setPendingForce(true);
        setError('You appear signed in elsewhere. Continue to sign out the other session?');
        return;
      }
      nav('/student');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-4 py-10">
      <div className="mb-8 text-center">
        <p className="font-display text-sm uppercase tracking-[0.2em] text-brand-600">LevelUp</p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-ink">Student login</h1>
        <p className="mt-2 text-muted">Enter your Registration ID to start or resume your assessment.</p>
      </div>
      <Card>
        <form className="space-y-4" onSubmit={(e) => submit(e, pendingForce)}>
          <label className="block text-sm">
            <span className="mb-1 block text-muted">Registration ID</span>
            <Input
              value={registrationId}
              onChange={(e) => setRegistrationId(e.target.value)}
              placeholder="e.g. REG5001"
              required
              autoFocus
            />
          </label>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <Button className="w-full" disabled={loading} type="submit">
            {pendingForce ? 'Continue & kick other session' : loading ? 'Signing in…' : 'Continue'}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-muted">
          Admin? <Link className="text-brand-700 underline" to="/admin/login">Sign in here</Link>
        </p>
      </Card>
    </div>
  );
}
