import { describe, it, expect } from 'vitest';
import { findProviderQuote } from '../utils/bookingUtils';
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
