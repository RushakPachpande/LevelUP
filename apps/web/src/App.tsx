import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import {
  AssessmentCompletePage,
  AssessmentPage,
  StudentDashboardPage,
  StudentLoginPage,
  SubjectCompletePage,
} from './pages/student';
import {
  AdminDashboardPage,
  AdminLayout,
  AdminLoginPage,
  AssessmentsPage,
  AuditPage,
  QuestionsPage,
  ReportsPage,
  SchoolsPage,
  SessionsPage,
  StudentsPage,
} from './pages/admin';

const qc = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<StudentLoginPage />} />
            <Route path="/student" element={<StudentDashboardPage />} />
            <Route path="/student/assessment" element={<AssessmentPage />} />
            <Route path="/student/subject-complete" element={<SubjectCompletePage />} />
            <Route path="/student/complete" element={<AssessmentCompletePage />} />

            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="schools" element={<SchoolsPage />} />
              <Route path="students" element={<StudentsPage />} />
              <Route path="questions" element={<QuestionsPage />} />
              <Route path="assessments" element={<AssessmentsPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="sessions" element={<SessionsPage />} />
              <Route path="audit" element={<AuditPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
