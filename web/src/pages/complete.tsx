import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function SubjectCompletePage() {
  const { user } = useAuth();
  if (!user || user.role !== 'student') return <Navigate to="/login" replace />;
  return (
    <div className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-4">
      <Card className="text-center">
        <CardContent className="space-y-4 pt-8 pb-8">
          <h1 className="font-display text-3xl font-semibold text-foreground">Subject completed</h1>
          <p className="text-muted-foreground">Your answers were saved. Continue to the next subject when ready.</p>
          <Button asChild>
            <Link to="/student">Back to dashboard</Link>
          </Button>
        </CardContent>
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
        <CardContent className="space-y-4 pt-8 pb-8">
          <h1 className="font-display text-3xl font-semibold text-foreground">Thank you</h1>
          <p className="text-muted-foreground">You have completed the assessment.</p>
          <Button asChild>
            <Link to="/student">Back to dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
