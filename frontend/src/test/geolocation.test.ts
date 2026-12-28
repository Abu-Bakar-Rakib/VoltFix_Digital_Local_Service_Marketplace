import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resolveCurrentLocation, GeolocationResolutionError } from '../utils/geolocation';

describe('resolveCurrentLocation', () => {
  const originalGeolocation = navigator.geolocation;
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
    vi.restoreAllMocks();
  });

  it('returns exact GPS coordinates when high-accuracy geolocation succeeds', async () => {
    const getCurrentPosition = vi.fn(
      (success: PositionCallback, _error?: PositionErrorCallback | null, _options?: PositionOptions) => {
        success({ coords: { latitude: 23.810312, longitude: 90.412519 } } as GeolocationPosition);
      }
    );
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });

    const result = await resolveCurrentLocation();
    expect(result).toEqual({ lat: 23.810312, lng: 90.412519, source: 'gps' });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({ enableHighAccuracy: true, maximumAge: 0 });
  });

  it('retries with Wi-Fi/device positioning when high-accuracy times out', async () => {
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

  it('throws clear HTTPS guidance on non-HTTPS origins instead of wrong IP fallback', async () => {
    Object.defineProperty(window, 'isSecureContext', {
      value: false,
      configurable: true,
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: vi.fn() },
      configurable: true,
    });

    await expect(resolveCurrentLocation()).rejects.toMatchObject({
      name: 'GeolocationResolutionError',
      code: 'INSECURE_ORIGIN',
    });
  });

  it('throws PERMISSION_DENIED error when user/device blocks location', async () => {
    const getCurrentPosition = vi.fn((_success, error) => {
      error({ code: 1, message: 'Permission denied' } as GeolocationPositionError);
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });

    let caught: any;
    try {
      await resolveCurrentLocation();
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(GeolocationResolutionError);
    expect(caught.code).toBe('PERMISSION_DENIED');
  });
});
