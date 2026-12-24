import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  CheckCircle2,
  CreditCard,
  Layers,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { TakaIcon } from '../common/TakaIcon';

export interface DailyAnalyticsPoint {
  date: string;
  label: string;
  bookings: number;
  completed: number;
  revenue: number;
  commission: number;
}

export interface MonthlyAnalyticsPoint {
  month: number;
  year: number;
  key: string;
  label: string;
  bookings: number;
  completed: number;
  revenue: number;
  commission: number;
}

export interface YearlyAnalyticsPoint {
  year: number;
  label: string;
  bookings: number;
  completed: number;
  revenue: number;
  commission: number;
}

export interface AnalyticsFilterSelection {
  view: 'day' | 'month' | 'year' | 'all';
  year?: number;
  month?: number;
}

export interface PaymentMethodSummary {
  method: string;
  count: number;
  amount: number;
}

export interface CategorySummary {
  name: string;
  bookings: number;
  completed: number;
}

export interface AdminAnalyticsPayload {
  totalUsers?: number;
  totalCustomers?: number;
  totalServiceProviders?: number;
  totalElectricians?: number;
  pendingVerifications?: number;
  openDisputes?: number;
  totalBookings?: number;
  completedBookings?: number;
  completionRate?: number;
  averageOrderValue?: number;
  totalRevenue?: number;
  platformEarnings?: number;
  gmv?: number;
  platformRevenue?: number;
  statusBreakdown?: Record<string, number>;
  paymentMethods?: PaymentMethodSummary[];
  topCategories?: CategorySummary[];
  dailySeries?: DailyAnalyticsPoint[];
  monthlySeries?: MonthlyAnalyticsPoint[];
  yearlySeries?: YearlyAnalyticsPoint[];
  availableYears?: number[];
  activeFilter?: {
    view?: string;
    year?: number | null;
    month?: number | null;
    chartYear?: number;
  };
}

interface AdminBusinessAnalyticsProps {
  analytics: AdminAnalyticsPayload;
  isBn?: boolean;
  isRefreshing?: boolean;
  onJumpTab?: (tab: 'verifications' | 'disputes' | 'categories') => void;
  onFilterChange?: (filter: AnalyticsFilterSelection) => void;
}

const METHOD_LABELS: Record<string, string> = {
  BKASH: 'bKash',
  NAGAD: 'Nagad',
  ROCKET: 'Rocket',
  CARD: 'Card',
  COD: 'Cash',
  CASH: 'Cash',
  MOBILE_BANKING: 'Mobile Banking',
};

const METHOD_COLORS: Record<string, string> = {
  BKASH: 'bg-pink-500',
  NAGAD: 'bg-orange-500',
  ROCKET: 'bg-purple-500',
  CARD: 'bg-blue-500',
  COD: 'bg-emerald-500',
  CASH: 'bg-emerald-500',
};

const MONTH_OPTIONS = [
  { value: 1, label: 'Jan', labelBn: 'জানু' },
  { value: 2, label: 'Feb', labelBn: 'ফেব্রু' },
  { value: 3, label: 'Mar', labelBn: 'মার্চ' },
  { value: 4, label: 'Apr', labelBn: 'এপ্রিল' },
  { value: 5, label: 'May', labelBn: 'মে' },
  { value: 6, label: 'Jun', labelBn: 'জুন' },
  { value: 7, label: 'Jul', labelBn: 'জুলাই' },
  { value: 8, label: 'Aug', labelBn: 'আগস্ট' },
  { value: 9, label: 'Sep', labelBn: 'সেপ্টে' },
  { value: 10, label: 'Oct', labelBn: 'অক্টো' },
  { value: 11, label: 'Nov', labelBn: 'নভে' },
  { value: 12, label: 'Dec', labelBn: 'ডিসে' },
];

export const AdminBusinessAnalytics: React.FC<AdminBusinessAnalyticsProps> = ({
  analytics,
  isBn = false,
  isRefreshing = false,
  onJumpTab,
  onFilterChange,
}) => {
  const [granularity, setGranularity] = useState<'day' | 'month' | 'year'>('day');
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);
  const [chartMetric, setChartMetric] = useState<'revenue' | 'bookings'>('revenue');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  const [breakdownTab, setBreakdownTab] = useState<'payments' | 'categories'>('payments');

  const availableYears = analytics.availableYears || [2024, 2025, 2026];
  const defaultChartYear =
    analytics.activeFilter?.chartYear ||
    availableYears[availableYears.length - 1] ||
    2026;
  const selectedYear = analytics.activeFilter?.year ?? null;
  const selectedMonth = analytics.activeFilter?.month ?? null;
  const isFilteredScope = selectedYear !== null || selectedMonth !== null;

  const dailySlice = useMemo(() => {
    const full = analytics.dailySeries || [];
    return full.slice(-rangeDays);
  }, [analytics.dailySeries, rangeDays]);

  const monthlySeries = analytics.monthlySeries || [];
  const yearlySeries = analytics.yearlySeries || [];

  const activeSeries = useMemo(() => {
    if (granularity === 'month') {
      return monthlySeries.map((m) => ({
        key: m.key,
        label: m.label,
        subLabel: `${m.label} ${m.year}`,
        bookings: m.bookings,
        completed: m.completed,
        revenue: m.revenue,
        commission: m.commission,
        month: m.month,
        year: m.year,
      }));
    }
    if (granularity === 'year') {
      return yearlySeries.map((y) => ({
        key: String(y.year),
        label: y.label,
        subLabel: `${y.year}`,
        bookings: y.bookings,
        completed: y.completed,
        revenue: y.revenue,
        commission: y.commission,
        month: undefined,
        year: y.year,
      }));
    }
    return dailySlice.map((d) => ({
      key: d.date,
      label: d.label,
      subLabel: d.label,
      bookings: d.bookings,
      completed: d.completed,
      revenue: d.revenue,
      commission: d.commission,
      month: undefined,
      year: undefined,
    }));
  }, [granularity, dailySlice, monthlySeries, yearlySeries]);

  const seriesValues = useMemo(
    () =>
      activeSeries.map((pt) =>
        chartMetric === 'revenue' ? Number(pt.revenue || 0) : Number(pt.bookings || 0)
      ),
    [activeSeries, chartMetric]
  );

  const periodTotal = useMemo(
    () => seriesValues.reduce((acc, v) => acc + v, 0),
    [seriesValues]
  );

  const periodAverage = useMemo(
    () => (activeSeries.length > 0 ? periodTotal / activeSeries.length : 0),
    [periodTotal, activeSeries.length]
  );

  const maxSeriesValue = useMemo(() => {
    const peak = Math.max(...seriesValues, 0);
    return peak > 0 ? peak : chartMetric === 'revenue' ? 100 : 5;
  }, [seriesValues, chartMetric]);

  const selectedBarIdx = useMemo(() => {
    if (granularity === 'month' && selectedMonth) {
      return activeSeries.findIndex((pt) => pt.month === selectedMonth);
    }
    if (granularity === 'year' && selectedYear) {
      return activeSeries.findIndex((pt) => pt.year === selectedYear);
    }
    return -1;
  }, [granularity, selectedMonth, selectedYear, activeSeries]);

  const activeHoverIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < activeSeries.length
      ? hoveredIdx
      : selectedBarIdx >= 0
        ? selectedBarIdx
        : activeSeries.length > 0
          ? activeSeries.length - 1
          : null;

  const activePoint = activeHoverIdx !== null ? activeSeries[activeHoverIdx] : null;

  const handleGranularitySwitch = (nextMode: 'day' | 'month' | 'year') => {
    setGranularity(nextMode);
    setHoveredIdx(null);
    if (!onFilterChange) return;
    if (nextMode === 'day') {
      onFilterChange({ view: 'all' });
    } else if (nextMode === 'month') {
      onFilterChange({ view: 'month', year: selectedYear || defaultChartYear, month: undefined });
    } else {
      onFilterChange({ view: 'year', year: undefined, month: undefined });
    }
  };

  const handleYearSelect = (yr: number | null) => {
    setHoveredIdx(null);
    if (!onFilterChange) return;
    if (granularity === 'month') {
      onFilterChange({
        view: 'month',
        year: yr || defaultChartYear,
        month: selectedMonth || undefined,
      });
    } else {
      onFilterChange({
        view: 'year',
        year: yr || undefined,
        month: undefined,
      });
    }
  };

  const handleMonthSelect = (m: number | null) => {
    setHoveredIdx(null);
    if (!onFilterChange) return;
    onFilterChange({
      view: 'month',
      year: selectedYear || defaultChartYear,
      month: m || undefined,
    });
  };

  const handleResetFilters = () => {
    setHoveredIdx(null);
    if (!onFilterChange) return;
    if (granularity === 'month') {
      onFilterChange({ view: 'month', year: defaultChartYear, month: undefined });
    } else if (granularity === 'year') {
      onFilterChange({ view: 'year', year: undefined, month: undefined });
    } else {
      onFilterChange({ view: 'all' });
    }
  };

  // Daily SVG Line Chart coordinates
  const svgW = 640;
  const svgH = 190;
  const padX = 16;
  const padTop = 18;
  const padBottom = 14;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padTop - padBottom;

  const chartCoords = useMemo(() => {
    if (granularity !== 'day' || activeSeries.length === 0) return [];
    return activeSeries.map((pt, idx) => {
      const val = chartMetric === 'revenue' ? Number(pt.revenue || 0) : Number(pt.bookings || 0);
      const x =
        activeSeries.length === 1
          ? padX + plotW / 2
          : padX + (idx / (activeSeries.length - 1)) * plotW;
      const y = padTop + plotH - (val / maxSeriesValue) * plotH;
      return { x, y, val, pt };
    });
  }, [granularity, activeSeries, chartMetric, maxSeriesValue, plotW, plotH]);

  const linePath = useMemo(() => {
    if (chartCoords.length === 0) return '';
    return chartCoords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
  }, [chartCoords]);

  const areaPath = useMemo(() => {
    if (chartCoords.length === 0) return '';
    const baseY = padTop + plotH;
    const first = chartCoords[0];
    const last = chartCoords[chartCoords.length - 1];
    return `${linePath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
  }, [chartCoords, linePath, plotH]);

  // Booking status funnel segments for Donut Chart
  const statusMap = analytics.statusBreakdown || {};
  const totalBookings = Math.max(
    analytics.totalBookings || 0,
    Object.values(statusMap).reduce((a, b) => a + (b || 0), 0)
  );
  const completedCount = statusMap.COMPLETED ?? analytics.completedBookings ?? 0;
  const activeCount =
    (statusMap.ACCEPTED || 0) + (statusMap.ON_THE_WAY || 0) + (statusMap.IN_PROGRESS || 0);
  const pendingCount = statusMap.PENDING || 0;
  const cancelledCount = (statusMap.CANCELLED || 0) + (statusMap.DISPUTED || 0);

  const funnelSegments = [
    {
      id: 'COMPLETED',
      label: isBn ? 'সম্পন্ন' : 'Completed',
      count: completedCount,
      stroke: '#10b981',
      dot: 'bg-emerald-500',
    },
    {
      id: 'ACTIVE',
      label: isBn ? 'চলমান' : 'Active / In Progress',
      count: activeCount,
      stroke: '#3b82f6',
      dot: 'bg-blue-500',
    },
    {
      id: 'PENDING',
      label: isBn ? 'অপেক্ষমাণ' : 'Pending',
      count: pendingCount,
      stroke: '#f59e0b',
      dot: 'bg-amber-500',
    },
    {
      id: 'CANCELLED',
      label: isBn ? 'বাতিল / ডিসপিউট' : 'Cancelled / Disputed',
      count: cancelledCount,
      stroke: '#f43f5e',
      dot: 'bg-rose-500',
    },
  ];

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const segmentTotal = funnelSegments.reduce((sum, seg) => sum + seg.count, 0);
  let cumulativeFraction = 0;

  const paymentMethods = analytics.paymentMethods || [];
  const totalPaymentVolume = paymentMethods.reduce((sum, m) => sum + m.amount, 0);
  const topCategories = analytics.topCategories || [];
  const maxCategoryBookings = Math.max(...topCategories.map((c) => c.bookings), 1);

  const completionRate =
    analytics.completionRate ??
    (totalBookings > 0 ? Number(((completedCount / totalBookings) * 100).toFixed(1)) : 0);
  const avgOrderValue = analytics.averageOrderValue ?? 0;
  const pendingVerifications = analytics.pendingVerifications ?? 0;
  const openDisputes = analytics.openDisputes ?? 0;

  const scopeBadgeText = useMemo(() => {
    if (selectedMonth && (selectedYear || defaultChartYear)) {
      const mObj = MONTH_OPTIONS.find((m) => m.value === selectedMonth);
      return `${isBn ? mObj?.labelBn : mObj?.label} ${selectedYear || defaultChartYear}`;
    }
    if (selectedYear) {
      return `${selectedYear}`;
    }
    return isBn ? 'সব সময়' : 'All Time';
  }, [selectedMonth, selectedYear, defaultChartYear, isBn]);

  const unitLabel =
    granularity === 'month'
      ? isBn
        ? 'মাস'
        : 'mo'
      : granularity === 'year'
        ? isBn
          ? 'বছর'
          : 'yr'
        : isBn
          ? 'দিন'
          : 'day';

  return (
    <div className={`space-y-4 transition-opacity ${isRefreshing ? 'opacity-75' : 'opacity-100'}`}>
      {/* Scope & Period Control Bar */}
      <div className="px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Granularity Switcher: Daily | Month-wise | Year-wise */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {[
              { id: 'day' as const, label: isBn ? 'দৈনিক' : 'Daily' },
              { id: 'month' as const, label: isBn ? 'মাসভিত্তিক' : 'Month-wise' },
              { id: 'year' as const, label: isBn ? 'বছরভিত্তিক' : 'Year-wise' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => handleGranularitySwitch(mode.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  granularity === mode.id
                    ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Explicit Dropdown Selectors for Year / Month */}
          {granularity === 'month' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select Year"
                value={selectedYear || defaultChartYear}
                onChange={(e) => handleYearSelect(Number(e.target.value))}
                className="h-8 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select Month"
                value={selectedMonth || ''}
                onChange={(e) => handleMonthSelect(e.target.value ? Number(e.target.value) : null)}
                className="h-8 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                <option value="">{isBn ? 'সব মাস (১২ মাস)' : 'All Months'}</option>
                {MONTH_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {isBn ? m.labelBn : m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {granularity === 'year' && (
            <select
              aria-label="Select Year Filter"
              value={selectedYear || ''}
              onChange={(e) => handleYearSelect(e.target.value ? Number(e.target.value) : null)}
              className="h-8 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="">{isBn ? 'সব বছর' : 'All Years'}</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Active Scope Badge + Clear */}
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 font-semibold">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isBn ? 'প্রদর্শিত:' : 'Scope:'} {scopeBadgeText}
            </span>
          </span>
          {isFilteredScope && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={isBn ? 'ফিল্টার রিসেট করুন' : 'Clear period filter'}
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isBn ? 'রিসেট' : 'Reset'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Business Health Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="px-4 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3 shadow-xs">
          <div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'কাজ সম্পন্ন হার' : 'Completion Rate'}
            </span>
            <p className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {completionRate}%
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        <div className="px-4 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3 shadow-xs">
          <div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'গড় অর্ডার মূল্য' : 'Avg Order Value'}
            </span>
            <p className="text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-0.5">
              ৳{avgOrderValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
            <TakaIcon size="sm" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onJumpTab?.(openDisputes > 0 ? 'disputes' : 'verifications')}
          className="px-4 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] hover:border-amber-500/40 flex items-center justify-between gap-3 shadow-xs text-left transition-colors cursor-pointer"
        >
          <div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'অ্যাকশন কিউ' : 'Action Queue'}
            </span>
            <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {pendingVerifications} {isBn ? 'ভেরিফিকেশন' : 'verifications'} • {openDisputes}{' '}
              {isBn ? 'ডিসপিউট' : 'disputes'}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
        </button>
      </div>

      {/* Main Dynamic Chart (Daily Trend / Month-wise Bars / Year-wise Bars) */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {granularity === 'month'
                  ? chartMetric === 'revenue'
                    ? isBn
                      ? `মাসভিত্তিক আয় (${selectedYear || defaultChartYear})`
                      : `Month-wise Revenue (${selectedYear || defaultChartYear})`
                    : isBn
                      ? `মাসভিত্তিক বুকিং (${selectedYear || defaultChartYear})`
                      : `Month-wise Bookings (${selectedYear || defaultChartYear})`
                  : granularity === 'year'
                    ? chartMetric === 'revenue'
                      ? isBn
                        ? 'বছরভিত্তিক আয় বিশ্লেষণ'
                        : 'Year-wise Revenue Performance'
                      : isBn
                        ? 'বছরভিত্তিক বুকিং বিশ্লেষণ'
                        : 'Year-wise Booking Volume'
                    : chartMetric === 'revenue'
                      ? isBn
                        ? `দৈনিক আয় (${rangeDays} দিন)`
                        : `Revenue & Commission Trend (${rangeDays}D)`
                      : isBn
                        ? `দৈনিক বুকিং (${rangeDays} দিন)`
                        : `Daily Booking Volume (${rangeDays}D)`}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {chartMetric === 'revenue'
                ? `${isBn ? 'মোট' : 'Total'}: ৳${periodTotal.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} • ${isBn ? 'গড়/' : 'Avg/'}${unitLabel}: ৳${periodAverage.toFixed(2)}`
                : `${isBn ? 'মোট বুকিং' : 'Total Bookings'}: ${periodTotal} • ${
                    isBn ? 'গড়/' : 'Avg/'
                  }${unitLabel}: ${periodAverage.toFixed(1)}`}
              {granularity !== 'day' && (
                <span className="ml-2 text-amber-600 dark:text-amber-400 font-medium">
                  ({isBn ? 'বিস্তারিত দেখতে বারে ক্লিক করুন' : 'Click any bar to filter all charts'})
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Metric Toggle */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setChartMetric('revenue')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  chartMetric === 'revenue'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isBn ? 'আয় (৳)' : 'Revenue'}
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('bookings')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  chartMetric === 'bookings'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isBn ? 'বুকিং' : 'Bookings'}
              </button>
            </div>

            {/* Day Range Toggle (only in Daily mode) */}
            {granularity === 'day' && (
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {([7, 14, 30] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      setRangeDays(days);
                      setHoveredIdx(null);
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold transition-all cursor-pointer ${
                      rangeDays === days
                        ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {days}D
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Active Point Telemetry Bar */}
        {activePoint && (
          <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{activePoint.subLabel}</span>
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] tabular-nums">
              <span className="text-slate-600 dark:text-slate-300">
                {isBn ? 'আয়:' : 'Revenue:'}{' '}
                <strong className="text-slate-900 dark:text-white">
                  ৳{activePoint.revenue.toFixed(2)}
                </strong>
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                {isBn ? 'কমিশন:' : 'Fee:'}{' '}
                <strong className="text-amber-600 dark:text-amber-400">
                  ৳{activePoint.commission.toFixed(2)}
                </strong>
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                {isBn ? 'বুকিং:' : 'Jobs:'}{' '}
                <strong className="text-blue-600 dark:text-blue-400">
                  {activePoint.bookings}
                </strong>{' '}
                ({activePoint.completed} {isBn ? 'সম্পন্ন' : 'done'})
              </span>
            </div>
          </div>
        )}

        {/* Chart Body: Interactive SVG Line (Daily) vs Interactive Clickable Columns (Month/Year) */}
        {activeSeries.length === 0 ? (
          <div className="h-44 flex items-center justify-center text-xs text-slate-400">
            {isBn ? 'কোনো ট্রেন্ড ডেটা পাওয়া যায়নি' : 'No time-series activity recorded yet.'}
          </div>
        ) : granularity === 'day' ? (
          <div className="relative">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-44 sm:h-52 overflow-visible select-none"
              role="img"
              aria-label="Daily business analytics trend chart"
            >
              <defs>
                <linearGradient id="voltfixAnalyticsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={chartMetric === 'revenue' ? '#f59e0b' : '#3b82f6'}
                    stopOpacity="0.28"
                  />
                  <stop
                    offset="100%"
                    stopColor={chartMetric === 'revenue' ? '#f59e0b' : '#3b82f6'}
                    stopOpacity="0.01"
                  />
                </linearGradient>
              </defs>

              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padTop + plotH * (1 - frac);
                return (
                  <line
                    key={frac}
                    x1={padX}
                    x2={svgW - padX}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-200/80 dark:text-slate-800"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                );
              })}

              <path d={areaPath} fill="url(#voltfixAnalyticsFill)" />
              <path
                d={linePath}
                fill="none"
                stroke={chartMetric === 'revenue' ? '#f59e0b' : '#3b82f6'}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {chartCoords.map(({ x, y, pt }, idx) => {
                const isActive = activeHoverIdx === idx;
                const bandWidth =
                  activeSeries.length > 1 ? plotW / (activeSeries.length - 1) : plotW;
                return (
                  <g
                    key={pt.key}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                    className="cursor-pointer"
                  >
                    {isActive && (
                      <line
                        x1={x}
                        x2={x}
                        y1={padTop}
                        y2={padTop + plotH}
                        stroke={chartMetric === 'revenue' ? '#f59e0b' : '#3b82f6'}
                        strokeOpacity="0.35"
                        strokeDasharray="3 3"
                        strokeWidth="1.5"
                      />
                    )}
                    <rect
                      x={x - bandWidth / 2}
                      y={0}
                      width={Math.max(bandWidth, 12)}
                      height={svgH}
                      fill="transparent"
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={isActive ? 5.5 : activeSeries.length <= 14 ? 3 : 2}
                      fill={chartMetric === 'revenue' ? '#f59e0b' : '#3b82f6'}
                      stroke="#ffffff"
                      strokeWidth={isActive ? 2 : 1.25}
                      className="transition-all duration-150"
                    />
                  </g>
                );
              })}
            </svg>

            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 px-2 mt-1">
              <span>{activeSeries[0]?.label}</span>
              <span>{activeSeries[Math.floor(activeSeries.length / 2)]?.label}</span>
              <span>{activeSeries[activeSeries.length - 1]?.label}</span>
            </div>
          </div>
        ) : (
          /* Month-wise & Year-wise Interactive Column Bar Chart */
          <div className="pt-2 overflow-x-auto">
            <div className={granularity === 'month' ? 'min-w-[460px]' : 'w-full'}>
              <div
                className="grid items-end gap-2 sm:gap-3 h-48 sm:h-52 pt-6 pb-2 border-b border-slate-200/80 dark:border-slate-800"
                style={{ gridTemplateColumns: `repeat(${activeSeries.length}, minmax(0, 1fr))` }}
              >
                {activeSeries.map((pt, idx) => {
                  const rawVal =
                    chartMetric === 'revenue' ? Number(pt.revenue || 0) : Number(pt.bookings || 0);
                  const heightPct = rawVal > 0 ? Math.max((rawVal / maxSeriesValue) * 100, 8) : 3;
                  const isSelected =
                    (granularity === 'month' && selectedMonth === pt.month) ||
                    (granularity === 'year' && selectedYear === pt.year);
                  const isHovered = activeHoverIdx === idx;
                  const barBaseColor =
                    chartMetric === 'revenue'
                      ? isSelected
                        ? 'bg-amber-500 ring-2 ring-amber-400/50'
                        : isHovered
                          ? 'bg-amber-400'
                          : rawVal > 0
                            ? 'bg-amber-500/80'
                            : 'bg-slate-200 dark:bg-slate-800'
                      : isSelected
                        ? 'bg-blue-600 ring-2 ring-blue-400/50'
                        : isHovered
                          ? 'bg-blue-500'
                          : rawVal > 0
                            ? 'bg-blue-500/80'
                            : 'bg-slate-200 dark:bg-slate-800';

                  return (
                    <button
                      key={pt.key}
                      type="button"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onClick={() => {
                        setHoveredIdx(idx);
                        if (granularity === 'month' && pt.month) {
                          handleMonthSelect(selectedMonth === pt.month ? null : pt.month);
                        } else if (granularity === 'year' && pt.year) {
                          handleYearSelect(selectedYear === pt.year ? null : pt.year);
                        }
                      }}
                      aria-label={`Filter by ${pt.subLabel}`}
                      className="h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer focus:outline-none"
                    >
                      <span
                        className={`text-[10px] font-mono tabular-nums transition-opacity ${
                          rawVal > 0 || isSelected || isHovered
                            ? 'text-slate-700 dark:text-slate-200 font-semibold opacity-100'
                            : 'opacity-0 group-hover:opacity-80 text-slate-400'
                        }`}
                      >
                        {chartMetric === 'revenue'
                          ? rawVal >= 1000
                            ? `৳${(rawVal / 1000).toFixed(1)}k`
                            : `৳${rawVal.toFixed(0)}`
                          : rawVal}
                      </span>
                      <div className="w-full max-w-[38px] flex-1 flex items-end justify-center">
                        <div
                          className={`w-full rounded-t-lg transition-all duration-300 ${barBaseColor}`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div
                className="grid gap-2 sm:gap-3 pt-2"
                style={{ gridTemplateColumns: `repeat(${activeSeries.length}, minmax(0, 1fr))` }}
              >
                {activeSeries.map((pt, idx) => {
                  const isSelected =
                    (granularity === 'month' && selectedMonth === pt.month) ||
                    (granularity === 'year' && selectedYear === pt.year);
                  return (
                    <button
                      key={pt.key}
                      type="button"
                      onClick={() => {
                        setHoveredIdx(idx);
                        if (granularity === 'month' && pt.month) {
                          handleMonthSelect(selectedMonth === pt.month ? null : pt.month);
                        } else if (granularity === 'year' && pt.year) {
                          handleYearSelect(selectedYear === pt.year ? null : pt.year);
                        }
                      }}
                      className={`text-[10px] sm:text-[11px] font-mono text-center py-0.5 rounded-md transition-colors cursor-pointer truncate ${
                        isSelected
                          ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 font-bold'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {pt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom 2-Column Split: Booking Status Donut + Payment / Category Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Card 1: Booking Funnel & Status Donut */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-500 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isBn ? 'বুকিং স্ট্যাটাস বিশ্লেষণ' : 'Booking Funnel Breakdown'}
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {totalBookings} {isBn ? 'মোট' : 'total'} • {scopeBadgeText}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            {/* Donut SVG */}
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90">
                <circle
                  cx="64"
                  cy="64"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-100 dark:text-slate-800"
                  strokeWidth="14"
                />
                {segmentTotal > 0 &&
                  funnelSegments.map((seg) => {
                    if (seg.count <= 0) return null;
                    const fraction = seg.count / segmentTotal;
                    const dashLength = fraction * circumference;
                    const dashOffset = -cumulativeFraction * circumference;
                    cumulativeFraction += fraction;
                    const dimmed = hoveredSegment && hoveredSegment !== seg.id;
                    return (
                      <circle
                        key={seg.id}
                        cx="64"
                        cy="64"
                        r={radius}
                        fill="none"
                        stroke={seg.stroke}
                        strokeWidth={hoveredSegment === seg.id ? 17 : 14}
                        strokeDasharray={`${dashLength} ${circumference - dashLength}`}
                        strokeDashoffset={dashOffset}
                        strokeOpacity={dimmed ? 0.35 : 1}
                        onMouseEnter={() => setHoveredSegment(seg.id)}
                        onMouseLeave={() => setHoveredSegment(null)}
                        className="transition-all duration-200 cursor-pointer"
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-base font-extrabold font-mono text-slate-900 dark:text-white tabular-nums">
                  {completionRate}%
                </span>
                <span className="text-[10px] text-slate-400">
                  {isBn ? 'সম্পন্ন' : 'Done'}
                </span>
              </div>
            </div>

            {/* Interactive Status Legend */}
            <div className="flex-1 w-full space-y-2">
              {funnelSegments.map((seg) => {
                const pct = segmentTotal > 0 ? Math.round((seg.count / segmentTotal) * 100) : 0;
                const active = hoveredSegment === seg.id;
                return (
                  <div
                    key={seg.id}
                    onMouseEnter={() => setHoveredSegment(seg.id)}
                    onMouseLeave={() => setHoveredSegment(null)}
                    className={`px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs transition-colors cursor-default ${
                      active ? 'bg-slate-100 dark:bg-slate-800/80' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <span className={`w-2.5 h-2.5 rounded-full ${seg.dot} shrink-0`} />
                      <span className="font-medium">{seg.label}</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {seg.count}{' '}
                      <span className="text-[11px] font-normal text-slate-400">({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Card 2: Payment Channels & Top Categories */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {breakdownTab === 'payments' ? (
                <CreditCard className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <Layers className="w-4 h-4 text-amber-500 shrink-0" />
              )}
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {breakdownTab === 'payments'
                  ? isBn
                    ? 'পেমেন্ট চ্যানেলসমূহ'
                    : 'Payment Channels'
                  : isBn
                    ? 'জনপ্রিয় ক্যাটাগরি'
                    : 'Top Service Categories'}
              </h3>
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setBreakdownTab('payments')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  breakdownTab === 'payments'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isBn ? 'পেমেন্ট' : 'Payments'}
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab('categories')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  breakdownTab === 'categories'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isBn ? 'ক্যাটাগরি' : 'Categories'}
              </button>
            </div>
          </div>

          {breakdownTab === 'payments' ? (
            paymentMethods.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                {isBn
                  ? 'নির্বাচিত সময়ে কোনো সম্পন্ন পেমেন্ট নেই।'
                  : `No completed payments recorded for ${scopeBadgeText}.`}
              </p>
            ) : (
              <div className="space-y-3">
                {paymentMethods.map((item) => {
                  const pct =
                    totalPaymentVolume > 0
                      ? Math.round((item.amount / totalPaymentVolume) * 100)
                      : 0;
                  const barColor = METHOD_COLORS[item.method] || 'bg-amber-500';
                  return (
                    <div key={item.method} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {METHOD_LABELS[item.method] || item.method}
                        </span>
                        <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                          ৳{item.amount.toFixed(0)}{' '}
                          <span className="text-[11px] text-slate-400">
                            ({item.count} • {pct}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor} transition-all duration-500`}
                          style={{ width: `${Math.max(pct, 4)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : topCategories.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              {isBn
                ? 'নির্বাচিত সময়ে কোনো ক্যাটাগরি ডেটা নেই।'
                : `No category bookings recorded for ${scopeBadgeText}.`}
            </p>
          ) : (
            <div className="space-y-3">
              {topCategories.map((cat) => {
                const widthPct = Math.round((cat.bookings / maxCategoryBookings) * 100);
                return (
                  <div key={cat.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {cat.name}
                      </span>
                      <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                        {cat.bookings} {isBn ? 'কাজ' : 'jobs'}{' '}
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                          ({cat.completed} {isBn ? 'সম্পন্ন' : 'done'})
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all duration-500"
                        style={{ width: `${Math.max(widthPct, 6)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
