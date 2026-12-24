import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { bookingService } from '../services/booking.service';
import { Booking } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { UserAvatar } from '../components/common/UserAvatar';
import { formatBdDateTime } from '../utils/dateTime';
import {
  getBookingActivityDate,
  isAutoDiscardedBooking,
  sortPreviousActivityStack,
} from '../utils/bookingUtils';
import {
  Search,
  ArrowLeft,
  ArrowUpRight,
  MessageSquare,
  Calendar,
  MapPin,
  X,
} from 'lucide-react';

export const PreviousActivityPage: React.FC = () => {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const isBn = language === 'bn';
  const isElectrician = user?.role === 'SERVICE_PROVIDER';
  const dashboardPath = isElectrician ? '/service-provider/dashboard' : '/dashboard';
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'CANCELLED'>('ALL');

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      navigate('/admin', { replace: true });
      return;
    }
    setLoading(true);
    bookingService
      .getMyBookings()
      .then((data) => {
        const previousOnly = sortPreviousActivityStack(
          data.filter((b) => ['COMPLETED', 'CANCELLED'].includes(b.status))
        );
        setBookings(previousOnly);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [user?.role, navigate]);

  const completedCount = bookings.filter((b) => b.status === 'COMPLETED').length;
  const cancelledCount = bookings.filter((b) => b.status === 'CANCELLED').length;

  const filteredBookings = bookings.filter((b) => {
    const matchesFilter = statusFilter === 'ALL' || b.status === statusFilter;
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      b.bookingNumber?.toLowerCase().includes(query) ||
      b.problemDescription?.toLowerCase().includes(query) ||
      b.electrician?.user?.name?.toLowerCase().includes(query) ||
      b.customer?.name?.toLowerCase().includes(query) ||
      b.addressCity?.toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#080B12] text-slate-900 dark:text-slate-100 py-8 sm:py-10 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="w-full max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => navigate(dashboardPath)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 stroke-[1.75]" />
              <span>{t('backToDashboard')}</span>
            </button>
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-950 dark:text-white">
              {t('prevActivityTitle')}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t('prevActivitySubtitle')}
            </p>
          </div>

          {/* Compact Inline Metrics */}
          <div className="inline-flex items-center gap-4 px-4 py-2 rounded-xl bg-white dark:bg-[#101521] border border-slate-200/80 dark:border-white/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.03)] text-xs tabular-nums self-start sm:self-auto">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">{isBn ? 'মোট' : 'Total'}</span>
              <span className="font-semibold text-slate-950 dark:text-white">{bookings.length}</span>
            </div>
            <span className="h-3.5 w-px bg-slate-200 dark:bg-white/10" />
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="text-slate-500 dark:text-slate-400">{isBn ? 'সম্পন্ন' : 'Completed'}</span>
              <span className="font-semibold text-slate-950 dark:text-white">{completedCount}</span>
            </div>
            <span className="h-3.5 w-px bg-slate-200 dark:bg-white/10" />
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              <span className="text-slate-500 dark:text-slate-400">{isBn ? 'বাতিল' : 'Cancelled'}</span>
              <span className="font-semibold text-slate-950 dark:text-white">{cancelledCount}</span>
            </div>
          </div>
        </div>

        {/* Modern Segmented Filter + Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/60 dark:bg-white/[0.05] border border-slate-200/60 dark:border-white/[0.06] self-start">
            {(
              [
                { key: 'ALL', label: t('filterAll', { count: bookings.length }) },
                { key: 'COMPLETED', label: t('filterCompleted', { count: completedCount }) },
                { key: 'CANCELLED', label: t('filterCancelled', { count: cancelledCount }) },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer tabular-nums ${active
                    ? 'bg-white dark:bg-[#182032] text-slate-950 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-72">
            <Search className="w-4 h-4 stroke-[1.75] text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={isBn ? 'অর্ডার বা নাম খুঁজুন' : 'Search orders or names'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-10 pl-10 pr-9 rounded-xl bg-white dark:bg-[#101521] border border-slate-200/90 dark:border-white/[0.08] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5 stroke-[1.75]" />
              </button>
            )}
          </div>
        </div>

        {/* Modern Activity Cards */}
        {loading ? (
          <LoadingSpinner label={isBn ? 'তালিকা লোড হচ্ছে' : 'Loading history'} />
        ) : filteredBookings.length === 0 ? (
          <EmptyState
            title={
              bookings.length === 0
                ? isBn
                  ? 'কোনো পূর্ববর্তী কার্যক্রম নেই'
                  : 'No previous activity'
                : isBn
                  ? 'কোনো মিল পাওয়া যায়নি'
                  : 'No matching records'
            }
            description={
              bookings.length === 0
                ? isBn
                  ? 'আপনার সম্পন্ন বা বাতিল হওয়া অর্ডারগুলো এখানে দেখা যাবে।'
                  : 'Completed and cancelled bookings will appear here.'
                : isBn
                  ? 'অন্য ফিল্টার বা শব্দ দিয়ে চেষ্টা করুন।'
                  : 'Try adjusting your filter or search term.'
            }
            action={
              <Link to={dashboardPath} className="btn-primary !text-xs !py-2 !px-4">
                {t('backToDashboard')}
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredBookings.map((b) => {
              const isCompleted = b.status === 'COMPLETED';
              const counterpartName = isElectrician
                ? b.customer?.name || (isBn ? 'গ্রাহক' : 'Customer')
                : b.electrician?.user?.name || (isBn ? 'স্পেশালিস্ট' : 'Specialist');
              const counterpartAvatar = isElectrician
                ? b.customer?.avatarUrl
                : b.electrician?.user?.avatarUrl;

              return (
                <div
                  key={b.id}
                  className="group p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#101521] border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20 shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  {/* Left: Avatar + Order Details */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <UserAvatar
                      name={counterpartName}
                      avatarUrl={counterpartAvatar}
                      className="w-10 h-10 rounded-xl text-xs shrink-0 mt-0.5"
                    />

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${isCompleted
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                            }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${isCompleted ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                          />
                          {isCompleted
                            ? isBn
                              ? 'সম্পন্ন'
                              : 'Completed'
                            : isAutoDiscardedBooking(b)
                              ? isBn
                                ? 'স্বয়ংক্রিয় বাতিল (১ ঘণ্টা)'
                                : 'Auto-Discarded (1h timeout)'
                              : isBn
                                ? 'বাতিল'
                                : 'Cancelled'}
                        </span>

                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          #{b.bookingNumber}
                        </span>

                        {b.isEmergency && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400">
                            {isBn ? 'জরুরি' : 'Emergency'}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm sm:text-[15px] font-semibold text-slate-950 dark:text-white truncate">
                        {b.problemDescription}
                      </h3>

                      {b.cancellationReason && b.status === 'CANCELLED' && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">
                          {t('cancellationReason')} {b.cancellationReason}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {counterpartName}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 stroke-[1.5] text-slate-400" />
                          {formatBdDateTime(getBookingActivityDate(b))}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 stroke-[1.5] text-slate-400" />
                          {b.addressCity}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Amount + Actions */}
                  <div className="shrink-0 flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-white/[0.06]">
                    {b.invoice?.totalAmount != null && (
                      <div className="text-right pr-1">
                        <span className="text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                          ৳{Math.round(Number(b.invoice.totalAmount)).toLocaleString('en-US')}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      <Link
                        to={`/bookings/${b.id}?chat=true`}
                        className="h-9 px-3 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-white/[0.05] hover:bg-slate-200/70 dark:hover:bg-white/[0.1] flex items-center gap-1.5 transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5 stroke-[1.75] text-slate-500 dark:text-slate-400" />
                        <span>{t('chatHistory')}</span>
                      </Link>

                      <Link
                        to={`/bookings/${b.id}`}
                        className="h-9 px-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs font-medium flex items-center gap-1 transition-colors"
                      >
                        <span>{t('viewOrder')}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.75]" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
