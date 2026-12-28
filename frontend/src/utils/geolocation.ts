export type LocationSource = 'gps' | 'network';

export interface ResolvedDeviceLocation {
  lat: number;
  lng: number;
  source: LocationSource;
  city?: string;
  insecureContext?: boolean;
}

export class GeolocationResolutionError extends Error {
  readonly insecureContext: boolean;

  constructor(message: string, insecureContext = false) {
    super(message);
    this.name = 'GeolocationResolutionError';
    this.insecureContext = insecureContext;
  }
}

const isValidCoordinatePair = (lat: unknown, lng: unknown): boolean => {
  const numLat = typeof lat === 'number' ? lat : Number(lat);
  const numLng = typeof lng === 'number' ? lng : Number(lng);
  return (
    Number.isFinite(numLat) &&
    Number.isFinite(numLng) &&
    numLat >= -90 &&
    numLat <= 90 &&
    numLng >= -180 &&
    numLng <= 180 &&
    !(numLat === 0 && numLng === 0)
  );
};

const getPositionAsync = (options: PositionOptions): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });

const fetchJsonWithTimeout = async (url: string, timeoutMs = 4000): Promise<any> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
};

const resolveNetworkLocation = async (insecureContext: boolean): Promise<ResolvedDeviceLocation | null> => {
  if (typeof fetch !== 'function') {
    return null;
  }

  const providers: Array<{ url: string; parse: (data: any) => { lat: number; lng: number; city?: string } | null }> = [
    {
      url: 'https://ipwho.is/',
      parse: (data) => {
        if (data?.success === false || !isValidCoordinatePair(data?.latitude, data?.longitude)) {
          return null;
        }
        return {
          lat: Number(Number(data.latitude).toFixed(6)),
          lng: Number(Number(data.longitude).toFixed(6)),
          city: typeof data?.city === 'string' ? data.city : undefined,
        };
      },
    },
    {
      url: 'https://get.geojs.io/v1/ip/geo.json',
      parse: (data) => {
        if (!isValidCoordinatePair(data?.latitude, data?.longitude)) {
          return null;
        }
        return {
          lat: Number(Number(data.latitude).toFixed(6)),
          lng: Number(Number(data.longitude).toFixed(6)),
          city: typeof data?.city === 'string' ? data.city : undefined,
        };
      },
    },
  ];

  for (const provider of providers) {
    try {
      const data = await fetchJsonWithTimeout(provider.url);
      const parsed = provider.parse(data);
      if (parsed) {
        return {
          lat: parsed.lat,
          lng: parsed.lng,
          city: parsed.city,
          source: 'network',
          insecureContext,
        };
      }
    } catch {
      // Try next fallback provider
    }
  }

  return null;
};

/**
 * Resolves device coordinates using high-accuracy GPS, low-accuracy browser geolocation,
 * and HTTPS IP-geolocation fallback when browser GPS is unavailable or blocked on non-HTTPS LAN origins.
 */
export async function resolveCurrentLocation(): Promise<ResolvedDeviceLocation> {
  const isSecure = typeof window === 'undefined' || window.isSecureContext !== false;
  const hasGeoApi = typeof navigator !== 'undefined' && Boolean(navigator.geolocation);

  if (hasGeoApi && isSecure) {
    try {
      const pos = await getPositionAsync({
        enableHighAccuracy: true,
        timeout: 6000,
        maximumAge: 60000,
      });
      return {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        source: 'gps',
      };
    } catch (err: any) {
      if (err?.code !== 1) {
        try {
          const fallbackPos = await getPositionAsync({
            enableHighAccuracy: false,
            timeout: 8000,
            maximumAge: 300000,
          });
          return {
            lat: Number(fallbackPos.coords.latitude.toFixed(6)),
            lng: Number(fallbackPos.coords.longitude.toFixed(6)),
            source: 'gps',
          };
        } catch {
          // Fall through to network location fallback
        }
      }
    }
  }

  const networkLocation = await resolveNetworkLocation(!isSecure);
  if (networkLocation) {
    return networkLocation;
  }

  throw new GeolocationResolutionError(
    !isSecure
      ? 'Browser GPS is blocked on non-HTTPS LAN connections and network fallback failed.'
      : 'Unable to detect device GPS location.',
    !isSecure
  );
}
