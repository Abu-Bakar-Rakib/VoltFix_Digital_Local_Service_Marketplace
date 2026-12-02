import { BookingStatus, BookingStatusHistory } from '../types';

export type WorkTimerPhase = 'IDLE' | 'RUNNING' | 'STOPPED';

export interface WorkTimerState {
  phase: WorkTimerPhase;
  elapsedSeconds: number;
  startedAt?: string;
  completedAt?: string;
}

/**
 * Computes elapsed work duration from booking status transitions.
 * Starts when status enters IN_PROGRESS and stops automatically at COMPLETED.
 */
export function getWorkTimerState(
  status: BookingStatus,
  statusHistory?: BookingStatusHistory[],
  nowMs: number = Date.now(),
  fallbackUpdatedAt?: string
): WorkTimerState {
  const startEntry = statusHistory
    ?.slice()
    .reverse()
    .find((h) => h.toStatus === 'IN_PROGRESS');
  const endEntry = statusHistory
    ?.slice()
    .reverse()
    .find((h) => h.toStatus === 'COMPLETED');

  if (status === 'IN_PROGRESS') {
    const startIso = startEntry?.createdAt || fallbackUpdatedAt;
    const startMs = startIso ? Date.parse(startIso) : NaN;
    if (isNaN(startMs)) {
      return { phase: 'RUNNING', elapsedSeconds: 0 };
    }
    return {
      phase: 'RUNNING',
      elapsedSeconds: Math.max(0, Math.floor((nowMs - startMs) / 1000)),
      startedAt: startIso,
    };
  }

  if (status === 'COMPLETED' && startEntry?.createdAt) {
    const startMs = Date.parse(startEntry.createdAt);
    const endIso = endEntry?.createdAt || fallbackUpdatedAt;
    const endMs = endIso ? Date.parse(endIso) : NaN;
    if (!isNaN(startMs) && !isNaN(endMs)) {
      return {
        phase: 'STOPPED',
        elapsedSeconds: Math.max(0, Math.floor((endMs - startMs) / 1000)),
        startedAt: startEntry.createdAt,
        completedAt: endIso,
      };
    }
  }

  return { phase: 'IDLE', elapsedSeconds: 0 };
}

/**
 * Formats seconds as HH:MM:SS.
 */
export function formatWorkDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}
