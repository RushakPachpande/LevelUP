import { lazy, Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/lib/auth';
import { queryClient } from '@/lib/query-client';
import { ThemeProvider } from '@/lib/theme';

const StudentLoginPage = lazy(() =>
  import('@/pages/student-login').then((m) => ({ default: m.StudentLoginPage })),
);
const StudentDashboardPage = lazy(() =>
  import('@/pages/student-dashboard').then((m) => ({ default: m.StudentDashboardPage })),
);
const StudentAssessmentDetailPage = lazy(() =>
  import('@/pages/student-assessment-detail').then((m) => ({
    default: m.StudentAssessmentDetailPage,
  })),
);
const AssessmentPage = lazy(() =>
  import('@/pages/assessment').then((m) => ({ default: m.AssessmentPage })),
);
const SubjectCompletePage = lazy(() =>
  import('@/pages/complete').then((m) => ({ default: m.SubjectCompletePage })),
);
const AssessmentCompletePage = lazy(() =>
  import('@/pages/complete').then((m) => ({ default: m.AssessmentCompletePage })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">
      Loading…
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="/login" element={<StudentLoginPage />} />
                <Route path="/student" element={<StudentDashboardPage />} />
                <Route
                  path="/student/assessments/:assessmentId"
                  element={<StudentAssessmentDetailPage />}
                />
                <Route path="/student/assessment/:attemptId" element={<AssessmentPage />} />
                <Route path="/student/subject-complete" element={<SubjectCompletePage />} />
                <Route path="/student/complete" element={<AssessmentCompletePage />} />

                <Route path="*" element={<Navigate to="/login" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
          <Toaster richColors position="top-right" closeButton />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
