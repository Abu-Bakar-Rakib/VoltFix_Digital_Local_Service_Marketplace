import { describe, it, expect } from 'vitest';
import {
  formatBdDate,
  formatBdTime,
  formatBdDateTime,
  formatTime24To12h,
  toBdIsoString,
  toBdDateTimeLocalInput,
  fromBdDateTimeLocalInput,
} from '../utils/dateTime';

describe('Bangladesh (Asia/Dhaka, GMT+6) date & time utilities', () => {
  it('formats UTC timestamps in Asia/Dhaka date and 12-hour time', () => {
    // 2026-11-30T11:30:00Z === 2026-11-30 05:30 PM in Asia/Dhaka (UTC+6)
    const utcIso = '2026-11-30T11:30:00.000Z';
    expect(formatBdDate(utcIso)).toBe('30 Nov 2026');
    expect(formatBdTime(utcIso)).toBe('05:30 PM');
    expect(formatBdDateTime(utcIso)).toBe('30 Nov 2026, 05:30 PM');
  });

  it('handles midnight UTC rollover into the next Bangladesh day', () => {
    // 2026-11-30T20:15:00Z === 2026-12-01 02:15 AM in Asia/Dhaka (UTC+6)
    const utcIso = '2026-11-30T20:15:00.000Z';
    expect(formatBdDate(utcIso)).toBe('01 Dec 2026');
    expect(formatBdTime(utcIso)).toBe('02:15 AM');
  });

  it('converts booking date & time strings using GMT+6 offset cleanly', () => {
    const iso = toBdIsoString('2026-12-05', '10:30 AM');
    expect(iso).toBe('2026-12-05T04:30:00.000Z');
    expect(toBdDateTimeLocalInput(iso)).toBe('2026-12-05T10:30');
    expect(fromBdDateTimeLocalInput('2026-12-05T10:30')).toBe('2026-12-05T04:30:00.000Z');
  });

  it('formats 24-hour schedule strings into 12-hour BD clock', () => {
    expect(formatTime24To12h('08:00')).toBe('8:00 AM');
    expect(formatTime24To12h('20:00')).toBe('8:00 PM');
    expect(formatTime24To12h('00:30')).toBe('12:30 AM');
  });
});
