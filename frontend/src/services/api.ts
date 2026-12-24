import axios from 'axios';

export const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Enables sending and receiving HttpOnly cookies
  headers: {
    'Content-Type': 'application/json',
  },
});

const shouldSkipAuthRefresh = (url?: string): boolean => {
  const normalized = String(url || '').toLowerCase();
  return [
    '/auth/login',
    '/auth/register',
    '/auth/refresh',
    '/auth/logout',
    '/auth/forgot-password',
    '/auth/reset-password',
  ].some((path) => normalized.includes(path));
};

const getStoredUserRole = (): string | undefined => {
  try {
    const raw = sessionStorage.getItem('voltfix_user');
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.role !== 'string') return undefined;
    return parsed.role === 'ELECTRICIAN' ? 'SERVICE_PROVIDER' : parsed.role;
  } catch {
    return undefined;
  }
};

export const clearAuthSession = (): void => {
  sessionStorage.removeItem('voltfix_token');
  sessionStorage.removeItem('voltfix_user');
  localStorage.removeItem('voltfix_token');
  localStorage.removeItem('voltfix_user');
  window.dispatchEvent(new Event('voltfix_auth_logout'));
};

/**
 * Decode JWT exp timestamp locally (no signature verification) to return ms remaining until expiry.
 * Returns null for missing or non-JWT test tokens.
 */
export const getJwtRemainingMs = (token: string | null): number | null => {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? b64 : `${b64}${'='.repeat(4 - (b64.length % 4))}`;
    const payload = JSON.parse(atob(pad));
    if (typeof payload.exp !== 'number') return null;
    return payload.exp * 1000 - Date.now();
  } catch {
    return null;
  }
};

let refreshInFlight: Promise<string | null> | null = null;

/**
 * Single-flight refresh of the active tab's access token using its role-scoped HttpOnly cookie.
 * Concurrent 401 callers await the same promise so refresh token rotation never collides.
 */
export const refreshAccessToken = (): Promise<string | null> => {
  if (!sessionStorage.getItem('voltfix_token')) {
    return Promise.resolve(null);
  }
  if (refreshInFlight) {
    return refreshInFlight;
  }

  const role = getStoredUserRole();
  refreshInFlight = axios
    .post(
      `${API_BASE_URL}/auth/refresh`,
      role ? { role } : {},
      {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json',
          ...(role ? { 'X-VoltFix-Role': role } : {}),
        },
      }
    )
    .then((res) => {
      const nextToken: string | undefined = res.data?.data?.accessToken;
      if (!nextToken || !sessionStorage.getItem('voltfix_token')) {
        return null;
      }
      sessionStorage.setItem('voltfix_token', nextToken);
      window.dispatchEvent(new CustomEvent('voltfix_token_refreshed', { detail: { accessToken: nextToken } }));
      return nextToken;
    })
    .catch((err: any) => {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        clearAuthSession();
      }
      // Keep active session on transient network or 5xx backend restart errors
      return null;
    })
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
};

const setAuthHeader = (config: any, token: string): void => {
  if (!config.headers) {
    config.headers = {};
  }
  if (typeof config.headers.set === 'function') {
    config.headers.set('Authorization', `Bearer ${token}`);
  } else {
    config.headers.Authorization = `Bearer ${token}`;
  }
};

// Request interceptor: attach access token ONLY from active sessionStorage
api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('voltfix_token');
    if (token && config.headers) {
      setAuthHeader(config, token);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: refresh expired access tokens silently via single-flight queue before logging out
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    const originalRequest = (error.config || {}) as any;

    if (
      status === 401 &&
      sessionStorage.getItem('voltfix_token') &&
      !shouldSkipAuthRefresh(originalRequest.url)
    ) {
      if (!originalRequest._retry) {
        originalRequest._retry = true;
        const nextToken = await refreshAccessToken();
        if (nextToken) {
          setAuthHeader(originalRequest, nextToken);
          return api(originalRequest);
        }
        return Promise.reject(error);
      }
      clearAuthSession();
    }

    return Promise.reject(error);
  }
);
