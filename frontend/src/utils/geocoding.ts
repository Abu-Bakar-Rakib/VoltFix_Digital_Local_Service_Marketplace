export interface ResolvedAddress {
  street: string;
  city?: string;
}

interface NominatimAddress {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  footway?: string;
  residential?: string;
  path?: string;
  amenity?: string;
  building?: string;
  shop?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  village?: string;
  town?: string;
  city?: string;
  municipality?: string;
  state_district?: string;
  county?: string;
}

interface NominatimResponse {
  display_name?: string;
  address?: NominatimAddress;
}

/**
 * Formats a Nominatim reverse-geocoding response into concise street and city values.
 */
export function formatNominatimAddress(
  data: NominatimResponse | null | undefined,
  fallbackLabel?: string
): ResolvedAddress | null {
  if (!data) {
    return fallbackLabel ? { street: fallbackLabel } : null;
  }

  const addr = data.address || {};
  const city =
    addr.city ||
    addr.town ||
    addr.municipality ||
    addr.state_district?.replace(/\s+District$/i, '').trim() ||
    addr.county ||
    undefined;

  const primaryRoad = addr.road || addr.pedestrian || addr.residential || addr.footway || addr.path;
  const buildingOrVenue = addr.building || addr.amenity || addr.shop;
  const roadWithHouse = [addr.house_number, primaryRoad].filter(Boolean).join(' ').trim();
  const area = addr.neighbourhood || addr.quarter || addr.suburb || addr.village;

  const rawParts = [
    roadWithHouse || buildingOrVenue,
    area && area !== city ? area : undefined,
  ].filter((part): part is string => Boolean(part && part.trim()));

  const uniqueParts: string[] = [];
  for (const part of rawParts) {
    if (!uniqueParts.some((existing) => existing.toLowerCase() === part.toLowerCase())) {
      uniqueParts.push(part);
    }
  }

  let street = uniqueParts.join(', ').trim();

  if (!street && data.display_name) {
    street = data.display_name
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(', ');
  }

  if (!street && fallbackLabel) {
    street = fallbackLabel;
  }

  if (!street) return null;
  return { street, city };
}

/**
 * Reverse-geocodes coordinates using OpenStreetMap Nominatim.
 * Falls back cleanly to a readable preset label or coordinate label if offline.
 */
export async function reverseGeocodeLocation(
  lat: number,
  lng: number,
  fallbackLabel?: string
): Promise<ResolvedAddress> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&accept-language=en`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (res.ok) {
      const json = (await res.json()) as NominatimResponse;
      const formatted = formatNominatimAddress(json, fallbackLabel);
      if (formatted) return formatted;
    }
  } catch {
    // Fall back gracefully when offline or rate-limited
  } finally {
    clearTimeout(timeout);
  }

  if (fallbackLabel) {
    return { street: fallbackLabel };
  }
  return { street: `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})` };
}
