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
import { ConfirmDialog } from '@/components/confirm-dialog';

type Step = 'credentials' | 'totp';

export function AdminLoginPage() {
  const { user, ready, loginAdmin } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState<Step>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [rememberDevice, setRememberDevice] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forceOpen, setForceOpen] = useState(false);
  const [forceLoading, setForceLoading] = useState(false);

  if (!ready) {
    return (
      <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (user && user.role !== 'student') return <Navigate to="/admin" replace />;
  if (user?.role === 'student') return <Navigate to="/student" replace />;

  async function attemptLogin(force: boolean) {
    const code = step === 'totp' ? totpCode.trim() : undefined;
    return loginAdmin(email, password, code || undefined, {
      rememberDevice: step === 'totp' ? rememberDevice : false,
      force,
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await attemptLogin(false);
      if (result.totpRequired) {
        setStep('totp');
        setTotpCode('');
        return;
      }
      if (result.requiresForce) {
        setForceOpen(true);
        return;
      }
      nav('/admin');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  async function confirmForceLogin() {
    setForceLoading(true);
    setError('');
    try {
      const result = await attemptLogin(true);
      if (result.totpRequired) {
        setForceOpen(false);
        setStep('totp');
        setTotpCode('');
        return;
      }
      if (result.requiresForce) {
        setError('Unable to take over the other session. Please try again.');
        return;
      }
      setForceOpen(false);
      nav('/admin');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed');
      setForceOpen(false);
    } finally {
      setForceLoading(false);
    }
  }

  const credentialsLocked = step === 'totp';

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
          <CardTitle>{step === 'totp' ? 'Authenticator code' : 'Sign in'}</CardTitle>
          <CardDescription>
            {step === 'totp'
              ? 'Confirm with the code from your authenticator app.'
              : 'Use your admin email and password.'}
          </CardDescription>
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
                readOnly={credentialsLocked}
                disabled={credentialsLocked}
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
                readOnly={credentialsLocked}
                disabled={credentialsLocked}
              />
            </div>
            {step === 'totp' ? (
              <>
                <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  Enter your authenticator code to finish signing in.
                </p>
                <div className="space-y-2">
                  <Label htmlFor="totp">Authenticator code</Label>
                  <Input
                    id="totp"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="123456"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    autoFocus
                    required
                  />
                </div>
                <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={rememberDevice}
                    onChange={(e) => setRememberDevice(e.target.checked)}
                  />
                  <span>
                    <span className="font-medium text-foreground">Remember this device for 24 hours</span>
                    <span className="mt-0.5 block text-muted-foreground">
                      Skip authenticator codes on this browser until then. Other browsers still require 2FA.
                    </span>
                  </span>
                </label>
              </>
            ) : null}
            {error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button className="w-full" disabled={loading} type="submit">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {loading ? 'Signing in…' : step === 'totp' ? 'Verify & sign in' : 'Sign in'}
            </Button>
            {step === 'totp' ? (
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                disabled={loading}
                onClick={() => {
                  setStep('credentials');
                  setTotpCode('');
                  setRememberDevice(false);
                  setError('');
                }}
              >
                Back to email & password
              </Button>
            ) : null}
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            Student?{' '}
            <Link className="font-medium text-primary underline-offset-4 hover:underline" to="/login">
              Registration ID login
            </Link>
          </p>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={forceOpen}
        onOpenChange={(open) => {
          if (!forceLoading) setForceOpen(open);
        }}
        title="Active Session Detected"
        description={
          <span className="space-y-2 text-left">
            <span className="block">
              An active administrator session for this account has been detected on another device or
              browser.
            </span>
            <span className="block">Continuing will immediately sign out the previous session.</span>
            <span className="block">
              Any unsaved work or changes in that session that have not yet been saved may be lost.
            </span>
            <span className="block">Do you want to continue?</span>
          </span>
        }
        confirmLabel="Continue Login"
        cancelLabel="Cancel"
        loading={forceLoading}
        onConfirm={confirmForceLogin}
      />
    </div>
  );
}
