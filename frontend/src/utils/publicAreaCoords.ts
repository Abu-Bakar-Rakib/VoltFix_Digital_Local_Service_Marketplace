import { ElectricianProfile } from '../types';

const DHAKA_AREA_COORDS: Array<{ keywords: string[]; coords: [number, number] }> = [
  { keywords: ['banani'], coords: [23.7937, 90.4066] },
  { keywords: ['gulshan 1', 'gulshan-1'], coords: [23.7808, 90.4167] },
  { keywords: ['gulshan 2', 'gulshan-2', 'gulshan'], coords: [23.7925, 90.4078] },
  { keywords: ['dhanmondi'], coords: [23.7461, 90.3742] },
  { keywords: ['uttara'], coords: [23.8759, 90.3795] },
  { keywords: ['mirpur 10', 'mirpur-10'], coords: [23.8069, 90.3687] },
  { keywords: ['mirpur 12', 'mirpur-12'], coords: [23.8283, 90.3641] },
  { keywords: ['mirpur 1', 'mirpur-1'], coords: [23.7956, 90.3537] },
  { keywords: ['mirpur'], coords: [23.8223, 90.3654] },
  { keywords: ['mohammadpur'], coords: [23.7662, 90.3589] },
  { keywords: ['motijheel'], coords: [23.733, 90.4172] },
  { keywords: ['badda'], coords: [23.7805, 90.4267] },
  { keywords: ['bashundhara'], coords: [23.8191, 90.4526] },
  { keywords: ['baridhara'], coords: [23.8004, 90.4225] },
  { keywords: ['rampura'], coords: [23.7618, 90.4207] },
  { keywords: ['khilgaon'], coords: [23.7512, 90.4357] },
  { keywords: ['jatrabari'], coords: [23.7104, 90.4349] },
  { keywords: ['tejgaon'], coords: [23.7598, 90.3913] },
  { keywords: ['farmgate'], coords: [23.7561, 90.3872] },
  { keywords: ['panthapath'], coords: [23.7518, 90.386] },
  { keywords: ['mohakhali'], coords: [23.7776, 90.4054] },
  { keywords: ['lalmatia'], coords: [23.7568, 90.3694] },
  { keywords: ['niketan'], coords: [23.7764, 90.4119] },
  { keywords: ['aftabnagar'], coords: [23.7654, 90.4408] },
  { keywords: ['chittagong', 'chattogram'], coords: [22.3569, 91.7832] },
  { keywords: ['sylhet'], coords: [24.8949, 91.8687] },
];

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const BD_AREA_OPTIONS: Array<{ label: string; district: string; coords: [number, number] }> = [
  { label: 'Mirpur 10', district: 'Dhaka', coords: [23.8069, 90.3687] },
  { label: 'Mirpur 12', district: 'Dhaka', coords: [23.8283, 90.3641] },
  { label: 'Mirpur 1', district: 'Dhaka', coords: [23.7956, 90.3537] },
  { label: 'Dhanmondi', district: 'Dhaka', coords: [23.7461, 90.3742] },
  { label: 'Uttara', district: 'Dhaka', coords: [23.8759, 90.3795] },
  { label: 'Gulshan 1', district: 'Dhaka', coords: [23.7808, 90.4167] },
  { label: 'Gulshan 2', district: 'Dhaka', coords: [23.7925, 90.4078] },
  { label: 'Banani', district: 'Dhaka', coords: [23.7937, 90.4066] },
  { label: 'Baridhara', district: 'Dhaka', coords: [23.8004, 90.4225] },
  { label: 'Bashundhara', district: 'Dhaka', coords: [23.8191, 90.4526] },
  { label: 'Mohammadpur', district: 'Dhaka', coords: [23.7662, 90.3589] },
  { label: 'Badda', district: 'Dhaka', coords: [23.7805, 90.4267] },
  { label: 'Rampura', district: 'Dhaka', coords: [23.7618, 90.4207] },
  { label: 'Khilgaon', district: 'Dhaka', coords: [23.7512, 90.4357] },
  { label: 'Motijheel', district: 'Dhaka', coords: [23.733, 90.4172] },
  { label: 'Tejgaon', district: 'Dhaka', coords: [23.7598, 90.3913] },
  { label: 'Farmgate', district: 'Dhaka', coords: [23.7561, 90.3872] },
  { label: 'Mohakhali', district: 'Dhaka', coords: [23.7776, 90.4054] },
  { label: 'Lalmatia', district: 'Dhaka', coords: [23.7568, 90.3694] },
  { label: 'Aftabnagar', district: 'Dhaka', coords: [23.7654, 90.4408] },
  { label: 'Jatrabari', district: 'Dhaka', coords: [23.7104, 90.4349] },
  { label: 'Chattogram', district: 'Chattogram', coords: [22.3569, 91.7832] },
  { label: 'Sylhet', district: 'Sylhet', coords: [24.8949, 91.8687] },
];

/** Resolve [lat, lng] centroid from a typed area/street string (e.g. "Mirpur 10, Dhaka"), or null if unmatched. */
export function resolveAreaCoordsFromText(areaText: string): [number, number] | null {
  const haystack = (areaText || '').toLowerCase().trim();
  if (!haystack) return null;
  for (const entry of DHAKA_AREA_COORDS) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      return entry.coords;
    }
  }
  return null;
}

/**
 * Returns exact coordinates when available (private/owner context) or an area-level
 * centroid with deterministic small jitter for public map display.
 */
export function getPublicAreaCoords(
  elec: Pick<ElectricianProfile, 'id' | 'latitude' | 'longitude' | 'addressText' | 'city'>,
  fallbackCenter: [number, number] = [23.8103, 90.4125]
): [number, number] {
  if (
    typeof elec.latitude === 'number' &&
    typeof elec.longitude === 'number' &&
    !Number.isNaN(elec.latitude) &&
    !Number.isNaN(elec.longitude) &&
    !(elec.latitude === 0 && elec.longitude === 0)
  ) {
    return [elec.latitude, elec.longitude];
  }

  const haystack = `${elec.addressText || ''} ${elec.city || ''}`.toLowerCase();
  let base = fallbackCenter;
  for (const entry of DHAKA_AREA_COORDS) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      base = entry.coords;
      break;
    }
  }

  const h = hashSeed(elec.id || haystack || 'voltfix');
  const latOffset = (((h & 0xff) / 255) - 0.5) * 0.008;
  const lngOffset = ((((h >> 8) & 0xff) / 255) - 0.5) * 0.008;
  return [Number((base[0] + latOffset).toFixed(5)), Number((base[1] + lngOffset).toFixed(5))];
}
