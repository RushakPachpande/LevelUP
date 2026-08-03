import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ThemeToggle } from '@/components/theme-toggle';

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
    <div className="relative mx-auto flex min-h-svh max-w-md flex-col justify-center px-4 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="mb-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">LevelUp</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-foreground">Admin</h1>
        <p className="mt-2 text-sm text-muted-foreground">Manage students, questions, and assessments.</p>
      </div>
      <Card className="border-border/80 shadow-md">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Use your school admin email and password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            {needTotp ? (
              <div className="space-y-2">
                <Label htmlFor="totp">Authenticator code</Label>
                <Input
                  id="totp"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  autoComplete="one-time-code"
                />
              </div>
            ) : null}
            {error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button className="w-full" disabled={loading} type="submit">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {pendingForce ? 'Continue & kick other session' : loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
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
