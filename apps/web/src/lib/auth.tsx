import { createContext, useContext, useMemo, useState, useCallback, type ReactNode } from 'react';

type AdminUser = {
  id: string;
  email: string;
  name: string;
  role: 'platform_admin' | 'school_admin';
  schoolId?: string | null;
};

type StudentUser = {
  id: string;
  name: string;
  registrationId: string;
  grade: number;
  schoolId: string;
  schoolName: string;
  schoolCode: string;
};

type AuthState = {
  adminToken: string | null;
  studentToken: string | null;
  admin: AdminUser | null;
  student: StudentUser | null;
  setAdminSession: (token: string, user: AdminUser) => void;
  setStudentSession: (token: string, user: StudentUser) => void;
  logoutAdmin: () => void;
  logoutStudent: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

const ADMIN_KEY = 'levelup_admin';
const STUDENT_KEY = 'levelup_student';

function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [adminStore, setAdminStore] = useState(() =>
    load<{ token: string; user: AdminUser }>(ADMIN_KEY),
  );
  const [studentStore, setStudentStore] = useState(() =>
    load<{ token: string; user: StudentUser }>(STUDENT_KEY),
  );

  const setAdminSession = useCallback((token: string, user: AdminUser) => {
    const next = { token, user };
    localStorage.setItem(ADMIN_KEY, JSON.stringify(next));
    setAdminStore(next);
  }, []);

  const setStudentSession = useCallback((token: string, user: StudentUser) => {
    const next = { token, user };
    localStorage.setItem(STUDENT_KEY, JSON.stringify(next));
    setStudentStore(next);
  }, []);

  const logoutAdmin = useCallback(() => {
    localStorage.removeItem(ADMIN_KEY);
    setAdminStore(null);
  }, []);

  const logoutStudent = useCallback(() => {
    localStorage.removeItem(STUDENT_KEY);
    setStudentStore(null);
  }, []);

  const value = useMemo(
    () => ({
      adminToken: adminStore?.token ?? null,
      studentToken: studentStore?.token ?? null,
      admin: adminStore?.user ?? null,
      student: studentStore?.user ?? null,
      setAdminSession,
      setStudentSession,
      logoutAdmin,
      logoutStudent,
    }),
    [adminStore, studentStore, setAdminSession, setStudentSession, logoutAdmin, logoutStudent],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside provider');
  return ctx;
}
