import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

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
    <div className="mx-auto flex min-h-svh max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">LevelUp</p>
        <h1 className="mt-2 font-display text-3xl font-semibold">Admin sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage students, questions, and assessments.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Welcome back</CardTitle>
          <CardDescription>Use your admin email and password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {needTotp ? (
              <div className="space-y-2">
                <Label htmlFor="totp">Authenticator code</Label>
                <Input id="totp" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="123456" />
              </div>
            ) : null}
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <Button className="w-full" disabled={loading} type="submit">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {pendingForce ? 'Continue & kick other session' : loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Student?{' '}
            <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/login">
              Registration ID login
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
