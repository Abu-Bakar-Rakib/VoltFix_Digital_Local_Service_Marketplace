import { Booking, Quote } from '../types';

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
