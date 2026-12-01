import { Booking, Quote } from '../types';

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
