import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { api, getJwtRemainingMs, refreshAccessToken } from '../services/api';

const makeJwt = (expOffsetSec: number): string => {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + expOffsetSec;
  const payload = btoa(JSON.stringify({ token_type: 'access', userId: 'u-1', exp }));
  return `${header}.${payload}.sig`;
};

describe('Auth Token Single-Flight Refresh & Session Stability', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes JWT remaining lifetime safely and returns null for non-JWT tokens', () => {
    expect(getJwtRemainingMs('test-token')).toBeNull();
    expect(getJwtRemainingMs(null)).toBeNull();
    const rem = getJwtRemainingMs(makeJwt(600));
    expect(rem).not.toBeNull();
    expect(rem!).toBeGreaterThan(550_000);
    expect(rem!).toBeLessThanOrEqual(605_000);
  });

  it('does not silently revive sessions when no active token exists in sessionStorage', async () => {
    const postSpy = vi.spyOn(axios, 'post');
    const result = await refreshAccessToken();
    expect(result).toBeNull();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('shares a single /auth/refresh call across concurrent 401 responses and keeps user logged in', async () => {
    sessionStorage.setItem('voltfix_token', makeJwt(-30));
    sessionStorage.setItem('voltfix_user', JSON.stringify({ id: 'u-1', role: 'ADMIN' }));

    const logoutListener = vi.fn();
    window.addEventListener('voltfix_auth_logout', logoutListener);

    const postSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { success: true, data: { accessToken: 'fresh-jwt-token' } },
    } as any);

    const origAdapter = api.defaults.adapter;
    api.defaults.adapter = async (config: any) => {
      const auth = config.headers?.get?.('Authorization') || config.headers?.Authorization;
      if (auth === 'Bearer fresh-jwt-token') {
        return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
      }
      const err: any = new Error('Unauthorized');
      err.response = { status: 401, data: {} };
      err.config = config;
      throw err;
    };

    try {
      const [r1, r2, r3] = await Promise.all([
        api.get('/admin/analytics'),
        api.get('/admin/commissions'),
        api.get('/auth/me'),
      ]);

      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(postSpy).toHaveBeenCalledWith(
        '/api/auth/refresh',
        { role: 'ADMIN' },
        expect.objectContaining({ withCredentials: true })
      );
      expect(r1.data.ok).toBe(true);
      expect(r2.data.ok).toBe(true);
      expect(r3.data.ok).toBe(true);
      expect(sessionStorage.getItem('voltfix_token')).toBe('fresh-jwt-token');
      expect(logoutListener).not.toHaveBeenCalled();
    } finally {
      api.defaults.adapter = origAdapter;
      window.removeEventListener('voltfix_auth_logout', logoutListener);
    }
  });

  it('keeps active session intact on transient network failure during refresh', async () => {
    sessionStorage.setItem('voltfix_token', makeJwt(-30));
    sessionStorage.setItem('voltfix_user', JSON.stringify({ id: 'u-2', role: 'CUSTOMER' }));

    const logoutListener = vi.fn();
    window.addEventListener('voltfix_auth_logout', logoutListener);

    vi.spyOn(axios, 'post').mockRejectedValueOnce(new Error('Network Error'));

    const next = await refreshAccessToken();
    expect(next).toBeNull();
    expect(sessionStorage.getItem('voltfix_token')).not.toBeNull();
    expect(logoutListener).not.toHaveBeenCalled();

    window.removeEventListener('voltfix_auth_logout', logoutListener);
  });

  it('clears session and fires logout event only when refresh itself is explicitly rejected with 401', async () => {
    sessionStorage.setItem('voltfix_token', makeJwt(-30));
    sessionStorage.setItem('voltfix_user', JSON.stringify({ id: 'u-3', role: 'SERVICE_PROVIDER' }));

    const logoutListener = vi.fn();
    window.addEventListener('voltfix_auth_logout', logoutListener);

    vi.spyOn(axios, 'post').mockRejectedValueOnce({ response: { status: 401 } });

    const next = await refreshAccessToken();
    expect(next).toBeNull();
    expect(sessionStorage.getItem('voltfix_token')).toBeNull();
    expect(logoutListener).toHaveBeenCalledTimes(1);

    window.removeEventListener('voltfix_auth_logout', logoutListener);
  });
});
