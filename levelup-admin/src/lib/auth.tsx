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
  role: 'admin' | 'master' | string;
  email?: string;
  totpEnabled?: boolean;
  schoolId?: string | null;
  avatarUrl?: string | null;
};

type AuthState = {
  token: string | null;
  user: AuthUser | null;
  ready: boolean;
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
const STORAGE_KEY = 'levelup.auth.admin';

function sessionEndedMessage(err: ApiError): string {
  switch (err.code) {
    case 'REFRESH_REUSE':
      return 'Signed out — session was compromised. Please sign in again.';
    case 'SESSION_KICKED':
      return 'Signed out — this account was used on another device.';
    case 'SESSION_REVOKED':
      return 'Signed out — this session was ended. Please sign in again.';
    case 'SESSION_EXPIRED':
      return 'Session expired. Please sign in again.';
    default:
      return err.message || 'Session expired. Please sign in again.';
  }
}

function load(): { token: string; user: AuthUser } | null {
  try {
    // Migrate away from the pre-split shared key.
    localStorage.removeItem('levelup.auth');
    sessionStorage.removeItem('levelup.auth');
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token: string; user: AuthUser };
    if (!parsed?.token || !parsed?.user || parsed.user.role === 'student') {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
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
      toast.error(sessionEndedMessage(err));
    });
    return () => setAuthFailureHandler(null);
  }, [clearLocal]);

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
    () => ({ token, user, ready, loginAdmin, logout, setSession, updateUser }),
    [token, user, ready, loginAdmin, logout, setSession, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside provider');
  return ctx;
}
