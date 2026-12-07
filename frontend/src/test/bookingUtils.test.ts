import { describe, it, expect } from 'vitest';
import {
  findProviderQuote,
  getBookingActivityDate,
  getPendingAutoDiscardRemainingMs,
  formatAutoDiscardCountdown,
  isAutoDiscardedBooking,
  sortPreviousActivityStack,
  PENDING_DIRECT_TIMEOUT_MS,
} from '../utils/bookingUtils';
import { Booking } from '../types';

const makeQuote = (id: string, electricianId: string, price: number) => ({
  id,
  bookingId: 'b1',
  electricianId,
  estimatedDurationMin: 60,
  estimatedPrice: price,
  status: 'PENDING' as const,
  createdAt: '2026-12-01T10:00:00Z',
});

describe('findProviderQuote', () => {
  it('finds a quote matching electricianId', () => {
    const booking = {
      quotes: [makeQuote('q1', 'prov-1', 500), makeQuote('q2', 'prov-2', 750)],
    } as Pick<Booking, 'quotes'>;

    expect(findProviderQuote(booking, 'prov-2')?.id).toBe('q2');
  });

  it('matches nested electrician.id when electricianId is absent', () => {
    const booking = {
      quotes: [
        {
          id: 'q1',
          bookingId: 'b1',
          electricianId: '',
          electrician: { id: 'prov-9' } as any,
          estimatedDurationMin: 60,
          estimatedPrice: 600,
          status: 'PENDING' as const,
          createdAt: '2026-12-01T10:00:00Z',
        },
      ],
    } as Pick<Booking, 'quotes'>;

    expect(findProviderQuote(booking, 'prov-9')?.estimatedPrice).toBe(600);
  });

  it('returns undefined when provider has not quoted', () => {
    const booking = {
      quotes: [makeQuote('q1', 'prov-1', 500)],
    } as Pick<Booking, 'quotes'>;

    expect(findProviderQuote(booking, 'prov-other')).toBeUndefined();
    expect(findProviderQuote(booking, undefined)).toBeUndefined();
  });
});

describe('1-hour auto-discard helpers', () => {
  it('computes remaining time for pending direct bookings and ignores non-pending or open requests', () => {
    const createdAt = '2026-12-02T10:00:00Z';
    const createdMs = new Date(createdAt).getTime();

    expect(
      getPendingAutoDiscardRemainingMs(
        { type: 'DIRECT', status: 'PENDING', createdAt },
        createdMs + 20 * 60 * 1000
      )
    ).toBe(40 * 60 * 1000);

    expect(
      getPendingAutoDiscardRemainingMs(
        { type: 'DIRECT', status: 'PENDING', createdAt },
        createdMs + PENDING_DIRECT_TIMEOUT_MS + 1000
      )
    ).toBe(0);

    expect(
      getPendingAutoDiscardRemainingMs(
        { type: 'OPEN_REQUEST', status: 'PENDING', createdAt },
        createdMs + 10 * 60 * 1000
      )
    ).toBeNull();

    expect(
      getPendingAutoDiscardRemainingMs(
        { type: 'DIRECT', status: 'ACCEPTED', createdAt },
        createdMs + 10 * 60 * 1000
      )
    ).toBeNull();
  });

  it('formats countdown and identifies system auto-discarded bookings', () => {
    expect(formatAutoDiscardCountdown(25 * 60 * 1000, false)).toBe('Auto-discards in 25m');
    expect(formatAutoDiscardCountdown(0, false)).toBe('Expired — auto-discarding');

    expect(
      isAutoDiscardedBooking({
        status: 'CANCELLED',
        cancelledBy_id: null,
        cancellationReason: 'Automatically discarded: provider did not accept or reject within 1 hour.',
      })
    ).toBe(true);

    expect(
      isAutoDiscardedBooking({
        status: 'CANCELLED',
        cancelledBy_id: 'user-1',
        cancellationReason: 'Cancelled by user',
      })
    ).toBe(false);
  });
});

describe('sortPreviousActivityStack', () => {
  it('places the most recently updated/completed booking first regardless of scheduledAt', () => {
    const olderScheduledCompletedLater = {
      id: 'b-just-done',
      scheduledAt: '2026-12-01T10:00:00Z',
      createdAt: '2026-12-01T08:00:00Z',
      updatedAt: '2026-12-07T12:50:00Z',
      statusHistory: [],
      payments: [],
    };
    const newerScheduledCancelledEarlier = {
      id: 'b-old-cancelled',
      scheduledAt: '2026-12-09T10:00:00Z',
      createdAt: '2026-12-05T08:00:00Z',
      updatedAt: '2026-12-06T09:00:00Z',
      statusHistory: [],
      payments: [],
    };
    const middleDone = {
      id: 'b-middle',
      scheduledAt: '2026-12-04T10:00:00Z',
      createdAt: '2026-12-04T08:00:00Z',
      updatedAt: '2026-12-07T08:00:00Z',
      statusHistory: [],
      payments: [],
    };

    const sorted = sortPreviousActivityStack([
      newerScheduledCancelledEarlier,
      olderScheduledCompletedLater,
      middleDone,
    ]);
    expect(sorted.map((b) => b.id)).toEqual(['b-just-done', 'b-middle', 'b-old-cancelled']);
    expect(getBookingActivityDate(olderScheduledCompletedLater)).toBe('2026-12-07T12:50:00Z');
  });
});
