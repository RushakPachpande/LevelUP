import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/lib/auth';
import { queryClient } from '@/lib/query-client';
import { ThemeProvider } from '@/lib/theme';
import { StudentLoginPage } from '@/pages/student-login';
import { AdminLoginPage } from '@/pages/admin-login';
import { StudentDashboardPage } from '@/pages/student-dashboard';
import { StudentAssessmentDetailPage } from '@/pages/student-assessment-detail';
import { AssessmentPage } from '@/pages/assessment';
import { AssessmentCompletePage, SubjectCompletePage } from '@/pages/complete';
import { AdminLayout } from '@/pages/admin/layout';
import { AdminDashboardPage } from '@/pages/admin/dashboard';
import { StudentsPage } from '@/pages/admin/students';
import { QuestionsPage } from '@/pages/admin/questions';
import { AssessmentsPage } from '@/pages/admin/assessments';
import { AssessmentDetailPage } from '@/pages/admin/assessment-detail';
import { ReportsPage } from '@/pages/admin/reports';
import { SettingsPage } from '@/pages/admin/settings';
import { UsersPage } from '@/pages/admin/users';

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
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
          </BrowserRouter>
          <Toaster richColors position="top-right" closeButton />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
