import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { bookingService } from '../services/booking.service';
import { electricianService } from '../services/electrician.service';
import { Booking, ElectricianProfile, Category } from '../types';
import { getLocalizedCategoryName } from '../utils/categoryLabel';
import { UserAvatar } from '../components/common/UserAvatar';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { InvoiceModal } from '../components/invoice/InvoiceModal';
import { LocationPickerMap } from '../components/maps/LocationPickerMap';
import { useChat } from '../contexts/ChatContext';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { formatBdDateTime, toBdIsoString, validateDdMmYyyy } from '../utils/dateTime';
import {
  formatAutoDiscardCountdown,
  getBookingActivityDate,
  getBookingAgreedAmount,
  getBookingTotalWithFee,
  getDirectBookingRate,
  getPendingAutoDiscardRemainingMs,
  isAutoDiscardedBooking,
  isBidBooking,
  sortPreviousActivityStack,
} from '../utils/bookingUtils';
import { WorkDurationTimer } from '../components/booking/WorkDurationTimer';
import {
  Calendar,
  Clock,
  MapPin,
  Plus,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Search,
  Loader2,
  MessageSquare,
  History,
  CreditCard,
  Heart,
  ClipboardList,
  ArrowUpRight,
  X,
  XCircle,
} from 'lucide-react';

export const CustomerDashboard: React.FC = () => {
  const { user } = useAuth();
  const { unreadByBooking, openChat } = useChat();
  const { t, language } = useLanguage();
  const isBn = language === 'bn';
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'bookings' | 'open-requests' | 'new-request' | 'previous-activity'>('bookings');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const [historySearch, setHistorySearch] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [favorites, setFavorites] = useState<ElectricianProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [payModalBooking, setPayModalBooking] = useState<Booking | null>(null);
  const [quoteSortOrder, setQuoteSortOrder] = useState<'LATEST' | 'PRICE_ASC' | 'PRICE_DESC'>('LATEST');
  const [dismissedRejections, setDismissedRejections] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('voltfix_dismissed_rejections');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const dismissRejectionNotice = (bookingId: string) => {
    setDismissedRejections((prev) => {
      const next = prev.includes(bookingId) ? prev : [...prev, bookingId];
      try {
        localStorage.setItem('voltfix_dismissed_rejections', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Open request form state
  const [openProblem, setOpenProblem] = useState('');
  const [openStreet, setOpenStreet] = useState('');
  const [openCity, setOpenCity] = useState('');
  const [openPhone, setOpenPhone] = useState('');
  const [openLat, setOpenLat] = useState<number>(23.7925);
  const [openLng, setOpenLng] = useState<number>(90.4078);
  const [showOpenMapPicker, setShowOpenMapPicker] = useState(false);
  const [openDate, setOpenDate] = useState('');
  const [openTime, setOpenTime] = useState('10:00');
  const [openDateError, setOpenDateError] = useState<string | null>(null);
  const [openCategoryId, setOpenCategoryId] = useState('');
  const [openBudget, setOpenBudget] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [openFormError, setOpenFormError] = useState<string | null>(null);
  const [createdRequestNumber, setCreatedRequestNumber] = useState<string | null>(null);
  const [isEmergency, setIsEmergency] = useState(false);
  const [submittingOpen, setSubmittingOpen] = useState(false);
  const [openSuccess, setOpenSuccess] = useState(false);
  const [acceptingQuoteId, setAcceptingQuoteId] = useState<string | null>(null);
  const [acceptNotice, setAcceptNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchBookings = (silent = false) => {
    if (!silent) setLoading(true);
    bookingService
      .getMyBookings()
      .then(setBookings)
      .catch((err) => console.error(err))
      .finally(() => {
        if (!silent) setLoading(false);
      });
  };

  const fetchFavorites = () => {
    electricianService
      .getFavorites()
      .then(setFavorites)
      .catch(() => { });
  };

  useEffect(() => {
    fetchBookings();
    fetchFavorites();
    electricianService.getCategories().then(setCategories).catch(() => { });
    if (user?.id) {
      try {
        const raw = localStorage.getItem(`voltfix_saved_addresses_${user.id}`);
        if (raw) {
          const list = JSON.parse(raw) as Array<{ id: string; label: string; street: string; city: string; isDefault?: boolean }>;
          const def = list.find((a) => a.isDefault) || list[0];
          if (def) {
            if (!openStreet) setOpenStreet(def.street);
            if (!openCity) setOpenCity(def.city);
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    const interval = setInterval(() => fetchBookings(true), 4000);
    const onFocus = () => fetchBookings(true);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [user?.id]);

  useEffect(() => {
    if (user?.phone && !openPhone) {
      setOpenPhone(user.phone);
    }
  }, [user?.phone]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (
      tabParam === 'bookings' ||
      tabParam === 'open-requests' ||
      tabParam === 'new-request' ||
      tabParam === 'previous-activity'
    ) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const selectTab = (tab: 'bookings' | 'open-requests' | 'new-request' | 'previous-activity') => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === 'bookings') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next, { replace: true });
  };

  const handleRemoveFavorite = async (id: string) => {
    try {
      await electricianService.removeFavorite(id);
      setFavorites((prev) => prev.filter((f) => f.id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  const handlePostOpenRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateDdMmYyyy(openDate);
    if (!check.valid) {
      setOpenDateError(check.error || 'Use dd/mm/yyyy format.');
      return;
    }
    setOpenDateError(null);
    if (!openCategoryId) {
      setOpenFormError(isBn ? 'অনুগ্রহ করে একটি ক্যাটাগরি নির্বাচন করুন।' : 'Please select a service category.');
      return;
    }
    setOpenFormError(null);
    if (!openProblem || openProblem.length < 10) return;

    setSubmittingOpen(true);
    try {
      const scheduledAt = toBdIsoString(openDate, openTime || '10:00');
      const parsedBudget = openBudget.trim() ? Number(openBudget) : undefined;
      const created = await bookingService.createOpenRequest({
        problemDescription: openProblem,
        scheduledAt,
        isEmergency,
        categoryId: openCategoryId,
        estimatedPrice: parsedBudget && parsedBudget > 0 ? parsedBudget : undefined,
        addressStreet: openStreet,
        addressCity: openCity,
        addressLat: openLat,
        addressLng: openLng,
        customerPhone: openPhone,
      });

      setCreatedRequestNumber(created?.bookingNumber || null);
      setOpenSuccess(true);
      setOpenProblem('');
      setOpenDate('');
      setOpenBudget('');
      setOpenCategoryId('');
      fetchBookings();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingOpen(false);
    }
  };

  const handleAcceptQuote = async (bookingId: string, quoteId: string) => {
    setAcceptingQuoteId(quoteId);
    setAcceptNotice(null);
    try {
      await bookingService.acceptQuote(bookingId, quoteId);
      setAcceptNotice({
        type: 'success',
        message: 'Quote accepted successfully! Job moved to My Jobs.',
      });
      await fetchBookings();
      setTimeout(() => setAcceptNotice(null), 5000);
    } catch (err: any) {
      console.error(err);
      const errMsg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        'Failed to accept quote. Please try again.';
      setAcceptNotice({ type: 'error', message: errMsg });
    } finally {
      setAcceptingQuoteId(null);
    }
  };

  // Find active on-site technician job (keep completed unpaid jobs visible until paid)
  const activeJob = bookings.find(
    (b) =>
      ['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(b.status) ||
      (b.status === 'COMPLETED' && b.invoice?.status !== 'PAID')
  );

  // Present tasks exclude unaccepted customer requests (OPEN_REQUEST while PENDING);
  // those appear exclusively in the Quotes/Requests tab until a quote is accepted.
  const activeBookings = bookings.filter((b) => {
    if (b.type === 'OPEN_REQUEST' && b.status === 'PENDING') return false;
    if (!['COMPLETED', 'CANCELLED'].includes(b.status)) return true;
    return b.status === 'COMPLETED' && b.invoice?.status !== 'PAID';
  });
  const previousBookings = sortPreviousActivityStack(
    bookings.filter(
      (b) => b.status === 'CANCELLED' || (b.status === 'COMPLETED' && b.invoice?.status === 'PAID')
    )
  );

  const visibleRejectedBookings = bookings.filter(
    (b) =>
      b.status === 'CANCELLED' &&
      Boolean(b.cancelledBy_id && b.cancelledBy_id !== b.customerId) &&
      !dismissedRejections.includes(b.id)
  );

  const openRequestsList = bookings.filter(
    (b) => b.type === 'OPEN_REQUEST' && b.status === 'PENDING'
  );
  const totalReceivedQuotes = openRequestsList.reduce(
    (acc, b) => acc + (b.quotes?.length || 0),
    0
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 lg:px-10 transition-colors">
      <div className="w-full space-y-6 max-w-7xl mx-auto">

        {/* Two-Column Customer Workspace: Vertical Left Options Sidebar + Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Vertical Options Sidebar */}
          <aside className="lg:col-span-3 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs p-3 space-y-4">
            <div>
              <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {isBn ? 'গ্রাহক অপশনসমূহ' : 'Dashboard Options'}
              </p>
              <nav className="grid grid-cols-2 lg:grid-cols-1 gap-1.5 lg:gap-1">
                <button
                  type="button"
                  onClick={() => selectTab('bookings')}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${activeTab === 'bookings'
                    ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span className="truncate">{isBn ? 'আমার কাজ' : 'My Jobs'}</span>
                  </span>
                  {activeBookings.length > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold leading-none shrink-0 ${activeTab === 'bookings'
                        ? 'bg-white/20 text-white dark:bg-slate-950/15 dark:text-slate-950'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                    >
                      {activeBookings.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => selectTab('open-requests')}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${activeTab === 'open-requests'
                    ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <ClipboardList className="w-4 h-4 shrink-0" />
                    <span className="truncate">{isBn ? 'কোটসমূহ' : 'Quotes'}</span>
                  </span>
                  {totalReceivedQuotes > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold leading-none shrink-0 bg-amber-500 text-slate-950">
                      {totalReceivedQuotes}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => selectTab('new-request')}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${activeTab === 'new-request'
                    ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Plus className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t('requestService')}</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => selectTab('previous-activity')}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${activeTab === 'previous-activity'
                    ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <History className={`w-4 h-4 shrink-0 ${activeTab === 'previous-activity' ? '' : 'text-amber-500'}`} />
                    <span className="truncate">{isBn ? 'ইতিহাস' : 'History'}</span>
                  </span>
                  {previousBookings.length > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold leading-none shrink-0 ${activeTab === 'previous-activity'
                        ? 'bg-white/20 text-white dark:bg-slate-950/15 dark:text-slate-950'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                    >
                      {previousBookings.length}
                    </span>
                  )}
                </button>
              </nav>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] space-y-1">
              <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {isBn ? 'দ্রুত লিংক' : 'Quick Actions'}
              </p>
              <Link
                to="/search"
                className="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Search className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t('findSpecialists')}</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
            </div>
          </aside>

          {/* Right Main Content */}
          <div className="lg:col-span-9 space-y-6">
            {/* Live Service Spotlight Card (rendered ONLY when there is an active job) */}
            {activeJob && (
              <div className="p-5 rounded-2xl bg-white dark:bg-[#0D1322] border border-amber-500/30 shadow-xs relative overflow-hidden">
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {t('activeJobNumber', { number: activeJob.bookingNumber })}
                        </span>
                        <StatusBadge status={activeJob.status} />
                        <WorkDurationTimer
                          status={activeJob.status}
                          statusHistory={activeJob.statusHistory}
                          updatedAt={activeJob.updatedAt}
                          isBn={isBn}
                        />
                        {(() => {
                          const remMs = getPendingAutoDiscardRemainingMs(activeJob);
                          if (remMs === null) return null;
                          return (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                              <Clock className="w-3 h-3 shrink-0" />
                              {formatAutoDiscardCountdown(remMs, isBn)}
                            </span>
                          );
                        })()}
                        {activeJob.isEmergency && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                            {t('emergencyTag').toUpperCase()}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                        {activeJob.service?.title || activeJob.category?.name || activeJob.problemDescription}
                      </h3>
                      {activeJob.service?.title && activeJob.problemDescription && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">{activeJob.problemDescription}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <span className="inline-flex items-center gap-1 text-slate-800 dark:text-slate-200 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                          {activeJob.electrician?.user?.name || (isBn ? 'নির্ধারণের অপেক্ষায়' : 'Awaiting Pro')}
                        </span>
                        <span>•</span>
                        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                          {activeJob.invoice
                            ? `${isBn ? 'ইনভয়েস মোট' : 'Invoice'}: ৳${Math.round(Number(activeJob.invoice.totalAmount || 0)).toLocaleString('en-US')}`
                            : isBidBooking(activeJob)
                              ? `৳${Math.round(getBookingTotalWithFee(activeJob)).toLocaleString('en-US')}`
                              : `${isBn ? 'বেস রেট' : 'Base'}: ৳${Math.round(getDirectBookingRate(activeJob)).toLocaleString('en-US')}/hr`}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {formatBdDateTime(activeJob.scheduledAt)}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {activeJob.addressCity}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end gap-2 w-full md:w-auto">
                    {activeJob.electricianPhone && (
                      <a
                        href={`tel:${activeJob.electricianPhone}`}
                        className="btn-secondary !py-2 sm:!py-1.5 !px-3 text-xs justify-center"
                      >
                        {t('callPro')}
                      </a>
                    )}
                    {(() => {
                      const canChat = activeJob.status !== 'PENDING';
                      return (
                        <button
                          type="button"
                          disabled={!canChat}
                          onClick={() => canChat && openChat(activeJob.id, activeJob.electrician?.user?.name || 'Specialist', activeJob.electrician?.user?.avatarUrl)}
                          className={
                            canChat
                              ? 'btn-secondary !py-2 sm:!py-1.5 !px-3 text-xs flex items-center justify-center gap-1.5 relative cursor-pointer'
                              : 'px-3 py-2 sm:py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 opacity-60 cursor-not-allowed'
                          }
                          title={
                            canChat
                              ? 'Message assigned specialist'
                              : isBn
                                ? 'কাজ গ্রহণ করার পর চ্যাট চালু হবে'
                                : 'Chat unlocks once specialist accepts'
                          }
                        >
                          <MessageSquare className={`w-3.5 h-3.5 ${canChat ? 'text-blue-500' : 'text-slate-400'}`} />
                          <span>{t('messagePro')}</span>
                          {canChat && (unreadByBooking[activeJob.id] || 0) > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-extrabold animate-pulse">
                              {unreadByBooking[activeJob.id]}
                            </span>
                          )}
                        </button>
                      );
                    })()}
                    {activeJob.invoice?.status !== 'PAID' && (() => {
                      const hasPendingCash = Boolean(activeJob.payments?.some((p) => p.status === 'PENDING' && ['CASH', 'COD'].includes(p.method)));
                      const hasInvoice = Boolean(activeJob.invoice);
                      const canPay = activeJob.status === 'COMPLETED' && hasInvoice && !hasPendingCash;
                      const rateAmt = Math.round(getDirectBookingRate(activeJob));
                      return (
                        <button
                          type="button"
                          disabled={!canPay}
                          onClick={() => canPay && setPayModalBooking(activeJob)}
                          className={
                            canPay
                              ? 'btn-primary !py-2 sm:!py-1.5 !px-3 text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs'
                              : 'px-3 py-2 sm:py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 opacity-60 cursor-not-allowed'
                          }
                          title={
                            hasPendingCash
                              ? (isBn ? 'স্পেশালিস্টের নগদ নিশ্চিতকরণের অপেক্ষায়' : 'Cash payment pending specialist confirmation')
                              : canPay
                                ? 'Pay via SSLCommerz or Cash'
                                : activeJob.status !== 'COMPLETED'
                                  ? (isBn ? 'কাজ সম্পন্ন ও ইনভয়েস তৈরি হলে পেমেন্ট করা যাবে' : 'Available after specialist completes the job and issues an invoice')
                                  : (isBn ? 'স্পেশালিস্ট চূড়ান্ত ইনভয়েস দিলে পেমেন্ট করা যাবে' : 'Waiting for specialist to issue the final invoice')
                          }
                        >
                          <CreditCard className={`w-3.5 h-3.5 ${canPay ? 'text-slate-950' : 'text-slate-400'}`} />
                          <span>
                            {hasPendingCash
                              ? (isBn ? 'ক্যাশ অপেক্ষমাণ' : 'Cash Pending')
                              : hasInvoice
                                ? t('payAmount', { amount: Math.round(Number(activeJob.invoice!.totalAmount)).toLocaleString('en-US') })
                                : isBidBooking(activeJob)
                                  ? t('payAmount', { amount: Math.round(getBookingTotalWithFee(activeJob)).toLocaleString('en-US') })
                                  : activeJob.status === 'COMPLETED'
                                    ? (isBn ? 'ইনভয়েসের অপেক্ষায়' : 'Awaiting Invoice')
                                    : (isBn ? `রেট ৳${rateAmt.toLocaleString('en-US')}/ঘণ্টা` : `Rate ৳${rateAmt.toLocaleString('en-US')}/hr`)}
                          </span>
                        </button>
                      );
                    })()}
                    <Link
                      to={`/bookings/${activeJob.id}`}
                      className="btn-primary !py-2 sm:!py-1.5 !px-3.5 text-xs flex items-center justify-center gap-1"
                    >
                      <span>{t('trackLive')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                {/* Stepper Progress bar */}
                <div className="pt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-2 text-center">
                  {[
                    { label: t('stepConfirmed'), done: true },
                    { label: t('stepDispatched'), done: ['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS', 'COMPLETED'].includes(activeJob.status) },
                    { label: t('stepOnRoute'), done: ['ON_THE_WAY', 'IN_PROGRESS', 'COMPLETED'].includes(activeJob.status) },
                    { label: activeJob.status === 'COMPLETED' ? (isBn ? 'কাজ সম্পন্ন' : 'Completed') : t('stepOnSite'), done: ['IN_PROGRESS', 'COMPLETED'].includes(activeJob.status) },
                  ].map((step, idx) => (
                    <div key={idx} className="space-y-1">
                      <div
                        className={`h-1.5 rounded-full transition-all ${step.done
                          ? 'bg-amber-500 dark:bg-amber-400'
                          : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                      />
                      <span className={`text-[11px] block font-medium ${step.done
                        ? 'text-slate-900 dark:text-white font-semibold'
                        : 'text-slate-400 dark:text-slate-600'
                        }`}>
                        {step.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Saved Specialists */}
            {favorites.length > 0 && activeTab !== 'new-request' && (
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-500 fill-current" />
                    <span>Saved Specialists ({favorites.length})</span>
                  </h3>
                </div>
                <div className="flex items-center gap-3 overflow-x-auto pb-1">
                  {favorites.map((fav) => (
                    <div
                      key={fav.id}
                      className="shrink-0 flex items-center gap-3 p-2.5 pr-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/[0.06]"
                    >
                      <UserAvatar
                        name={fav.user?.name}
                        avatarUrl={fav.user?.avatarUrl}
                        className="w-9 h-9 rounded-lg text-xs"
                      />
                      <div className="min-w-0">
                        <Link
                          to={`/service-providers/${fav.id}`}
                          className="text-xs font-bold text-slate-900 dark:text-white hover:text-amber-500 truncate block max-w-[130px]"
                        >
                          {fav.user?.name}
                        </Link>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {fav.city} • ৳{fav.hourlyRate}/hr
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveFavorite(fav.id)}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title="Remove from saved"
                      >
                        <Heart className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 1: PRESENT APPOINTMENTS & BOOKINGS */}
            {activeTab === 'bookings' && (
              <div className="space-y-4">
                {visibleRejectedBookings.length > 0 && (
                  <div className="space-y-2.5">
                    {visibleRejectedBookings.map((rb) => (
                      <div
                        key={rb.id}
                        className="p-4 rounded-2xl bg-rose-50/90 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                            <XCircle className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                                #{rb.bookingNumber}
                              </span>
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                                {isBn ? 'প্রোভাইডার প্রত্যাখ্যান করেছেন' : 'Rejected by Specialist'}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {rb.problemDescription}
                              {rb.electrician?.user?.name ? ` • ${rb.electrician.user.name}` : ''}
                            </p>
                            {rb.cancellationReason && (
                              <p className="text-xs text-rose-700 dark:text-rose-300">
                                {isBn ? 'কারণ:' : 'Reason:'} {rb.cancellationReason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                          <Link
                            to="/search"
                            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
                          >
                            {isBn ? 'অন্য স্পেশালিস্ট খুঁজুন' : 'Find Another'}
                          </Link>
                          <Link
                            to={`/bookings/${rb.id}`}
                            className="btn-secondary !py-1.5 !px-3 text-xs"
                          >
                            {t('viewOrder')}
                          </Link>
                          <button
                            type="button"
                            onClick={() => dismissRejectionNotice(rb.id)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            title={isBn ? 'বন্ধ করুন' : 'Dismiss'}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {loading ? (
                  <LoadingSpinner label="Loading your appointments..." />
                ) : activeBookings.length === 0 && visibleRejectedBookings.length === 0 ? (
                  <EmptyState
                    title={t('noPresentTasksTitle')}
                    description={t('noPresentTasksDesc')}
                  />
                ) : (() => {
                  const listBookings = activeBookings.filter((b) => b.id !== activeJob?.id);
                  if (listBookings.length === 0) return null;
                  return (
                    <div className="space-y-3">
                      {listBookings.map((b) => (
                        <div
                          key={b.id}
                          className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">#{b.bookingNumber}</span>
                              <StatusBadge status={b.status} />
                              <WorkDurationTimer
                                status={b.status}
                                statusHistory={b.statusHistory}
                                updatedAt={b.updatedAt}
                                isBn={isBn}
                              />
                              {b.type === 'OPEN_REQUEST' && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                  {b.quotes?.length || 0} quotes
                                </span>
                              )}
                              {b.isEmergency && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                  {t('emergencyTag')}
                                </span>
                              )}
                            </div>

                            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {b.service?.title || b.category?.name || b.problemDescription}
                            </h3>
                            {b.service?.title && b.problemDescription && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                                {b.problemDescription}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                              {b.electrician ? (
                                <span className="flex items-center gap-1 text-slate-800 dark:text-slate-200 font-medium">
                                  <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                                  {b.electrician.user?.name}
                                </span>
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400 font-medium">
                                  {t('awaitingProSelection')}
                                </span>
                              )}
                              <span>•</span>
                              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                                {b.invoice
                                  ? `${isBn ? 'ইনভয়েস মোট' : 'Invoice'}: ৳${Math.round(Number(b.invoice.totalAmount || 0)).toLocaleString('en-US')}`
                                  : isBidBooking(b)
                                    ? `৳${Math.round(getBookingAgreedAmount(b)).toLocaleString('en-US')}`
                                    : `${isBn ? 'বেস রেট' : 'Base'}: ৳${Math.round(getDirectBookingRate(b)).toLocaleString('en-US')}/hr`}
                              </span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-slate-400" />
                                {formatBdDateTime(b.scheduledAt)}
                              </span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-slate-400" />
                                {b.addressCity}
                              </span>
                            </div>
                          </div>

                          <div className="shrink-0 flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
                            {b.electrician && (() => {
                              const canChat = b.status !== 'PENDING';
                              return (
                                <button
                                  type="button"
                                  disabled={!canChat}
                                  onClick={() => canChat && openChat(b.id, b.electrician?.user?.name || 'Specialist', b.electrician?.user?.avatarUrl)}
                                  className={
                                    canChat
                                      ? 'btn-secondary !py-2 !px-3 text-xs flex items-center gap-1.5 relative cursor-pointer'
                                      : 'px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 opacity-60 cursor-not-allowed'
                                  }
                                  title={
                                    canChat
                                      ? 'Chat with assigned specialist'
                                      : isBn
                                        ? 'কাজ গ্রহণ করার পর চ্যাট চালু হবে'
                                        : 'Chat unlocks once specialist accepts'
                                  }
                                >
                                  <MessageSquare className={`w-3.5 h-3.5 ${canChat ? 'text-blue-500' : 'text-slate-400'}`} />
                                  <span>{t('chat')}</span>
                                  {canChat && (unreadByBooking[b.id] || 0) > 0 && (
                                    <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-extrabold animate-pulse">
                                      {unreadByBooking[b.id]}
                                    </span>
                                  )}
                                </button>
                              );
                            })()}
                            {b.invoice?.status !== 'PAID' && (() => {
                              const hasPendingCash = Boolean(b.payments?.some((p) => p.status === 'PENDING' && ['CASH', 'COD'].includes(p.method)));
                              const hasInvoice = Boolean(b.invoice);
                              const canPay = b.status === 'COMPLETED' && hasInvoice && !hasPendingCash;
                              const rateAmt = Math.round(getDirectBookingRate(b));
                              return (
                                <button
                                  type="button"
                                  disabled={!canPay}
                                  onClick={() => canPay && setPayModalBooking(b)}
                                  className={
                                    canPay
                                      ? 'btn-primary !py-2 !px-3 text-xs flex items-center gap-1.5 cursor-pointer'
                                      : 'px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 opacity-60 cursor-not-allowed'
                                  }
                                  title={
                                    hasPendingCash
                                      ? (isBn ? 'স্পেশালিস্টের নগদ নিশ্চিতকরণের অপেক্ষায়' : 'Cash payment pending specialist confirmation')
                                      : canPay
                                        ? 'Pay via SSLCommerz or Cash'
                                        : b.status !== 'COMPLETED'
                                          ? (isBn ? 'কাজ সম্পন্ন ও ইনভয়েস তৈরি হলে পেমেন্ট করা যাবে' : 'Available after specialist completes the job and issues an invoice')
                                          : (isBn ? 'স্পেশালিস্ট চূড়ান্ত ইনভয়েস দিলে পেমেন্ট করা যাবে' : 'Waiting for specialist to issue the final invoice')
                                  }
                                >
                                  <CreditCard className={`w-3.5 h-3.5 ${canPay ? 'text-slate-950' : 'text-slate-400'}`} />
                                  <span>
                                    {hasPendingCash
                                      ? (isBn ? 'ক্যাশ অপেক্ষমাণ' : 'Cash Pending')
                                      : hasInvoice
                                        ? t('payAmount', { amount: Math.round(Number(b.invoice!.totalAmount)).toLocaleString('en-US') })
                                        : isBidBooking(b)
                                          ? t('payAmount', { amount: Math.round(getBookingTotalWithFee(b)).toLocaleString('en-US') })
                                          : b.status === 'COMPLETED'
                                            ? (isBn ? 'ইনভয়েসের অপেক্ষায়' : 'Awaiting Invoice')
                                            : (isBn ? `রেট ৳${rateAmt.toLocaleString('en-US')}/ঘণ্টা` : `Rate ৳${rateAmt.toLocaleString('en-US')}/hr`)}
                                  </span>
                                </button>
                              );
                            })()}
                            <Link
                              to={`/bookings/${b.id}`}
                              className="btn-secondary !py-2 !px-3.5 text-xs"
                            >
                              <span>{t('manageJob')}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {previousBookings.length > 0 && (
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => selectTab('previous-activity')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-950 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 py-2 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 text-amber-500" />
                      <span>
                        {t('lookingForPastOrders', { count: previousBookings.length })}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: QUOTES & BIDS COMPARISON MATRIX */}
            {activeTab === 'open-requests' && (
              <div className="space-y-4">
                {acceptNotice && (
                  <div
                    className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between border ${acceptNotice.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/40'
                      }`}
                  >
                    <span>{acceptNotice.message}</span>
                    <button
                      onClick={() => setAcceptNotice(null)}
                      className="text-xs underline ml-3 opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {openRequestsList.length === 0 ? (
                  <EmptyState
                    title={t('noOpenRequestsTitle')}
                    description={t('noOpenRequestsDesc')}
                    action={
                      <button
                        onClick={() => setActiveTab('new-request')}
                        className="btn-primary !text-xs !py-2 !px-4"
                      >
                        {t('postOpenRequest')}
                      </button>
                    }
                  />
                ) : (
                  openRequestsList.map((req) => (
                    <div
                      key={req.id}
                      className="p-5 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/[0.08]">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                              #{req.bookingNumber}
                            </span>
                            <StatusBadge status={req.status} />
                            <span className="text-xs text-slate-500">
                              Scheduled: {formatBdDateTime(req.scheduledAt)}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                            {req.problemDescription}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            📍 {req.addressStreet}, {req.addressCity}
                          </p>
                        </div>

                        <span className="text-xs font-semibold px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {t('bidsReceivedCount', { count: req.quotes?.length || 0 })}
                        </span>
                      </div>

                      {/* Competing Bids */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                          <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {t('receivedQuotes')}
                          </h4>
                          {req.quotes && req.quotes.length > 0 && (
                            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/[0.06]">
                              {(
                                [
                                  { key: 'LATEST', label: isBn ? 'সর্বশেষ' : 'Latest' },
                                  { key: 'PRICE_ASC', label: isBn ? 'কম → বেশি' : 'Low to High' },
                                  { key: 'PRICE_DESC', label: isBn ? 'বেশি → কম' : 'High to Low' },
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.key}
                                  type="button"
                                  onClick={() => setQuoteSortOrder(opt.key)}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${quoteSortOrder === opt.key
                                    ? 'bg-white dark:bg-[#182032] text-slate-950 dark:text-white shadow-xs font-semibold'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                    }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {!req.quotes || req.quotes.length === 0 ? (
                          <p className="text-xs text-slate-400 italic py-3">
                            {t('waitingQuotesDesc')}
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {[...req.quotes]
                              .sort((a, b) => {
                                if (quoteSortOrder === 'PRICE_ASC') {
                                  return Number(a.estimatedPrice ?? 0) - Number(b.estimatedPrice ?? 0);
                                }
                                if (quoteSortOrder === 'PRICE_DESC') {
                                  return Number(b.estimatedPrice ?? 0) - Number(a.estimatedPrice ?? 0);
                                }
                                return 0;
                              })
                              .map((q) => {
                                const isQuoteAccepted =
                                  q.status === 'ACCEPTED' ||
                                  (req.electricianId &&
                                    req.electricianId === q.electricianId &&
                                    req.status !== 'PENDING' &&
                                    req.status !== 'CANCELLED');
                                const isJobAccepted = req.status !== 'PENDING';
                                const isQuoteRejected =
                                  q.status === 'REJECTED' || (isJobAccepted && !isQuoteAccepted);

                                return (
                                  <div
                                    key={q.id}
                                    className={`p-4 rounded-xl border flex flex-col justify-between space-y-3 transition-colors ${isQuoteAccepted
                                      ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300/80 dark:border-emerald-700/50 shadow-xs'
                                      : isQuoteRejected
                                        ? 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/50 dark:border-white/[0.04] opacity-60'
                                        : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/[0.08]'
                                      }`}
                                  >
                                    <div className="flex items-start justify-between">
                                      <div>
                                        <div className="flex items-center gap-1.5">
                                          <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                                            {q.electrician?.user?.name || 'Specialist'}
                                          </h5>
                                          {isQuoteAccepted && (
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                                              Accepted
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                          Rating: {q.electrician?.ratingAverage?.toFixed(1) || '5.0'} ★ •{' '}
                                          {q.electrician?.experienceYears || 3}y experience
                                        </p>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <span className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums block">
                                          ৳{Number(q.estimatedPrice).toLocaleString('en-US')}
                                        </span>
                                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                          {language === 'bn' ? 'প্ল্যাটফর্ম সার্ভিস চার্জ অন্তর্ভুক্ত' : 'Includes platform service charge'}
                                        </span>
                                      </div>
                                    </div>

                                    {q.note && (
                                      <p className="text-xs text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200/60 dark:border-white/5">
                                        "{q.note}"
                                      </p>
                                    )}

                                    {isQuoteAccepted ? (
                                      <div className="space-y-2 pt-1">
                                        <div className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-emerald-100/70 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                          <span>{t('quoteAcceptedAssigned')}</span>
                                        </div>
                                        <Link
                                          to={`/bookings/${req.id}`}
                                          className="btn-secondary !py-1.5 !w-full justify-center text-xs flex items-center gap-1.5 hover:border-amber-500/50"
                                        >
                                          <span>{t('viewAndTrackBooking')}</span>
                                          <ArrowRight className="w-3.5 h-3.5" />
                                        </Link>
                                      </div>
                                    ) : isQuoteRejected ? (
                                      <div className="py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 text-xs font-medium text-center border border-slate-200/50 dark:border-white/5">
                                        Quote Not Selected
                                      </div>
                                    ) : (
                                      <button
                                        onClick={() => handleAcceptQuote(req.id, q.id)}
                                        disabled={acceptingQuoteId !== null}
                                        className="btn-primary !py-2 !w-full justify-center text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                                      >
                                        {acceptingQuoteId === q.id ? (
                                          <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            <span>Accepting Quote...</span>
                                          </>
                                        ) : (
                                          <>
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            <span>{t('acceptQuoteBtn')}</span>
                                          </>
                                        )}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 3: POST NEW REQUEST */}
            {activeTab === 'new-request' && (
              <div className="max-w-xl mx-auto p-6 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Request a Service
                  </h2>
                </div>

                {openSuccess && (
                  <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs flex flex-wrap items-center justify-between gap-2 font-medium">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Request {createdRequestNumber ? `#${createdRequestNumber} ` : ''}submitted! Local specialists will review your requirements.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenSuccess(false);
                        selectTab('open-requests');
                      }}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 cursor-pointer"
                    >
                      View Quotes →
                    </button>
                  </div>
                )}

                <form onSubmit={handlePostOpenRequest} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Describe Problem & Requirements
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={openProblem}
                      onChange={(e) => setOpenProblem(e.target.value)}
                      placeholder="e.g. Rewire 3 rooms in home with dedicated lines for AC compressor, or fix plumbing leaks."
                      className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/[0.08] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500 resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Street Address
                      </label>
                      <input
                        type="text"
                        required
                        value={openStreet}
                        onChange={(e) => setOpenStreet(e.target.value)}
                        className="input-base w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        City / Neighborhood
                      </label>
                      <input
                        type="text"
                        required
                        value={openCity}
                        onChange={(e) => setOpenCity(e.target.value)}
                        className="input-base w-full"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Contact Phone Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={openPhone}
                        onChange={(e) => setOpenPhone(e.target.value)}
                        className="input-base w-full"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="open-preferred-date"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Preferred Service Date
                      </label>
                      <input
                        id="open-preferred-date"
                        type="text"
                        required
                        maxLength={10}
                        placeholder="dd/mm/yyyy"
                        value={openDate}
                        onChange={(e) => {
                          setOpenDate(e.target.value);
                          if (openDateError) setOpenDateError(null);
                        }}
                        className="input-base w-full"
                      />
                      {openDateError && (
                        <p className="text-[11px] text-rose-500 mt-1">{openDateError}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {isBn ? 'সময় *' : 'Preferred Time *'}
                      </label>
                      <input
                        type="time"
                        required
                        value={openTime}
                        onChange={(e) => setOpenTime(e.target.value)}
                        className="input-base w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {isBn ? 'সেবার ক্যাটাগরি *' : 'Service Category *'}
                      </label>
                      <select
                        required
                        value={openCategoryId}
                        onChange={(e) => {
                          setOpenCategoryId(e.target.value);
                          if (openFormError) setOpenFormError(null);
                        }}
                        className="input-base w-full"
                      >
                        <option value="">{isBn ? 'ক্যাটাগরি নির্বাচন করুন' : 'Select a category'}</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {getLocalizedCategoryName(cat, language)}
                          </option>
                        ))}
                      </select>
                      {openFormError && (
                        <p className="text-[11px] text-rose-500 mt-1">{openFormError}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {isBn ? 'আনুমানিক বাজেট (BDT, ঐচ্ছিক)' : 'Estimated Budget (BDT, optional)'}
                      </label>
                      <input
                        type="number"
                        min={100}
                        placeholder="e.g. 500"
                        value={openBudget}
                        onChange={(e) => setOpenBudget(e.target.value)}
                        className="input-base w-full"
                      />
                    </div>
                  </div>

                  {/* Pin / Set Location Map */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] p-3 space-y-2.5 bg-slate-50/60 dark:bg-slate-900/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-500" />
                        <span>
                          {isBn ? 'সেবার এলাকা:' : 'Service Area:'}{' '}
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {openCity.trim() || (isBn ? 'ঢাকা, বাংলাদেশ' : 'Dhaka, Bangladesh')}
                          </span>
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowOpenMapPicker((prev) => !prev)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>
                          {showOpenMapPicker
                            ? (isBn ? 'ম্যাপ বন্ধ করুন' : 'Hide Map')
                            : (isBn ? 'লোকেশন সেট করুন' : 'Set Location')}
                        </span>
                      </button>
                    </div>

                    {showOpenMapPicker && (
                      <LocationPickerMap
                        lat={openLat}
                        lng={openLng}
                        onChange={(newLat, newLng) => {
                          setOpenLat(newLat);
                          setOpenLng(newLng);
                        }}
                        onAddressResolved={({ street, city }) => {
                          if (street) setOpenStreet(street);
                          if (city) setOpenCity(city);
                        }}
                        height="210px"
                      />
                    )}
                  </div>

                  <label className="flex items-center gap-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isEmergency}
                      onChange={(e) => setIsEmergency(e.target.checked)}
                      className="w-4 h-4 rounded text-rose-500 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      Mark as High Priority 24/7 Emergency
                    </span>
                  </label>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookings')}
                      className="btn-secondary !text-xs !py-2.5 flex-1 justify-center"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingOpen}
                      className="btn-primary !text-xs !py-2.5 flex-1 justify-center"
                    >
                      {submittingOpen ? 'Submitting...' : 'Post Request'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 4: PREVIOUS ACTIVITY (Inline Completed & Cancelled History) */}
            {activeTab === 'previous-activity' && (() => {
              const completedCount = previousBookings.filter((b) => b.status === 'COMPLETED').length;
              const cancelledCount = previousBookings.filter((b) => b.status === 'CANCELLED').length;
              const query = historySearch.trim().toLowerCase();
              const filteredHistory = previousBookings.filter((b) => {
                const matchesFilter = historyFilter === 'ALL' || b.status === historyFilter;
                const matchesQuery =
                  !query ||
                  b.bookingNumber?.toLowerCase().includes(query) ||
                  b.problemDescription?.toLowerCase().includes(query) ||
                  b.electrician?.user?.name?.toLowerCase().includes(query) ||
                  b.addressCity?.toLowerCase().includes(query);
                return matchesFilter && matchesQuery;
              });

              return (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="w-full sm:w-auto flex flex-wrap sm:inline-flex items-center p-1 rounded-xl bg-slate-200/60 dark:bg-white/[0.05] border border-slate-200/60 dark:border-white/[0.06] self-start">
                      {(
                        [
                          { key: 'ALL', label: t('filterAll', { count: previousBookings.length }) },
                          { key: 'COMPLETED', label: t('filterCompleted', { count: completedCount }) },
                          { key: 'CANCELLED', label: t('filterCancelled', { count: cancelledCount }) },
                        ] as const
                      ).map((tab) => {
                        const active = historyFilter === tab.key;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setHistoryFilter(tab.key)}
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
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        className="w-full h-10 pl-10 pr-9 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/90 dark:border-white/[0.08] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15 transition-colors"
                      />
                      {historySearch && (
                        <button
                          type="button"
                          onClick={() => setHistorySearch('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          aria-label="Clear search"
                        >
                          <X className="w-3.5 h-3.5 stroke-[1.75]" />
                        </button>
                      )}
                    </div>
                  </div>

                  {loading ? (
                    <LoadingSpinner label={isBn ? 'তালিকা লোড হচ্ছে' : 'Loading history'} />
                  ) : filteredHistory.length === 0 ? (
                    <EmptyState
                      title={
                        previousBookings.length === 0
                          ? isBn
                            ? 'কোনো পূর্ববর্তী কার্যক্রম নেই'
                            : 'No previous activity'
                          : isBn
                            ? 'কোনো মিল পাওয়া যায়নি'
                            : 'No matching records'
                      }
                      description={
                        previousBookings.length === 0
                          ? isBn
                            ? 'আপনার সম্পন্ন বা বাতিল হওয়া অর্ডারগুলো এখানে দেখা যাবে।'
                            : 'Completed and cancelled bookings will appear here.'
                          : isBn
                            ? 'অন্য ফিল্টার বা শব্দ দিয়ে চেষ্টা করুন।'
                            : 'Try adjusting your filter or search term.'
                      }
                      action={
                        <button
                          type="button"
                          onClick={() => selectTab('bookings')}
                          className="btn-primary !text-xs !py-2 !px-4 cursor-pointer"
                        >
                          {t('tabPresentTasks')}
                        </button>
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      {filteredHistory.map((b) => {
                        const isCompleted = b.status === 'COMPLETED';
                        const counterpartName = b.electrician?.user?.name || (isBn ? 'স্পেশালিস্ট' : 'Specialist');
                        const counterpartAvatar = b.electrician?.user?.avatarUrl;

                        return (
                          <div
                            key={b.id}
                            className="group p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20 shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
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
                                        : b.cancelledBy_id && b.cancelledBy_id !== b.customerId
                                          ? isBn
                                            ? 'প্রোভাইডার প্রত্যাখ্যান'
                                            : 'Rejected by Provider'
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

                                  <WorkDurationTimer
                                    status={b.status}
                                    statusHistory={b.statusHistory}
                                    updatedAt={b.updatedAt}
                                    isBn={isBn}
                                  />
                                </div>

                                <h3 className="text-sm font-semibold text-slate-950 dark:text-white truncate">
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

                            <div className="shrink-0 flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-white/[0.06]">
                              {b.invoice?.totalAmount != null && (
                                <div className="text-right pr-1">
                                  <span className="text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                                    ৳{b.invoice.totalAmount.toFixed(0)}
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
              );
            })()}
          </div>
        </div>
      </div>

      {payModalBooking && (
        <InvoiceModal
          bookingId={payModalBooking.id}
          invoice={payModalBooking.invoice || null}
          isElectrician={false}
          canPay={payModalBooking.status === 'COMPLETED' && Boolean(payModalBooking.invoice)}
          isDirectBooking={!isBidBooking(payModalBooking)}
          hourlyRate={payModalBooking.electrician?.hourlyRate}
          isOpen={true}
          defaultAmount={getBookingAgreedAmount(payModalBooking)}
          electricianName={payModalBooking.electrician?.user?.name}
          electricianPhone={payModalBooking.electrician?.user?.phone}
          onClose={() => setPayModalBooking(null)}
          onSuccess={() => {
            setPayModalBooking(null);
            fetchBookings();
          }}
        />
      )}
    </div>
  );
};
