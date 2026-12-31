const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  inMemoryCsrfToken = token;
}

function readCsrfCookie(): string | null {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  const match = document.cookie.match(/(?:^|;\s*)tzp_csrf_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(status: number, message: string, code = 'API_ERROR', details?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  error?: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiEnvelope<T>> {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const method = (options.method || 'GET').toUpperCase();
  const isFormData = options.body instanceof FormData;

  const headers = new Headers(options.headers);
  if (!isFormData && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = readCsrfCookie();
    if (csrf) headers.set('X-CSRF-Token', csrf);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      method,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(0, 'Backend API सर्वर से कनेक्ट नहीं हो पा रहा है।', 'NETWORK_ERROR');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!response.ok) {
      throw new ApiError(response.status, `Request failed (${response.status})`, 'HTTP_ERROR');
    }
    return { success: true, data: null as T };
  }

  const payload = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !payload.success) {
    throw new ApiError(
      response.status,
      payload.error?.message || 'An unexpected error occurred.',
      payload.error?.code || 'API_ERROR',
      payload.error?.details
    );
  }

  return payload;
}

export function getApiBaseUrl(): string {
  return API_BASE;
}

export function formatApiError(err: unknown, fallback = 'An unexpected error occurred.'): string {
  if (err instanceof ApiError && err.details) {
    const parts = Object.entries(err.details)
      .map(([field, msgs]) => `${field}: ${(msgs ?? []).join(', ')}`)
      .filter(Boolean);
    if (parts.length > 0) {
      return parts.join(' | ');
    }
  }
  return err instanceof Error ? err.message : fallback;
}
