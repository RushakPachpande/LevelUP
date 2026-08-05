import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { api, ApiError, bindAccessToken, setAuthFailureHandler, tryBootstrapSession } from './api';
import { clearQueryCache } from './query-client';

type AuthUser = {
  id: string;
  name: string;
  role: string;
  email?: string;
  registrationId?: string;
  totpEnabled?: boolean;
  schoolId?: string | null;
  avatarUrl?: string | null;
  grade?: { id: string; label: string; level: number };
  school?: { id: string; name: string };
};

type AuthState = {
  token: string | null;
  user: AuthUser | null;
  ready: boolean;
  loginStudent: (
    registrationId: string,
    force?: boolean,
  ) => Promise<{ requiresForce?: boolean; assessmentInProgress?: boolean }>;
  loginAdmin: (
    email: string,
    password: string,
    totpCode?: string,
    options?: { rememberDevice?: boolean; force?: boolean },
  ) => Promise<{ totpRequired?: boolean; requiresForce?: boolean }>;
  logout: () => Promise<void>;
  setSession: (token: string, user: AuthUser) => void;
  updateUser: (patch: Partial<AuthUser>) => void;
};

const AuthContext = createContext<AuthState | null>(null);
const STORAGE_KEY = 'levelup.auth';

function load(): { token: string; user: AuthUser } | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initial = load();
  const [token, setToken] = useState<string | null>(initial?.token ?? null);
  const [user, setUser] = useState<AuthUser | null>(initial?.user ?? null);
  const [ready, setReady] = useState(false);
  const kickedRef = useRef(false);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  useEffect(() => {
    bindAccessToken(
      () => tokenRef.current,
      (next) => {
        tokenRef.current = next;
        setToken(next);
        if (next) {
          const raw = sessionStorage.getItem(STORAGE_KEY);
          if (raw) {
            try {
              const parsed = JSON.parse(raw) as { user: AuthUser };
              sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token: next, user: parsed.user }));
            } catch {
              // ignore
            }
          }
        }
      },
    );
  }, []);

  const setSession = useCallback((nextToken: string, nextUser: AuthUser) => {
    kickedRef.current = false;
    clearQueryCache();
    setToken(nextToken);
    setUser(nextUser);
    tokenRef.current = nextToken;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token: nextToken, user: nextUser }));
  }, []);

  const updateUser = useCallback((patch: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as { token: string; user: AuthUser };
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token: parsed.token, user: next }));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  const clearLocal = useCallback(() => {
    clearQueryCache();
    setToken(null);
    setUser(null);
    tokenRef.current = null;
    sessionStorage.removeItem(STORAGE_KEY);
    // Migrate away from legacy localStorage key
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  // Boot: restore from sessionStorage, or silently refresh via HttpOnly cookie
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (initial?.token && initial.user) {
          if (!cancelled) setReady(true);
          return;
        }
        const boot = await tryBootstrapSession();
        if (cancelled) return;
        if (boot?.token && boot.user) {
          setSession(boot.token, boot.user as AuthUser);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- boot once
  }, []);

  const logout = useCallback(async () => {
    const current = tokenRef.current;
    if (current) {
      try {
        await api('/api/auth/logout', { method: 'POST', token: current, skipAuthRetry: true });
      } catch {
        // best-effort — still clear local session
      }
    }
    clearLocal();
  }, [clearLocal]);

  useEffect(() => {
    setAuthFailureHandler((err) => {
      if (kickedRef.current) return;
      kickedRef.current = true;
      clearLocal();
      toast.error(
        err.code === 'SESSION_KICKED' || err.code === 'REFRESH_REUSE'
          ? err.code === 'REFRESH_REUSE'
            ? 'Signed out — session was compromised. Please sign in again.'
            : 'Signed out — this account was used on another device.'
          : err.message || 'Session expired. Please sign in again.',
      );
    });
    return () => setAuthFailureHandler(null);
  }, [clearLocal]);

  const loginStudent = useCallback(
    async (registrationId: string, force = false) => {
      try {
        const data = await api<{ token: string; user: AuthUser }>('/api/auth/student/login', {
          method: 'POST',
          body: JSON.stringify({ registrationId, force }),
          skipAuthRetry: true,
        });
        setSession(data.token, data.user);
        return {};
      } catch (err) {
        if (
          err instanceof ApiError &&
          (err.code === 'ACTIVE_SESSION' || err.code === 'ACTIVE_ASSESSMENT')
        ) {
          const payload = err.data as { assessmentInProgress?: boolean } | undefined;
          return {
            requiresForce: true,
            assessmentInProgress:
              err.code === 'ACTIVE_ASSESSMENT' || payload?.assessmentInProgress === true,
          };
        }
        throw err;
      }
    },
    [setSession],
  );

  const loginAdmin = useCallback(
    async (
      email: string,
      password: string,
      totpCode?: string,
      options?: { rememberDevice?: boolean; force?: boolean },
    ) => {
      try {
        const data = await api<{ token: string; user: AuthUser }>('/api/auth/admin/login', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            totpCode,
            rememberDevice: options?.rememberDevice ?? false,
            force: options?.force ?? false,
          }),
          skipAuthRetry: true,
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
    () => ({ token, user, ready, loginStudent, loginAdmin, logout, setSession, updateUser }),
    [token, user, ready, loginStudent, loginAdmin, logout, setSession, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside provider');
  return ctx;
}
