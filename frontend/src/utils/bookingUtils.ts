import { Booking, Quote } from '../types';
import { getBdStartOfTomorrow } from './dateTime';

export const PENDING_DIRECT_TIMEOUT_MS = 60 * 60 * 1000;

/** Return the current electrician's submitted quote on a booking, if one already exists. */
export const findProviderQuote = (
  booking: Pick<Booking, 'quotes'>,
  electricianId?: string | null
): Quote | undefined => {
  if (!electricianId || !booking.quotes?.length) return undefined;
  return booking.quotes.find(
    (q) => q.electricianId === electricianId || q.electrician?.id === electricianId
  );
};

/**
 * Return remaining milliseconds before a PENDING direct booking auto-discards (1 hour after creation),
 * or null when the booking is not an unaccepted direct booking.
 */
export const getPendingAutoDiscardRemainingMs = (
  booking: Pick<Booking, 'type' | 'status' | 'createdAt'>,
  nowMs: number = Date.now()
): number | null => {
  if (booking.type !== 'DIRECT' || booking.status !== 'PENDING' || !booking.createdAt) {
    return null;
  }
  const createdMs = new Date(booking.createdAt).getTime();
  if (Number.isNaN(createdMs)) return null;
  return Math.max(0, createdMs + PENDING_DIRECT_TIMEOUT_MS - nowMs);
};

export const formatAutoDiscardCountdown = (remainingMs: number, isBn = false): string => {
  if (remainingMs <= 0) {
    return isBn ? 'সময় শেষ — স্বয়ংক্রিয় বাতিল হচ্ছে' : 'Expired — auto-discarding';
  }
  const totalMins = Math.ceil(remainingMs / 60000);
  if (totalMins >= 60) {
    return isBn ? 'প্রতিক্রিয়ার সময়: ১ ঘণ্টা' : '1h response window';
  }
  return isBn ? `স্বয়ংক্রিয় বাতিল: ${totalMins} মি.` : `Auto-discards in ${totalMins}m`;
};

export const isAutoDiscardedBooking = (
  booking: Pick<Booking, 'status' | 'cancellationReason'> & { cancelledBy_id?: string | null }
): boolean => {
  if (booking.status !== 'CANCELLED' || booking.cancelledBy_id) return false;
  const reason = (booking.cancellationReason || '').toLowerCase();
  return reason.includes('1 hour') || reason.includes('discarded');
};

/**
 * Return the ISO timestamp when a completed/cancelled booking was most recently updated or finalized
 * (preferring updatedAt, statusHistory completion/cancellation time, or payment time over scheduledAt).
 */
export const getBookingActivityDate = (
  booking: Pick<Booking, 'updatedAt' | 'createdAt' | 'scheduledAt' | 'statusHistory' | 'payments'>
): string => {
  const candidates: string[] = [];
  if (booking.updatedAt) candidates.push(booking.updatedAt);
  if (booking.statusHistory?.length) {
    for (const h of booking.statusHistory) {
      if (h.createdAt) candidates.push(h.createdAt);
    }
  }
  if (booking.payments?.length) {
    for (const p of booking.payments) {
      if (p.createdAt) candidates.push(p.createdAt);
    }
  }

  let bestIso = '';
  let bestMs = -Infinity;
  for (const iso of candidates) {
    const ms = new Date(iso).getTime();
    if (!Number.isNaN(ms) && ms > bestMs) {
      bestMs = ms;
      bestIso = iso;
    }
  }

  if (bestIso) return bestIso;
  return booking.scheduledAt || booking.createdAt || '';
};

/**
 * Sort Previous Activity items as a LIFO stack so the most recently completed/updated/cancelled
 * booking always appears first, ordered descending by its latest activity timestamp.
 */
export const sortPreviousActivityStack = <
  T extends Pick<Booking, 'updatedAt' | 'createdAt' | 'scheduledAt' | 'statusHistory' | 'payments'>
>(
  bookings: T[]
): T[] => {
  const toMs = (iso?: string) => {
    if (!iso) return 0;
    const ms = new Date(iso).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  };
  return [...bookings].sort((a, b) => {
    const diff = toMs(getBookingActivityDate(b)) - toMs(getBookingActivityDate(a));
    if (diff !== 0) return diff;
    return toMs(b.createdAt) - toMs(a.createdAt);
  });
};

export const PLATFORM_COMMISSION_RATE = 0.10;

export interface CommissionBreakdown {
  grossAmount: number;
  commissionRate: number;
  commissionAmount: number;
  netPayout: number;
}

export const computeCommissionBreakdown = (
  gross: number,
  rate: number = PLATFORM_COMMISSION_RATE,
  partsCost: number = 0
): CommissionBreakdown => {
  const safeGross = Math.max(0, Math.round(Number(gross) || 0));
  const safeParts = Math.min(safeGross, Math.max(0, Math.round(Number(partsCost) || 0)));
  const commissionableBase = Math.max(0, safeGross - safeParts);
  const commissionAmount = Math.round(commissionableBase * rate);
  const netPayout = Math.max(0, safeGross - commissionAmount);
  return {
    grossAmount: safeGross,
    commissionRate: rate,
    commissionAmount,
    netPayout,
  };
};

/** Return true for open-request / bid bookings (which lock a quoted price), false for direct hourly bookings. */
export const isBidBooking = (booking: Pick<Booking, 'type' | 'quotes'>): boolean =>
  booking.type === 'OPEN_REQUEST' || Boolean(booking.quotes?.some((q) => q.status === 'ACCEPTED'));

/** Return the base hourly/service rate for a direct booking before final post-work billing. */
export const getDirectBookingRate = (
  booking: Pick<Booking, 'estimatedPrice' | 'service' | 'electrician'>,
  fallbackHourlyRate?: number
): number => {
  if (booking.electrician?.hourlyRate && booking.electrician.hourlyRate > 0) {
    return Number(booking.electrician.hourlyRate);
  }
  if (fallbackHourlyRate && fallbackHourlyRate > 0) {
    return Number(fallbackHourlyRate);
  }
  if (booking.estimatedPrice && booking.estimatedPrice > 0) {
    return Number(booking.estimatedPrice);
  }
  if (booking.service?.basePrice && booking.service.basePrice > 0) {
    return Number(booking.service.basePrice);
  }
  return 200;
};

export const getBookingAgreedAmount = (booking: Booking): number => {
  const acceptedQuote = booking.quotes?.find((q) => q.status === 'ACCEPTED');
  if (acceptedQuote?.estimatedPrice && acceptedQuote.estimatedPrice > 0) {
    return Number(acceptedQuote.estimatedPrice);
  }
  if (booking.estimatedPrice && booking.estimatedPrice > 0) {
    return Number(booking.estimatedPrice);
  }
  if (booking.service?.basePrice && booking.service.basePrice > 0) {
    return Number(booking.service.basePrice);
  }
  return Number(booking.electrician?.hourlyRate || 200);
};

export const getBookingTotalWithFee = (booking: Booking): number => {
  if (booking.invoice?.totalAmount) {
    return Number(booking.invoice.totalAmount);
  }
  return Math.round(getBookingAgreedAmount(booking));
};

/**
 * Return accepted/active bookings scheduled strictly on future calendar days
 * (tomorrow or later in Asia/Dhaka), excluding present-day work.
 */
export const getFutureConfirmedScheduleBookings = <
  T extends Pick<Booking, 'status' | 'scheduledAt'>
>(
  bookings: T[],
  referenceDate?: Date
): T[] => {
  const tomorrowMs = getBdStartOfTomorrow(referenceDate).getTime();
  return bookings
    .filter((b) => {
      if (!['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(b.status) || !b.scheduledAt) {
        return false;
      }
      const scheduledMs = new Date(b.scheduledAt).getTime();
      return !Number.isNaN(scheduledMs) && scheduledMs >= tomorrowMs;
    })
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
};
