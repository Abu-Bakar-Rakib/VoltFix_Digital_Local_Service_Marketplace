import React from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  ShieldCheck,
  Truck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { BookingStatus, BookingStatusHistory } from '../../types';
import { formatBdTime, toBanglaDigits } from '../../utils/dateTime';
import { WorkDurationTimer } from './WorkDurationTimer';

const toBanglaStep = (n: number): string => toBanglaDigits(n);

export const BOOKING_PROGRESS_STEPS: BookingStatus[] = [
  'PENDING',
  'ACCEPTED',
  'ON_THE_WAY',
  'IN_PROGRESS',
  'COMPLETED',
];

interface StageMeta {
  status: BookingStatus;
  icon: React.ComponentType<{ className?: string }>;
}

const STAGE_META: StageMeta[] = [
  { status: 'PENDING', icon: ClipboardList },
  { status: 'ACCEPTED', icon: ShieldCheck },
  { status: 'ON_THE_WAY', icon: Truck },
  { status: 'IN_PROGRESS', icon: Wrench },
  { status: 'COMPLETED', icon: CheckCircle2 },
];

interface JobProgressTrackerProps {
  status: BookingStatus;
  statusHistory?: BookingStatusHistory[];
  cancellationReason?: string;
  cancelledById?: string;
  customerId?: string;
  createdAt?: string;
  updatedAt?: string;
  isBn: boolean;
  title: string;
  getStatusLabel: (status: string) => string;
}

/**
 * Interactive-looking visual milestone tracker showing stage-specific icons,
 * progress fill, live active state, and timestamps from statusHistory.
 */
export const JobProgressTracker: React.FC<JobProgressTrackerProps> = ({
  status,
  statusHistory,
  cancellationReason,
  cancelledById,
  customerId,
  createdAt,
  updatedAt,
  isBn,
  title,
  getStatusLabel,
}) => {
  if (status === 'CANCELLED') {
    const isRejectedByProvider = Boolean(cancelledById && customerId && cancelledById !== customerId);
    return (
      <div className="px-4 py-3.5 rounded-2xl bg-rose-50/90 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-500/30 flex items-center gap-3 text-rose-800 dark:text-rose-200">
        <div className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
          <XCircle className="w-4 h-4" />
        </div>
        <div className="space-y-0.5 text-xs">
          <p className="font-bold">
            {isRejectedByProvider
              ? isBn
                ? 'সার্ভিস প্রোভাইডার বুকিংটি প্রত্যাখ্যান করেছেন'
                : 'Booking Rejected by Service Provider'
              : isBn
                ? 'বুকিং বাতিল করা হয়েছে'
                : 'Booking Cancelled'}
          </p>
          <p className="text-rose-700/90 dark:text-rose-300/90">
            {cancellationReason || (isBn ? 'কোনো কারণ উল্লেখ করা হয়নি।' : 'No reason provided.')}
          </p>
        </div>
      </div>
    );
  }

  const currentIdx = Math.max(0, BOOKING_PROGRESS_STEPS.indexOf(status));
  const isCompleted = status === 'COMPLETED';
  const progressPercent = (currentIdx / (STAGE_META.length - 1)) * 100;

  const getStageTime = (stepStatus: BookingStatus): string => {
    const ordered = (statusHistory || [])
      .slice()
      .sort((a, b) => Date.parse(a.createdAt || '') - Date.parse(b.createdAt || ''));
    const entry =
      ordered.find((h) => h.toStatus === stepStatus && h.fromStatus !== stepStatus) ||
      ordered.find((h) => h.toStatus === stepStatus);
    if (entry?.createdAt) return formatBdTime(entry.createdAt, isBn ? 'bn' : 'en');
    if (stepStatus === 'PENDING' && createdAt) return formatBdTime(createdAt, isBn ? 'bn' : 'en');
    return '';
  };

  return (
    <div className="px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl glass-panel border border-slate-200 dark:border-slate-800 shadow-sm dark:shadow-none space-y-3">
      {/* Tracker Header */}
      <div className="flex items-center gap-2 flex-wrap pb-2.5 border-b border-slate-100 dark:border-slate-800/80">
        <span className="relative flex h-2 w-2 shrink-0">
          {!isCompleted && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
          )}
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              isCompleted ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
        </span>
        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          {title}
        </h3>
        <span className={`px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold ${isBn ? 'text-xs leading-normal font-bengali' : 'text-[10px] tabular-nums'}`}>
          {isBn
            ? `ধাপ ${toBanglaStep(currentIdx + 1)}/${toBanglaStep(STAGE_META.length)}`
            : `Step ${currentIdx + 1} of ${STAGE_META.length}`}
        </span>
        <WorkDurationTimer
          status={status}
          statusHistory={statusHistory}
          updatedAt={updatedAt}
          isBn={isBn}
          className="ml-auto"
        />
      </div>

      {/* Desktop & Tablet Horizontal Milestone Rail */}
      <div className="hidden sm:block relative pt-0.5">
        {/* Background Track & Animated Fill */}
        <div className="absolute top-4 left-[10%] right-[10%] h-1 rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-emerald-500 to-amber-500 transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-5 gap-2 relative">
          {STAGE_META.map((stage, idx) => {
            const Icon = stage.icon;
            const isPast = idx < currentIdx || (isCompleted && idx === currentIdx);
            const isCurrent = idx === currentIdx && !isCompleted;
            const reachedTime = idx <= currentIdx ? getStageTime(stage.status) : '';

            return (
              <div
                key={stage.status}
                className={`flex flex-col items-center text-center px-1.5 py-1 rounded-xl h-full transition-all ${
                  isCurrent
                    ? 'bg-amber-500/[0.06] dark:bg-amber-500/[0.07]'
                    : ''
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-all relative z-10 ${
                    isCurrent
                      ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-500/25 shadow-sm'
                      : isPast
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {isPast && idx < currentIdx ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  ) : (
                    <Icon className="w-3.5 h-3.5 stroke-[2]" />
                  )}
                </div>

                <span
                  className={`min-h-[2.25rem] flex items-center justify-center text-center font-bold mt-1.5 ${
                    isBn ? 'text-xs leading-snug font-bengali' : 'text-[11px] leading-snug'
                  } ${
                    isCurrent
                      ? 'text-amber-700 dark:text-amber-400'
                      : isPast
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-400 dark:text-slate-500 font-medium'
                  }`}
                >
                  {getStatusLabel(stage.status)}
                </span>

                <div className="mt-auto pt-1 flex items-center justify-center">
                  {reachedTime ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800/80 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 ${
                        isBn
                          ? 'px-2.5 py-0.5 text-xs leading-normal font-bengali font-semibold'
                          : 'px-2 py-0.5 text-[10px] tabular-nums leading-none text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Clock className={`${isBn ? 'w-3 h-3' : 'w-2.5 h-2.5'} text-slate-400 shrink-0`} />
                      <span>{reachedTime}</span>
                    </span>
                  ) : isCurrent ? (
                    <span
                      className={`inline-flex items-center rounded-md bg-amber-500/15 font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0 ${
                        isBn ? 'px-2.5 py-0.5 text-xs leading-normal font-bengali' : 'px-2 py-0.5 text-[10px] leading-none'
                      }`}
                    >
                      {isBn ? 'এখন চলছে' : 'Active now'}
                    </span>
                  ) : (
                    <span
                      className={`font-medium text-slate-400 dark:text-slate-600 whitespace-nowrap ${
                        isBn ? 'text-xs leading-normal font-bengali' : 'text-[10px] tabular-nums leading-none'
                      }`}
                    >
                      {isBn ? `ধাপ ${toBanglaStep(idx + 1)}` : `Step ${idx + 1}`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile Vertical Timeline (avoids horizontal scrolling) */}
      <div className="sm:hidden space-y-1.5">
        {STAGE_META.map((stage, idx) => {
          const Icon = stage.icon;
          const isPast = idx < currentIdx || (isCompleted && idx === currentIdx);
          const isCurrent = idx === currentIdx && !isCompleted;
          const reachedTime = idx <= currentIdx ? getStageTime(stage.status) : '';

          return (
            <div
              key={stage.status}
              className={`flex items-center justify-between gap-2.5 p-2 rounded-xl border ${
                isCurrent
                  ? 'bg-amber-500/10 border-amber-500/30'
                  : isPast
                    ? 'bg-emerald-500/[0.05] border-emerald-500/20'
                    : 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    isCurrent
                      ? 'bg-amber-500 text-slate-950'
                      : isPast
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-200/70 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  {isPast && idx < currentIdx ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-[11px] font-bold truncate ${
                      isCurrent
                        ? 'text-amber-700 dark:text-amber-400'
                        : isPast
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {getStatusLabel(stage.status)}
                  </p>
                </div>
              </div>

              <div className={`shrink-0 font-semibold whitespace-nowrap ${isBn ? 'text-xs leading-normal font-bengali' : 'text-[10px]'}`}>
                {reachedTime ? (
                  <span className={`text-slate-600 dark:text-slate-300 whitespace-nowrap ${isBn ? 'font-bengali leading-normal' : 'tabular-nums text-slate-500 dark:text-slate-400'}`}>{reachedTime}</span>
                ) : isCurrent ? (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 whitespace-nowrap">
                    {isBn ? 'চলমান' : 'Active'}
                  </span>
                ) : (
                  <span className={`text-slate-400 whitespace-nowrap ${isBn ? 'font-bengali' : 'tabular-nums'}`}>{isBn ? `${toBanglaStep(idx + 1)}/৫` : `${idx + 1}/5`}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
