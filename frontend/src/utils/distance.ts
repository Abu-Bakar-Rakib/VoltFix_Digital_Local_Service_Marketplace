import { toBanglaDigits } from './dateTime';

/**
 * Formats a distance in km cleanly with Bangla localization support.
 */
export function formatDistanceKm(km: number, language: 'en' | 'bn' = 'en'): string {
  const fixed = km < 1 ? '<1' : km.toFixed(1);
  if (language === 'bn') {
    return km < 1 ? '<১ কিমি' : `${toBanglaDigits(fixed)} কিমি`;
  }
  return `${fixed} km`;
}

/**
 * Computes great-circle distance in kilometers between two latitude/longitude points.
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0.1, R * c);
}

/**
 * Returns distance in km when both provider and booking coordinates are valid.
 */
export function getBookingDistanceKm(
  bookingLat?: number | null,
  bookingLng?: number | null,
  providerLat?: number | null,
  providerLng?: number | null
): number | null {
  if (
    typeof bookingLat !== 'number' ||
    typeof bookingLng !== 'number' ||
    typeof providerLat !== 'number' ||
    typeof providerLng !== 'number' ||
    isNaN(bookingLat) ||
    isNaN(bookingLng) ||
    isNaN(providerLat) ||
    isNaN(providerLng) ||
    (bookingLat === 0 && bookingLng === 0) ||
    (providerLat === 0 && providerLng === 0)
  ) {
    return null;
  }
  return calculateDistanceKm(providerLat, providerLng, bookingLat, bookingLng);
}
