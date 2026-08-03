import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { Card } from '@/components/ui/card';

export function SubjectCompletePage() {
  const { user } = useAuth();
  if (!user || user.role !== 'student') return <Navigate to="/login" replace />;
  return (
    <div className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-4">
      <Card className="text-center">
        <h1 className="font-display text-3xl font-semibold">Subject completed</h1>
        <p className="mt-2 text-muted">Your answers were saved. Continue to the next subject when ready.</p>
        <Link
          to="/student"
          className="mt-6 inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Back to dashboard
        </Link>
      </Card>
    </div>
  );
}

export function AssessmentCompletePage() {
  const { user } = useAuth();
  if (!user || user.role !== 'student') return <Navigate to="/login" replace />;
  return (
    <div className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-4">
      <Card className="text-center">
        <h1 className="font-display text-3xl font-semibold">Thank you</h1>
        <p className="mt-2 text-muted">You have completed the assessment.</p>
        <Link
          to="/student"
          className="mt-6 inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Back to dashboard
        </Link>
      </Card>
    </div>
  );
}
