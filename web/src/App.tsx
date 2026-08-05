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
const AdminLoginPage = lazy(() =>
  import('@/pages/admin-login').then((m) => ({ default: m.AdminLoginPage })),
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
const AdminLayout = lazy(() =>
  import('@/pages/admin/layout').then((m) => ({ default: m.AdminLayout })),
);
const AdminDashboardPage = lazy(() =>
  import('@/pages/admin/dashboard').then((m) => ({ default: m.AdminDashboardPage })),
);
const StudentsPage = lazy(() =>
  import('@/pages/admin/students').then((m) => ({ default: m.StudentsPage })),
);
const QuestionsPage = lazy(() =>
  import('@/pages/admin/questions').then((m) => ({ default: m.QuestionsPage })),
);
const AssessmentsPage = lazy(() =>
  import('@/pages/admin/assessments').then((m) => ({ default: m.AssessmentsPage })),
);
const AssessmentDetailPage = lazy(() =>
  import('@/pages/admin/assessment-detail').then((m) => ({ default: m.AssessmentDetailPage })),
);
const ReportsPage = lazy(() =>
  import('@/pages/admin/reports').then((m) => ({ default: m.ReportsPage })),
);
const SettingsPage = lazy(() =>
  import('@/pages/admin/settings').then((m) => ({ default: m.SettingsPage })),
);
const UsersPage = lazy(() =>
  import('@/pages/admin/users').then((m) => ({ default: m.UsersPage })),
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

                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="students" element={<StudentsPage />} />
                  <Route path="questions" element={<Navigate to="/admin/assessments" replace />} />
                  <Route path="assessments" element={<AssessmentsPage />} />
                  <Route path="assessments/:assessmentId" element={<AssessmentDetailPage />} />
                  <Route
                    path="assessments/:assessmentId/rounds/:subjectId/questions"
                    element={<QuestionsPage />}
                  />
                  <Route path="users" element={<UsersPage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>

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
