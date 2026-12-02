import { describe, it, expect } from 'vitest';
import { formatWorkDuration, getWorkTimerState } from '../utils/workTimer';

describe('workTimer utilities', () => {
  it('formats elapsed seconds as HH:MM:SS', () => {
    expect(formatWorkDuration(0)).toBe('00:00:00');
    expect(formatWorkDuration(65)).toBe('00:01:05');
    expect(formatWorkDuration(3661)).toBe('01:01:01');
  });

  it('returns RUNNING and computes live elapsed seconds during IN_PROGRESS', () => {
    const startIso = '2026-12-02T06:00:00Z';
    const nowMs = Date.parse('2026-12-02T06:15:30Z');
    const state = getWorkTimerState(
      'IN_PROGRESS',
      [{ id: '1', bookingId: 'b1', toStatus: 'IN_PROGRESS', changedByUserId: 'u1', createdAt: startIso }],
      nowMs
    );
    expect(state.phase).toBe('RUNNING');
    expect(state.elapsedSeconds).toBe(15 * 60 + 30);
  });

  it('stops automatically on COMPLETED and freezes total worked duration', () => {
    const startIso = '2026-12-02T06:00:00Z';
    const endIso = '2026-12-02T07:05:12Z';
    const laterNowMs = Date.parse('2026-12-02T10:00:00Z');
    const state = getWorkTimerState(
      'COMPLETED',
      [
        { id: '1', bookingId: 'b1', toStatus: 'IN_PROGRESS', changedByUserId: 'u1', createdAt: startIso },
        { id: '2', bookingId: 'b1', toStatus: 'COMPLETED', changedByUserId: 'u1', createdAt: endIso },
      ],
      laterNowMs
    );
    expect(state.phase).toBe('STOPPED');
    expect(state.elapsedSeconds).toBe(3600 + 5 * 60 + 12);
    expect(formatWorkDuration(state.elapsedSeconds)).toBe('01:05:12');
  });

  it('returns IDLE before work starts', () => {
    expect(getWorkTimerState('ACCEPTED', []).phase).toBe('IDLE');
    expect(getWorkTimerState('PENDING', []).phase).toBe('IDLE');
  });
});
