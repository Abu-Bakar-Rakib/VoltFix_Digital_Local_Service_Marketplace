import React, { useEffect, useState } from 'react';
import { Clock, CheckCircle2 } from 'lucide-react';
import { BookingStatus, BookingStatusHistory } from '../../types';
import { formatWorkDuration, getWorkTimerState } from '../../utils/workTimer';

interface WorkDurationTimerProps {
  status: BookingStatus;
  statusHistory?: BookingStatusHistory[];
  updatedAt?: string;
  isBn?: boolean;
  className?: string;
}

/**
 * Read-only elapsed work timer pill visible to both provider and customer.
 * Ticks every second while IN_PROGRESS and stops automatically on COMPLETED.
 */
export const WorkDurationTimer: React.FC<WorkDurationTimerProps> = ({
  status,
  statusHistory,
  updatedAt,
  isBn = false,
  className = '',
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (status !== 'IN_PROGRESS') return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  const info = getWorkTimerState(status, statusHistory, nowMs, updatedAt);
  if (info.phase === 'IDLE') return null;

  const formatted = formatWorkDuration(info.elapsedSeconds);
  const isRunning = info.phase === 'RUNNING';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold border whitespace-nowrap shrink-0 ${
        isBn ? 'text-xs leading-normal font-bengali' : 'text-[11px] tabular-nums'
      } ${
        isRunning
          ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30'
          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
      } ${className}`}
      title={
        isRunning
          ? isBn
            ? 'কাজ চলমান — শুধুমাত্র প্রোভাইডার কাজ সম্পন্ন করতে পারবেন'
            : 'Live work timer — only the provider can finish and stop'
          : isBn
            ? 'মোট কাজের সময়'
            : 'Total time worked'
      }
    >
      {isRunning ? (
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-purple-500" />
        </span>
      ) : (
        <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
      )}
      <Clock className="w-3 h-3 shrink-0 opacity-80" />
      <span>
        {isRunning
          ? isBn
            ? `কাজ চলছে: ${formatted}`
            : `Work Time: ${formatted}`
          : isBn
            ? `মোট কাজ: ${formatted}`
            : `Worked: ${formatted}`}
      </span>
    </span>
  );
};
