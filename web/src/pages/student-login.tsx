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

export function StudentLoginPage() {
  const { user, ready, loginStudent } = useAuth();
  const nav = useNavigate();
  const [registrationId, setRegistrationId] = useState('');
  const [error, setError] = useState('');
  const [pendingForce, setPendingForce] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!ready) {
    return (
      <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">Loading…</div>
    );
  }
  if (user?.role === 'student') return <Navigate to="/student" replace />;
  if (user && user.role !== 'student') return <Navigate to="/admin" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await loginStudent(registrationId.trim(), pendingForce);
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
    <div className="relative mx-auto flex min-h-svh max-w-md flex-col justify-center px-4 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="mb-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">LevelUp</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-foreground">Student</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter your Registration ID to start or resume your assessment.
        </p>
      </div>
      <Card className="border-border/80 shadow-md">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Use the ID provided by your school.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="reg">Registration ID</Label>
              <Input
                id="reg"
                value={registrationId}
                onChange={(e) => setRegistrationId(e.target.value)}
                placeholder="e.g. REG5001"
                required
                autoFocus
                autoComplete="username"
              />
            </div>
            {error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button className="w-full" disabled={loading} type="submit">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {pendingForce ? 'Continue & kick other session' : loading ? 'Signing in…' : 'Continue'}
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            Admin?{' '}
            <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/admin/login">
              Sign in here
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
