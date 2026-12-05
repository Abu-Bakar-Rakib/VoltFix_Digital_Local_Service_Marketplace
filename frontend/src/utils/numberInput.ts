export const MAX_SERVICE_AMOUNT = 50000;
export const MAX_HOURLY_RATE = 10000;
export const MAX_EXPERIENCE_YEARS = 60;
export const MAX_SERVICE_RADIUS_KM = 100;

interface NumericInputOptions {
  min?: number;
  max: number;
  allowDecimal?: boolean;
}

/**
 * Normalize a numeric input change event:
 * - Strips leading zeros (e.g. "0200" -> "200")
 * - Clamps to [min, max] (blocking unrealistic values like 100000)
 * - Syncs the DOM input value so leading zeros or out-of-range digits do not linger visually.
 */
export function handleBoundedNumberChange(
  e: React.ChangeEvent<HTMLInputElement>,
  { min = 0, max, allowDecimal = true }: NumericInputOptions
): number {
  const raw = e.target.value;
  if (raw === '') {
    return min;
  }

  let parsed = allowDecimal ? parseFloat(raw) : parseInt(raw, 10);
  if (!Number.isFinite(parsed)) {
    e.target.value = String(min);
    return min;
  }

  if (parsed < min) parsed = min;
  if (parsed > max) parsed = max;

  const hasLeadingZero = /^0\d+/.test(raw.trim());
  if (hasLeadingZero || Number(raw) > max || Number(raw) < min) {
    e.target.value = String(parsed);
  }

  return parsed;
}
