const API_URL = import.meta.env.VITE_API_URL || '';

/** Isolates refresh cookies / bootstrap from the student app on shared localhost. */
export const AUTH_AUDIENCE = 'admin' as const;

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;

  constructor(status: number, message: string, code?: string, data?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

type AuthFailureHandler = (err: ApiError) => void;
let authFailureHandler: AuthFailureHandler | null = null;

/** Called when an authenticated request gets 401 after refresh fails. */
export function setAuthFailureHandler(handler: AuthFailureHandler | null) {
  authFailureHandler = handler;
}

function notifyAuthFailure(err: ApiError, hadToken: boolean) {
  if (hadToken && err.status === 401 && authFailureHandler) {
    authFailureHandler(err);
  }
}

type AccessTokenGetter = () => string | null;
type AccessTokenSetter = (token: string | null) => void;

let getAccessToken: AccessTokenGetter = () => null;
let setAccessToken: AccessTokenSetter = () => undefined;
let refreshPromise: Promise<string | null> | null = null;
let bootstrapPromise: Promise<{ token: string; user: unknown } | null> | null = null;

export function bindAccessToken(
  getter: AccessTokenGetter,
  setter: AccessTokenSetter,
) {
  getAccessToken = getter;
  setAccessToken = setter;
}

async function postRefresh(): Promise<Response> {
  return fetch(`${API_URL}/api/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audience: AUTH_AUDIENCE }),
  });
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await postRefresh();
      if (res.status === 204 || !res.ok) return null;
      const data = (await res.json()) as { token?: string };
      if (data.token) {
        setAccessToken(data.token);
        return data.token;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

/** Try refresh on boot when sessionStorage is empty but refresh cookie may exist. */
export async function tryBootstrapSession(): Promise<{ token: string; user: unknown } | null> {
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = (async () => {
    try {
      const res = await postRefresh();
      // 204 = no cookie / anonymous — expected on a fresh visit.
      if (res.status === 204 || !res.ok) return null;
      const data = (await res.json()) as { token?: string; user?: { role?: string } };
      if (data.token && data.user && (data.user.role === 'admin' || data.user.role === 'master')) {
        return { token: data.token, user: data.user };
      }
      return null;
    } catch {
      return null;
    } finally {
      bootstrapPromise = null;
    }
  })();
  return bootstrapPromise;
}

export async function api<T>(
  path: string,
  options: RequestInit & { token?: string | null; skipAuthRetry?: boolean } = {},
): Promise<T> {
  const { token, headers, skipAuthRetry, ...rest } = options;
  const bearer = token ?? getAccessToken();

  const doFetch = (access: string | null | undefined) =>
    fetch(`${API_URL}${path}`, {
      ...rest,
      credentials: 'include',
      headers: {
        ...(rest.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
        ...headers,
      },
    });

  let res = await doFetch(bearer);

  if (res.status === 401 && !skipAuthRetry && path !== '/api/auth/refresh' && path !== '/api/auth/admin/login') {
    const next = await refreshAccessToken();
    if (next) {
      res = await doFetch(next);
    }
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      const err = new ApiError(res.status, data.error || 'Request failed', data.code, data);
      if (res.status === 401 && path !== '/api/auth/admin/login') {
        notifyAuthFailure(err, !!bearer);
      }
      throw err;
    }
    return data as T;
  }

  if (!res.ok) {
    const err = new ApiError(res.status, 'Request failed');
    if (res.status === 401) notifyAuthFailure(err, !!bearer);
    throw err;
  }
  return (await res.blob()) as T;
}

export function assetUrl(path?: string | null) {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `${API_URL}${path}`;
}

export { API_URL };
