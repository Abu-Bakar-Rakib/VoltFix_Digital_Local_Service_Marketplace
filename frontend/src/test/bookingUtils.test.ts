import { describe, it, expect } from 'vitest';
import {
  PLATFORM_COMMISSION_RATE,
  computeCommissionBreakdown,
  getBookingAgreedAmount,
  getBookingTotalWithFee,
  getDirectBookingRate,
  getFutureConfirmedScheduleBookings,
  isBidBooking,
} from '../utils/bookingUtils';
import { Booking } from '../types';

describe('Commission Model Helpers', () => {
  it('uses 10% platform commission rate consistently', () => {
    expect(PLATFORM_COMMISSION_RATE).toBe(0.10);
  });

  it('splits 1,200 BDT quote into 120 commission and 1,080 net payout', () => {
    const split = computeCommissionBreakdown(1200);
    expect(split).toEqual({
      grossAmount: 1200,
      commissionRate: 0.10,
      commissionAmount: 120,
      netPayout: 1080,
    });
  });

  it('splits 200 BDT direct visit into 20 commission and 180 net payout', () => {
    const split = computeCommissionBreakdown(200);
    expect(split).toEqual({
      grossAmount: 200,
      commissionRate: 0.10,
      commissionAmount: 20,
      netPayout: 180,
    });
  });

  it('rounds commission to nearest taka and keeps payout + commission == gross', () => {
    const split = computeCommissionBreakdown(355);
    expect(split.commissionAmount).toBe(36);
    expect(split.netPayout).toBe(319);
    expect(split.commissionAmount + split.netPayout).toBe(split.grossAmount);
  });

  it('charges 0% commission on partsCost and 10% only on labor', () => {
    const split = computeCommissionBreakdown(1000, 0.10, 550);
    expect(split).toEqual({
      grossAmount: 1000,
      commissionRate: 0.10,
      commissionAmount: 45,
      netPayout: 955,
    });
  });

  it('returns exact agreed quote total without customer-side 1.1x markup', () => {
    const booking = {
      id: 'b-1',
      bookingNumber: 'VF-1',
      status: 'ACCEPTED',
      estimatedPrice: 1200,
      quotes: [{ id: 'q-1', status: 'ACCEPTED', estimatedPrice: 1200 }],
      electrician: { hourlyRate: 200 },
    } as unknown as Booking;

    expect(getBookingAgreedAmount(booking)).toBe(1200);
    expect(getBookingTotalWithFee(booking)).toBe(1200);
  });

  it('distinguishes direct hourly bookings from bid/open-request bookings', () => {
    const directBooking = {
      id: 'b-direct',
      type: 'DIRECT',
      estimatedPrice: 200,
      electrician: { hourlyRate: 200 },
      quotes: [],
    } as unknown as Booking;

    const bidBooking = {
      id: 'b-open',
      type: 'OPEN_REQUEST',
      estimatedPrice: 1200,
      quotes: [{ id: 'q-1', status: 'ACCEPTED', estimatedPrice: 1200 }],
    } as unknown as Booking;

    expect(isBidBooking(directBooking)).toBe(false);
    expect(isBidBooking(bidBooking)).toBe(true);
    expect(getDirectBookingRate(directBooking)).toBe(200);
  });

  it('includes only future-day accepted jobs in Confirmed Schedule, excluding present-day jobs', () => {
    // 2026-12-23 17:00 Asia/Dhaka === 2026-12-23T11:00:00Z
    const refNow = new Date('2026-12-23T11:00:00.000Z');
    const items = [
      { id: 'today-now', status: 'ACCEPTED', scheduledAt: '2026-12-23T18:00:00+06:00' },
      { id: 'today-late', status: 'ACCEPTED', scheduledAt: '2026-12-23T23:59:00+06:00' },
      { id: 'tomorrow-morning', status: 'ACCEPTED', scheduledAt: '2026-12-24T10:30:00+06:00' },
      { id: 'next-week', status: 'ACCEPTED', scheduledAt: '2026-12-26T15:00:00+06:00' },
      { id: 'tomorrow-cancelled', status: 'CANCELLED', scheduledAt: '2026-12-24T12:00:00+06:00' },
      { id: 'tomorrow-pending', status: 'PENDING', scheduledAt: '2026-12-24T14:00:00+06:00' },
    ] as Booking[];

    const result = getFutureConfirmedScheduleBookings(items, refNow);
    expect(result.map((b) => b.id)).toEqual(['tomorrow-morning', 'next-week']);
  });
});
