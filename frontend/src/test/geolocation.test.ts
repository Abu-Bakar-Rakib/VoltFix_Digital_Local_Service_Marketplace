import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resolveCurrentLocation, GeolocationResolutionError } from '../utils/geolocation';

describe('resolveCurrentLocation', () => {
  const originalGeolocation = navigator.geolocation;
  const originalFetch = globalThis.fetch;
  const originalIsSecureContext = window.isSecureContext;

  beforeEach(() => {
    Object.defineProperty(window, 'isSecureContext', {
      value: true,
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: originalGeolocation,
      configurable: true,
    });
    Object.defineProperty(window, 'isSecureContext', {
      value: originalIsSecureContext,
      configurable: true,
    });
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('returns exact GPS coordinates when high-accuracy geolocation succeeds', async () => {
    const getCurrentPosition = vi.fn((success) => {
      success({ coords: { latitude: 23.810312, longitude: 90.412519 } } as GeolocationPosition);
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });

    const result = await resolveCurrentLocation();
    expect(result).toEqual({ lat: 23.810312, lng: 90.412519, source: 'gps' });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('retries with low-accuracy GPS when high-accuracy times out', async () => {
    const getCurrentPosition = vi
      .fn()
      .mockImplementationOnce((_success, error) => {
        error({ code: 3, message: 'Timeout' } as GeolocationPositionError);
      })
      .mockImplementationOnce((success) => {
        success({ coords: { latitude: 23.7805, longitude: 90.4071 } } as GeolocationPosition);
      });

    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });

    const result = await resolveCurrentLocation();
    expect(result).toEqual({ lat: 23.7805, lng: 90.4071, source: 'gps' });
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({ enableHighAccuracy: true });
    expect(getCurrentPosition.mock.calls[1][2]).toMatchObject({ enableHighAccuracy: false });
  });

  it('falls back to network IP geolocation when accessed over non-HTTPS LAN (isSecureContext = false)', async () => {
    Object.defineProperty(window, 'isSecureContext', {
      value: false,
      configurable: true,
    });
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, latitude: 23.7104326, longitude: 90.4074407, city: 'Dhaka' }),
    } as any);

    const result = await resolveCurrentLocation();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(result).toEqual({
      lat: 23.710433,
      lng: 90.407441,
      city: 'Dhaka',
      source: 'network',
      insecureContext: true,
    });
  });

  it('throws GeolocationResolutionError when both browser GPS and network fallback fail', async () => {
    Object.defineProperty(window, 'isSecureContext', {
      value: false,
      configurable: true,
    });
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network offline'));

    await expect(resolveCurrentLocation()).rejects.toBeInstanceOf(GeolocationResolutionError);
  });
});
