import { describe, it, expect } from 'vitest';
import {
  formatNotificationDayHeader,
  formatNotificationDate,
  formatNotificationExactTooltip,
  groupNotificationsByDay,
} from '../utils/dateTime';

describe('Notification calendar-date labels (Asia/Dhaka)', () => {
  // Reference "now": 21 Dec 2026, 12:30:00 PM Asia/Dhaka (06:30:00 UTC)
  const now = new Date('2026-12-21T06:30:00Z');

  it('formats Today, Yesterday, and earlier dates with explicit year', () => {
    const todayIso = '2026-12-21T05:42:15Z'; // 11:42:15 AM Dhaka
    const yesterdayIso = '2026-12-20T15:15:00Z'; // 9:15 PM Dhaka
    const threeDaysAgoIso = '2026-12-18T10:30:00Z'; // 4:30 PM Dhaka
    const lastMonthIso = '2026-11-21T04:00:00Z'; // 10:00 AM Dhaka

    expect(formatNotificationDayHeader(todayIso, 'en', now)).toBe('Today');
    expect(formatNotificationDate(todayIso, 'en', now)).toBe('Today, 11:42 AM');

    expect(formatNotificationDayHeader(yesterdayIso, 'en', now)).toBe('Yesterday');
    expect(formatNotificationDate(yesterdayIso, 'en', now)).toBe('Yesterday, 9:15 PM');

    expect(formatNotificationDayHeader(threeDaysAgoIso, 'en', now)).toBe('18 Dec 2026');
    expect(formatNotificationDate(threeDaysAgoIso, 'en', now)).toBe('18 Dec 2026, 4:30 PM');

    expect(formatNotificationDayHeader(lastMonthIso, 'en', now)).toBe('21 Nov 2026');
    expect(formatNotificationDate(lastMonthIso, 'en', now)).toBe('21 Nov 2026, 10:00 AM');
  });

  it('uses Asia/Dhaka calendar day boundaries at midnight (not rolling 24h)', () => {
    // 00:00:00 Asia/Dhaka on 21 Dec = 2026-12-20T18:00:00Z -> Today
    expect(formatNotificationDayHeader('2026-12-20T18:00:00Z', 'en', now)).toBe('Today');
    // 23:59:59 Asia/Dhaka on 20 Dec = 2026-12-20T17:59:59Z -> Yesterday
    expect(formatNotificationDayHeader('2026-12-20T17:59:59Z', 'en', now)).toBe('Yesterday');
  });

  it('never labels future clock-skew timestamps as Today', () => {
    const futureSameDay = '2026-12-21T08:00:00Z'; // 90 mins after now
    const futureNextDay = '2026-12-22T06:00:00Z';

    expect(formatNotificationDayHeader(futureSameDay, 'en', now)).toBe('21 Dec 2026');
    expect(formatNotificationDayHeader(futureNextDay, 'en', now)).toBe('22 Dec 2026');
  });

  it('formats exact tooltip with seconds and Asia/Dhaka timezone', () => {
    const tooltip = formatNotificationExactTooltip('2026-12-21T05:42:15Z', 'en');
    expect(tooltip).toBe('21 Dec 2026, 11:42:15 AM (Asia/Dhaka)');
  });

  it('translates Today, Yesterday, and earlier dates in Bangla mode', () => {
    expect(formatNotificationDayHeader('2026-12-21T05:42:15Z', 'bn', now)).toBe('আজ');
    expect(formatNotificationDayHeader('2026-12-20T15:15:00Z', 'bn', now)).toBe('গতকাল');

    const earlierBn = formatNotificationDayHeader('2026-12-18T10:30:00Z', 'bn', now);
    expect(earlierBn).toContain('১৮');
    expect(earlierBn).toContain('ডিসেম্বর');
    expect(earlierBn).toContain('২০২৬');
  });

  it('groups notifications in descending day order and newest-first inside each group', () => {
    const items = [
      { id: '1', createdAt: '2026-12-18T10:00:00Z' },
      { id: '2', createdAt: '2026-12-21T03:00:00Z' }, // Today 9:00 AM
      { id: '3', createdAt: '2026-12-20T14:00:00Z' }, // Yesterday 8:00 PM
      { id: '4', createdAt: '2026-12-21T05:30:00Z' }, // Today 11:30 AM (newer)
    ];

    const groups = groupNotificationsByDay(items, 'en', now);
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday', '18 Dec 2026']);
    expect(groups[0].items.map((i) => i.id)).toEqual(['4', '2']);
    expect(groups[1].items.map((i) => i.id)).toEqual(['3']);
    expect(groups[2].items.map((i) => i.id)).toEqual(['1']);
  });
});
