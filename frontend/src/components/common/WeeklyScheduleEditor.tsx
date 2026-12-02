import React from 'react';
import { Calendar, Clock } from 'lucide-react';
import { ElectricianProfile } from '../../types';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const extractScheduleFromSlots = (
  slots?: ElectricianProfile['availabilitySlots']
): { days: number[]; startTime: string; endTime: string } => {
  if (slots && slots.length > 0) {
    const activeSlots = slots.filter((s) => s.isActive);
    const refSlot = activeSlots[0] || slots[0];
    return {
      days: activeSlots.map((s) => s.dayOfWeek),
      startTime: refSlot?.startTime || '08:00',
      endTime: refSlot?.endTime || '20:00',
    };
  }
  return {
    days: [1, 2, 3, 4, 5, 6],
    startTime: '08:00',
    endTime: '20:00',
  };
};

export const buildAllDaysPayload = (
  activeDays: number[],
  startTime: string,
  endTime: string
) =>
  DAY_LABELS.map((_, dayOfWeek) => ({
    dayOfWeek,
    startTime,
    endTime,
    isActive: activeDays.includes(dayOfWeek),
  }));

interface WeeklyScheduleEditorProps {
  days: number[];
  onChangeDays: (days: number[]) => void;
  startTime: string;
  onChangeStartTime: (time: string) => void;
  endTime: string;
  onChangeEndTime: (time: string) => void;
}

export const WeeklyScheduleEditor: React.FC<WeeklyScheduleEditorProps> = ({
  days,
  onChangeDays,
  startTime,
  onChangeStartTime,
  endTime,
  onChangeEndTime,
}) => {
  const toggleDay = (idx: number) => {
    onChangeDays(
      days.includes(idx) ? days.filter((d) => d !== idx) : [...days, idx].sort((a, b) => a - b)
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-amber-500" />
          <span>Working Days of the Week</span>
        </label>
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300">
          {days.length} / 7 days active
        </span>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <button
          type="button"
          onClick={() => onChangeDays([0, 1, 2, 3, 4, 6])}
          className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          Sat–Thu
        </button>
        <button
          type="button"
          onClick={() => onChangeDays([0, 1, 2, 3, 4])}
          className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          Sun–Thu
        </button>
        <button
          type="button"
          onClick={() => onChangeDays([0, 1, 2, 3, 4, 5, 6])}
          className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          Every Day
        </button>
        <button
          type="button"
          onClick={() => onChangeDays([])}
          className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-slate-500 dark:text-slate-400 hover:text-rose-600 font-medium cursor-pointer"
        >
          Clear
        </button>
      </div>

      {/* Day Buttons */}
      <div className="grid grid-cols-7 gap-1.5">
        {DAY_LABELS.map((day, idx) => {
          const active = days.includes(idx);
          return (
            <button
              key={day}
              type="button"
              onClick={() => toggleDay(idx)}
              className={`py-2 rounded-lg text-[11px] sm:text-xs font-bold border transition-colors cursor-pointer ${active
                  ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-amber-400'
                }`}
            >
              {day}
            </button>
          );
        })}
      </div>

      {/* Start & End Time */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            Start Time
          </label>
          <input
            type="time"
            value={startTime}
            onChange={(e) => onChangeStartTime(e.target.value)}
            className="input-base w-full text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            End Time
          </label>
          <input
            type="time"
            value={endTime}
            onChange={(e) => onChangeEndTime(e.target.value)}
            className="input-base w-full text-xs"
          />
        </div>
      </div>
    </div>
  );
};
