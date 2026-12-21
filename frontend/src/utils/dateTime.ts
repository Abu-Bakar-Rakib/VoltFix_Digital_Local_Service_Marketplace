export const BD_TIMEZONE = 'Asia/Dhaka';
export const BD_OFFSET = '+06:00';

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const parseSafeDate = (value?: string | number | Date | null): Date | null => {
  if (value === undefined || value === null || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

const normalizeAmPm = (str: string): string =>
  str.replace(/\b(am|pm)\b/gi, (m) => m.toUpperCase());

/** Format date in Bangladesh format: e.g. "30 Nov 2026" (Asia/Dhaka, GMT+6). */
export const formatBdDate = (value?: string | number | Date | null): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: BD_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
};

/** Format time in Bangladesh 12-hour format: e.g. "05:11 PM" (Asia/Dhaka, GMT+6). */
export const formatBdTime = (value?: string | number | Date | null): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: BD_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
  return normalizeAmPm(formatted);
};

/** Format date & time in Bangladesh format: e.g. "30 Nov 2026, 05:11 PM" (Asia/Dhaka, GMT+6). */
export const formatBdDateTime = (value?: string | number | Date | null): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  return `${formatBdDate(d)}, ${formatBdTime(d)}`;
};

/** Convert a "HH:mm" 24-hour string (like "08:00" or "20:00") to 12-hour BD clock ("8:00 AM"). */
export const formatTime24To12h = (timeStr?: string): string => {
  if (!timeStr) return '';
  const [hStr, mStr = '00'] = timeStr.split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr.padStart(2, '0')} ${period}`;
};

/** Get YYYY-MM-DD in Bangladesh timezone (GMT+6), optionally offset by days. */
export const getBdDateInputValue = (offsetDays = 0): string => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BD_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);

  const shifted = new Date(Date.UTC(year, month - 1, day + offsetDays));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const getBdDisplayDateValue = (offsetDays = 0): string => {
  const iso = getBdDateInputValue(offsetDays);
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

/** Validates a dd/mm/yyyy string as a real calendar date >= today (Asia/Dhaka). */
export const validateDdMmYyyy = (raw: string): { valid: boolean; iso?: string; error?: string } => {
  const trimmed = (raw || '').trim();
  const match = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) {
    return { valid: false, error: 'Use dd/mm/yyyy format (e.g. 25/12/2026).' };
  }
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return { valid: false, error: 'Please enter a valid calendar date.' };
  }
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (iso < getBdDateInputValue(0)) {
    return { valid: false, error: 'Date cannot be in the past.' };
  }
  return { valid: true, iso };
};

/** Parse a date input string + time string as Asia/Dhaka (GMT+6) and return UTC ISO string. */
export const toBdIsoString = (dateStr: string, timeStr = '10:00'): string => {
  try {
    let hours = 10;
    let minutes = 0;
    const cleanTime = (timeStr || '10:00').trim();
    const ampmMatch = cleanTime.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (ampmMatch) {
      hours = parseInt(ampmMatch[1], 10);
      minutes = parseInt(ampmMatch[2], 10);
      const ampm = ampmMatch[3]?.toUpperCase();
      if (ampm === 'PM' && hours < 12) hours += 12;
      if (ampm === 'AM' && hours === 12) hours = 0;
    }

    const fallbackDate = getBdDateInputValue(0);
    let [year, month, day] = fallbackDate.split('-').map(Number);

    if (dateStr.includes('-')) {
      const parts = dateStr.split('-').map(Number);
      if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
        [year, month, day] = parts;
      }
    } else if (dateStr.includes('/')) {
      const parts = dateStr.split('/').map(Number);
      if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
        if (String(parts[0]).length === 4) {
          [year, month, day] = parts;
        } else {
          [day, month, year] = parts;
        }
      }
    }

    const isoCandidate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(
      hours
    ).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00${BD_OFFSET}`;
    const parsed = new Date(isoCandidate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  } catch {
    // fall through to BD today default
  }
  return new Date(`${getBdDateInputValue(0)}T10:00:00${BD_OFFSET}`).toISOString();
};

/** Format an ISO timestamp as "YYYY-MM-DDTHH:mm" in Asia/Dhaka (GMT+6) for <input type="datetime-local">. */
export const toBdDateTimeLocalInput = (value?: string | number | Date | null): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BD_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  let hour = parts.find((p) => p.type === 'hour')?.value || '10';
  if (hour === '24') hour = '00';
  const minute = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${year}-${month}-${day}T${hour}:${minute}`;
};

/** Parse a <input type="datetime-local"> string ("YYYY-MM-DDTHH:mm") as Asia/Dhaka (GMT+6) to UTC ISO string. */
export const fromBdDateTimeLocalInput = (localStr: string): string => {
  if (!localStr) return '';
  if (/[+-]\d{2}:\d{2}|Z$/.test(localStr)) {
    const parsed = new Date(localStr);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
  }
  const normalized = localStr.length === 16 ? `${localStr}:00${BD_OFFSET}` : `${localStr}${BD_OFFSET}`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
};

/** Start of today (00:00:00+06:00) in Bangladesh timezone. */
export const getBdStartOfToday = (): Date =>
  new Date(`${getBdDateInputValue(0)}T00:00:00${BD_OFFSET}`);

/** Current weekday index (0=Sun ... 6=Sat) in Bangladesh timezone. */
export const getBdDayOfWeek = (): number => {
  const shortDay = new Intl.DateTimeFormat('en-US', {
    timeZone: BD_TIMEZONE,
    weekday: 'short',
  }).format(new Date());
  const idx = WEEKDAYS_SHORT.indexOf(shortDay as (typeof WEEKDAYS_SHORT)[number]);
  return idx >= 0 ? idx : new Date().getDay();
};
