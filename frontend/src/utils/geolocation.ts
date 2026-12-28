export type LocationSource = 'gps';

export interface ResolvedDeviceLocation {
  lat: number;
  lng: number;
  source: LocationSource;
}

export class GeolocationResolutionError extends Error {
  readonly code: 'UNSUPPORTED' | 'INSECURE_ORIGIN' | 'PERMISSION_DENIED' | 'UNAVAILABLE';

  constructor(
    message: string,
    code: 'UNSUPPORTED' | 'INSECURE_ORIGIN' | 'PERMISSION_DENIED' | 'UNAVAILABLE' = 'UNAVAILABLE'
  ) {
    super(message);
    this.name = 'GeolocationResolutionError';
    this.code = code;
  }
}

const getPositionAsync = (options: PositionOptions): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });

/**
 * Resolves the user's actual device GPS coordinates via navigator.geolocation.
 * Triggers the browser/OS location prompt when needed and retries once with network-assisted
 * device location if high-accuracy GPS times out. Never substitutes inaccurate remote IP coordinates.
 */
export async function resolveCurrentLocation(): Promise<ResolvedDeviceLocation> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new GeolocationResolutionError(
      'Device GPS is not supported by this browser — click or drag the pin on the map.',
      'UNSUPPORTED'
    );
  }

  const isSecure = typeof window === 'undefined' || window.isSecureContext !== false;
  if (!isSecure) {
    const host = typeof window !== 'undefined' ? window.location.host : 'localhost:5173';
    throw new GeolocationResolutionError(
      `Browser GPS requires HTTPS — open https://${host} and allow Location permission.`,
      'INSECURE_ORIGIN'
    );
  }

  try {
    const pos = await getPositionAsync({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    });
    return {
      lat: Number(pos.coords.latitude.toFixed(6)),
      lng: Number(pos.coords.longitude.toFixed(6)),
      source: 'gps',
    };
  } catch (err: any) {
    if (err?.code === 1) {
      throw new GeolocationResolutionError(
        'Location permission denied — turn on Device Location & allow browser location access, then try again.',
        'PERMISSION_DENIED'
      );
    }

    // Retry once with standard device/Wi-Fi location if high-accuracy satellite lock timed out
    try {
      const fallbackPos = await getPositionAsync({
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 30000,
      });
      return {
        lat: Number(fallbackPos.coords.latitude.toFixed(6)),
        lng: Number(fallbackPos.coords.longitude.toFixed(6)),
        source: 'gps',
      };
    } catch (retryErr: any) {
      if (retryErr?.code === 1) {
        throw new GeolocationResolutionError(
          'Location permission denied — turn on Device Location & allow browser location access, then try again.',
          'PERMISSION_DENIED'
        );
      }
      throw new GeolocationResolutionError(
        'Unable to detect your device location — ensure Device Location / GPS is turned on in your device settings and retry.',
        'UNAVAILABLE'
      );
    }
  }
}
