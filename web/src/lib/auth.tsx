import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError } from './api';

type AuthUser = {
  id: string;
  name: string;
  role: string;
  email?: string;
  registrationId?: string;
  totpEnabled?: boolean;
  schoolId?: string | null;
  grade?: { id: string; label: string; level: number };
  school?: { id: string; name: string };
};

type AuthState = {
  token: string | null;
  user: AuthUser | null;
  loginStudent: (registrationId: string, force?: boolean) => Promise<{ requiresForce?: boolean }>;
  loginAdmin: (email: string, password: string, totpCode?: string, force?: boolean) => Promise<{ requiresForce?: boolean; totpRequired?: boolean }>;
  logout: () => void;
  setSession: (token: string, user: AuthUser) => void;
};

const AuthContext = createContext<AuthState | null>(null);
const STORAGE_KEY = 'levelup.auth';

function load(): { token: string; user: AuthUser } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initial = load();
  const [token, setToken] = useState<string | null>(initial?.token ?? null);
  const [user, setUser] = useState<AuthUser | null>(initial?.user ?? null);

  const setSession = useCallback((nextToken: string, nextUser: AuthUser) => {
    setToken(nextToken);
    setUser(nextUser);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: nextToken, user: nextUser }));
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const loginStudent = useCallback(
    async (registrationId: string, force = false) => {
      try {
        const data = await api<{ token: string; user: AuthUser }>('/api/auth/student/login', {
          method: 'POST',
          body: JSON.stringify({ registrationId, force }),
        });
        setSession(data.token, data.user);
        return {};
      } catch (err) {
        if (err instanceof ApiError && err.code === 'ACTIVE_SESSION') {
          return { requiresForce: true };
        }
        throw err;
      }
    },
    [setSession],
  );

  const loginAdmin = useCallback(
    async (email: string, password: string, totpCode?: string, force = false) => {
      try {
        const data = await api<{ token: string; user: AuthUser }>('/api/auth/admin/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, totpCode, force }),
        });
        setSession(data.token, data.user);
        return {};
      } catch (err) {
        if (err instanceof ApiError && err.code === 'TOTP_REQUIRED') {
          return { totpRequired: true };
        }
        if (err instanceof ApiError && err.code === 'ACTIVE_SESSION') {
          return { requiresForce: true };
        }
        throw err;
      }
    },
    [setSession],
  );

  const value = useMemo(
    () => ({ token, user, loginStudent, loginAdmin, logout, setSession }),
    [token, user, loginStudent, loginAdmin, logout, setSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside provider');
  return ctx;
}
