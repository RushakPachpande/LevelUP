const API_BASE = import.meta.env.VITE_API_URL || '/api';

type RequestOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
  formData?: FormData;
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined && !opts.formData) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method || (opts.body || opts.formData ? 'POST' : 'GET'),
    headers,
    body: opts.formData
      ? opts.formData
      : opts.body !== undefined
        ? JSON.stringify(opts.body)
        : undefined,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = 'Request failed';
    try {
      const data = await res.json();
      message = data.message || (Array.isArray(data.message) ? data.message.join(', ') : message);
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, typeof message === 'string' ? message : 'Request failed');
  }

  if (res.status === 204) return undefined as T;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) return res.json();
  return res as unknown as T;
}

export function downloadUrl(path: string, token: string) {
  return fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}
