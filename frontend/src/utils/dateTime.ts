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

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export const toBanglaDigits = (value: string | number): string =>
  String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);

const getBanglaDayPeriod = (hour24: number): string => {
  if (hour24 >= 5 && hour24 < 12) return 'সকাল';
  if (hour24 >= 12 && hour24 < 16) return 'দুপুর';
  if (hour24 >= 16 && hour24 < 18) return 'বিকাল';
  if (hour24 >= 18 && hour24 < 20) return 'সন্ধ্যা';
  return 'রাত';
};

const formatBanglaTime12h = (d: Date, includeSeconds = false): string => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BD_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hourCycle: 'h23',
  }).formatToParts(d);

  const hour24 = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const second = parts.find((p) => p.type === 'second')?.value ?? '00';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const period = getBanglaDayPeriod(hour24);
  const clock = includeSeconds ? `${hour12}:${minute}:${second}` : `${hour12}:${minute}`;
  return `${period} ${toBanglaDigits(clock)}`;
};

/** Format date in Bangladesh format: e.g. "30 Nov 2026" or Bangla locale when language='bn'. */
export const formatBdDate = (value?: string | number | Date | null, language: 'en' | 'bn' = 'en'): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  if (language === 'bn') {
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: BD_TIMEZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  }
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: BD_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
};

/** Format time in Bangladesh 12-hour format: e.g. "05:11 PM" or Bangla digits when language='bn'. */
export const formatBdTime = (value?: string | number | Date | null, language: 'en' | 'bn' = 'en'): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  if (language === 'bn') {
    return formatBanglaTime12h(d, false);
  }
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: BD_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
  return normalizeAmPm(formatted);
};

/** Format date & time in Bangladesh format: e.g. "30 Nov 2026, 05:11 PM" (or Bangla when language='bn'). */
export const formatBdDateTime = (value?: string | number | Date | null, language: 'en' | 'bn' = 'en'): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  return `${formatBdDate(d, language)}, ${formatBdTime(d, language)}`;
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
export const getBdDateInputValue = (offsetDays = 0, referenceDate: Date = new Date()): string => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BD_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(referenceDate);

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
export const getBdStartOfToday = (referenceDate: Date = new Date()): Date =>
  new Date(`${getBdDateInputValue(0, referenceDate)}T00:00:00${BD_OFFSET}`);

/** Start of tomorrow (00:00:00+06:00) in Bangladesh timezone. */
export const getBdStartOfTomorrow = (referenceDate: Date = new Date()): Date =>
  new Date(`${getBdDateInputValue(1, referenceDate)}T00:00:00${BD_OFFSET}`);

/** Current weekday index (0=Sun ... 6=Sat) in Bangladesh timezone. */
export const getBdDayOfWeek = (): number => {
  const shortDay = new Intl.DateTimeFormat('en-US', {
    timeZone: BD_TIMEZONE,
    weekday: 'short',
  }).format(new Date());
  const idx = WEEKDAYS_SHORT.indexOf(shortDay as (typeof WEEKDAYS_SHORT)[number]);
  return idx >= 0 ? idx : new Date().getDay();
};

/** Return YYYY-MM-DD calendar date string in Asia/Dhaka timezone for any Date/ISO input. */
export const getDhakaDayKey = (value?: string | number | Date | null): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BD_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
};

const getShiftedDhakaDayKey = (baseDate: Date, offsetDays: number): string => {
  const baseKey = getDhakaDayKey(baseDate);
  const [y, m, d] = baseKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(
    shifted.getUTCDate()
  ).padStart(2, '0')}`;
};

const formatLocalizedDateWithYear = (d: Date, language: 'en' | 'bn'): string => {
  const locale = language === 'bn' ? 'bn-BD' : 'en-GB';
  return new Intl.DateTimeFormat(locale, {
    timeZone: BD_TIMEZONE,
    day: 'numeric',
    month: language === 'bn' ? 'long' : 'short',
    year: 'numeric',
  }).format(d);
};

const formatLocalizedTime12h = (d: Date, language: 'en' | 'bn', includeSeconds = false): string => {
  if (language === 'bn') {
    return formatBanglaTime12h(d, includeSeconds);
  }
  const opts: Intl.DateTimeFormatOptions = {
    timeZone: BD_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  };
  if (includeSeconds) opts.second = '2-digit';
  const raw = new Intl.DateTimeFormat('en-GB', opts).format(d);
  return normalizeAmPm(raw);
};

/**
 * Return calendar-day header ("Today", "Yesterday", or full date with year e.g. "18 Dec 2026")
 * in Asia/Dhaka timezone. Future dates (clock skew > 60s) always show exact date.
 */
export const formatNotificationDayHeader = (
  value?: string | number | Date | null,
  language: 'en' | 'bn' = 'en',
  now: Date = new Date()
): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  const dayKey = getDhakaDayKey(d);
  const todayKey = getDhakaDayKey(now);
  const yesterdayKey = getShiftedDhakaDayKey(now, -1);
  const isFutureSkew = d.getTime() > now.getTime() + 60_000 || dayKey > todayKey;

  if (!isFutureSkew && dayKey === todayKey) {
    return language === 'bn' ? 'আজ' : 'Today';
  }
  if (!isFutureSkew && dayKey === yesterdayKey) {
    return language === 'bn' ? 'গতকাল' : 'Yesterday';
  }
  return formatLocalizedDateWithYear(d, language);
};

/**
 * Format a notification or conversation timestamp as:
 * "Today, 11:42 AM" / "Yesterday, 9:15 PM" / "18 Dec 2026, 4:30 PM" (or Bangla equivalent).
 */
export const formatNotificationDate = (
  value?: string | number | Date | null,
  language: 'en' | 'bn' = 'en',
  now: Date = new Date()
): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  const header = formatNotificationDayHeader(d, language, now);
  const timeStr = formatLocalizedTime12h(d, language, false);
  return `${header}, ${timeStr}`;
};

/** Format exact tooltip datetime with seconds and timezone, e.g. "21 Dec 2026, 11:42:15 AM (Asia/Dhaka)". */
export const formatNotificationExactTooltip = (
  value?: string | number | Date | null,
  language: 'en' | 'bn' = 'en'
): string => {
  const d = parseSafeDate(value);
  if (!d) return '';
  const dateStr = formatLocalizedDateWithYear(d, language);
  const timeStr = formatLocalizedTime12h(d, language, true);
  return `${dateStr}, ${timeStr} (Asia/Dhaka)`;
};

export interface NotificationDayGroup<T> {
  key: string;
  label: string;
  items: T[];
}

/**
 * Group notifications by calendar day in Asia/Dhaka in descending chronological order
 * (groups newest-day-first, rows newest-first inside each group).
 */
export const groupNotificationsByDay = <T extends { createdAt: string }>(
  notifications: T[],
  language: 'en' | 'bn' = 'en',
  now: Date = new Date()
): NotificationDayGroup<T>[] => {
  const sorted = [...notifications].sort((a, b) => {
    const msA = parseSafeDate(a.createdAt)?.getTime() ?? 0;
    const msB = parseSafeDate(b.createdAt)?.getTime() ?? 0;
    return msB - msA;
  });

  const groupsMap = new Map<string, NotificationDayGroup<T>>();
  for (const item of sorted) {
    const d = parseSafeDate(item.createdAt);
    if (!d) continue;
    const dayKey = getDhakaDayKey(d);
    const isFutureSkew = d.getTime() > now.getTime() + 60_000 || dayKey > getDhakaDayKey(now);
    const groupKey = isFutureSkew ? `future:${dayKey}` : dayKey;
    const existing = groupsMap.get(groupKey);
    if (existing) {
      existing.items.push(item);
    } else {
      groupsMap.set(groupKey, {
        key: groupKey,
        label: formatNotificationDayHeader(d, language, now),
        items: [item],
      });
    }
  }
  return Array.from(groupsMap.values());
};
