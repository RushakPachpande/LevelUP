import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

export function AdminLoginPage() {
  const { user, loginAdmin } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('admin@levelup.local');
  const [password, setPassword] = useState('Admin@123');
  const [totpCode, setTotpCode] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [pendingForce, setPendingForce] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user && user.role !== 'student') return <Navigate to="/admin" replace />;
  if (user?.role === 'student') return <Navigate to="/student" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await loginAdmin(email, password, totpCode || undefined, pendingForce);
      if (result.totpRequired) {
        setNeedTotp(true);
        setError('Enter the code from your authenticator app.');
        return;
      }
      if (result.requiresForce) {
        setPendingForce(true);
        setError('Already signed in elsewhere. Confirm to continue and kick the other session.');
        return;
      }
      nav('/admin');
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
        <h1 className="mt-2 font-display text-4xl font-semibold">Admin login</h1>
      </div>
      <Card>
        <form className="space-y-4" onSubmit={submit}>
          <label className="block text-sm">
            <span className="mb-1 block text-muted">Email</span>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted">Password</span>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {needTotp ? (
            <label className="block text-sm">
              <span className="mb-1 block text-muted">Authenticator code</span>
              <Input value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="123456" />
            </label>
          ) : null}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <Button className="w-full" disabled={loading} type="submit">
            {pendingForce ? 'Continue & kick other session' : loading ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-muted">
          Student? <Link className="text-brand-700 underline" to="/login">Registration ID login</Link>
        </p>
      </Card>
    </div>
  );
}
