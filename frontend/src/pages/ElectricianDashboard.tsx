import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { electricianService } from '../services/electrician.service';
import { bookingService } from '../services/booking.service';
import { invoiceService } from '../services/invoice.service';
import { ElectricianProfile, Booking } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { TakaIcon } from '../components/common/TakaIcon';
import {
  Wrench,
  Star,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  MapPin,
  AlertTriangle,
  Bell,
  Upload,
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  Send,
  Power,
  Compass,
  History,
  MessageSquare,
  Search,
  BarChart3,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react';
import {
  CustomerWorkMapCanvas,
  CustomerJobOptionsPanel,
  useCustomerWorkMap,
} from '../components/maps/CustomerWorkMap';
import { useChat } from '../contexts/ChatContext';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { UserAvatar } from '../components/common/UserAvatar';
import { ProfilePhotoModal } from '../components/common/ProfilePhotoModal';
import { formatBdDateTime, formatBdTime, formatNotificationDate, getBdStartOfToday } from '../utils/dateTime';
import {
  computeCommissionBreakdown,
  findProviderQuote,
  formatAutoDiscardCountdown,
  getBookingActivityDate,
  getBookingAgreedAmount,
  getDirectBookingRate,
  getFutureConfirmedScheduleBookings,
  getPendingAutoDiscardRemainingMs,
  isBidBooking,
  sortPreviousActivityStack,
} from '../utils/bookingUtils';
import { getBookingDistanceKm } from '../utils/distance';
import { WorkDurationTimer } from '../components/booking/WorkDurationTimer';
import { handleBoundedNumberChange, MAX_SERVICE_AMOUNT } from '../utils/numberInput';

export const ElectricianDashboard: React.FC = () => {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const { unreadByBooking, openChat } = useChat();
  const [profile, setProfile] = useState<ElectricianProfile | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [openRequests, setOpenRequests] = useState<Booking[]>([]);
  const [earnings, setEarnings] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [togglingOnline, setTogglingOnline] = useState<boolean>(false);
  const [showStats, setShowStats] = useState<boolean>(() => {
    try {
      return localStorage.getItem('voltfix_provider_show_stats') === 'true';
    } catch {
      return false;
    }
  });
  const toggleStats = () => {
    setShowStats((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('voltfix_provider_show_stats', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [activeTab, setActiveTab] = useState<'jobs' | 'schedule' | 'bids' | 'map' | 'previous-activity' | 'earnings'>('jobs');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  // Quote submission & editing state
  const [selectedRequest, setSelectedRequest] = useState<Booking | null>(null);
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [confirmingQuote, setConfirmingQuote] = useState(false);
  const [quotePrice, setQuotePrice] = useState<string>('');
  const [quoteNote, setQuoteNote] = useState('');
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Cash commission due payment state (Total Balance / Personal Mobile Banking)
  const [partialPayInput, setPartialPayInput] = useState<string>('');
  const [payingDueKey, setPayingDueKey] = useState<string | null>(null);
  const [duePayMethod, setDuePayMethod] = useState<'WALLET_BALANCE' | 'BKASH_SANDBOX' | 'NAGAD_SANDBOX' | 'ROCKET_SANDBOX' | 'SSLCOMMERZ_SANDBOX'>('WALLET_BALANCE');
  const [personalMobileNumber, setPersonalMobileNumber] = useState<string>('');
  const [duePayNotice, setDuePayNotice] = useState<string | null>(null);
  const [duePayError, setDuePayError] = useState<string | null>(null);
  const [suspensionActionError, setSuspensionActionError] = useState<string | null>(null);
  const [clockTick, setClockTick] = useState(0);

  // Reject booking modal state
  const [rejectingBooking, setRejectingBooking] = useState<Booking | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const fetchData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [profData, bookData, openData, earnData] = await Promise.all([
        electricianService.getMyProfile(),
        bookingService.getMyBookings(),
        bookingService.getOpenRequests(),
        invoiceService.getEarnings().catch(() => null),
      ]);
      setProfile(profData);
      setBookings(bookData);
      setOpenRequests(openData);
      setEarnings(earnData);
    } catch (err) {
      console.error(err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => fetchData(true), 12000);
    const clockInterval = setInterval(() => setClockTick((c) => c + 1), 30000);
    const onFocus = () => fetchData(true);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      clearInterval(clockInterval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (searchParams.get('editRates') === 'true' || tabParam === 'catalog') {
      navigate('/settings#rates', { replace: true });
      return;
    }
    if (tabParam === 'bids' || tabParam === 'jobs' || tabParam === 'schedule' || tabParam === 'map' || tabParam === 'previous-activity' || tabParam === 'earnings') {
      setActiveTab(tabParam);
    }
  }, [searchParams, navigate]);

  const selectTab = (tab: 'jobs' | 'schedule' | 'bids' | 'map' | 'previous-activity' | 'earnings') => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === 'jobs') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next, { replace: true });
  };

  const handleToggleOnline = async () => {
    if (!profile) return;
    setTogglingOnline(true);
    try {
      const updated = await electricianService.toggleOnline(!profile.isOnline);
      setProfile((prev) => (prev ? { ...prev, isOnline: updated.isOnline } : null));
    } catch (err) {
      console.error(err);
    } finally {
      setTogglingOnline(false);
    }
  };

  const commissionDueAmount = Number(earnings?.commissionDue ?? profile?.commissionDue ?? 0);
  const suspendLimitAmount = Number(earnings?.commissionDueLimit ?? earnings?.commissionDueSuspendLimit ?? profile?.commissionDueLimit ?? profile?.commissionDueSuspendLimit ?? 500);
  const warnLimitAmount = Number(earnings?.commissionDueWarnLimit ?? profile?.commissionDueWarnLimit ?? 400);
  const dueGraceHours = Number(earnings?.dueGraceHours ?? profile?.dueGraceHours ?? 24);
  const dueGraceDeadline = earnings?.dueGraceDeadline ?? profile?.dueGraceDeadline ?? null;
  const isSuspended = Boolean(profile?.isSuspended || earnings?.isSuspended);
  const graceActive = Boolean(!isSuspended && dueGraceDeadline && commissionDueAmount >= suspendLimitAmount);
  const minToReactivate = isSuspended
    ? Number(earnings?.minPayToReactivate ?? (Math.floor(Math.max(0, commissionDueAmount - suspendLimitAmount)) + 1))
    : 0;
  const graceCountdown = (() => {
    if (!dueGraceDeadline) return null;
    void clockTick;
    const diffMs = Math.max(0, new Date(dueGraceDeadline).getTime() - Date.now());
    const hrs = Math.floor(diffMs / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    return { diffMs, hrs, mins };
  })();

  const handleAcceptBooking = async (bookingId: string) => {
    setSuspensionActionError(null);
    if (isSuspended) {
      setSuspensionActionError(
        isBn
          ? `অ্যাকাউন্ট স্থগিত রয়েছে। নতুন কাজ গ্রহণ করতে কমপক্ষে ৳${minToReactivate.toLocaleString('en-US')} পরিশোধ করুন।`
          : `Account suspended. Pay at least ৳${minToReactivate.toLocaleString('en-US')} to accept new jobs.`
      );
      return;
    }
    try {
      await bookingService.updateStatus(bookingId, 'ACCEPTED', 'Confirmed by pro');
      fetchData();
    } catch (err: any) {
      setSuspensionActionError(err?.response?.data?.error?.message || 'Could not accept booking.');
      console.error(err);
    }
  };

  const openRejectModal = (booking: Booking) => {
    setRejectReason(isBn ? 'এই মুহূর্তে সময়সূচী মিলছে না' : 'Unavailable at the requested time');
    setRejectingBooking(booking);
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingBooking || rejecting) return;
    setRejecting(true);
    try {
      const reasonText =
        rejectReason.trim() ||
        (isBn ? 'প্রোভাইডার বুকিংটি প্রত্যাখ্যান করেছেন' : 'Rejected by service provider');
      await bookingService.cancelBooking(rejectingBooking.id, reasonText);
      setRejectingBooking(null);
      setRejectReason('');
      fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setRejecting(false);
    }
  };

  const openQuoteModal = (req: Booking, existingQuote?: { id: string; estimatedPrice: number; note?: string }) => {
    if (isSuspended) {
      setSuspensionActionError(
        isBn
          ? `অ্যাকাউন্ট স্থগিত রয়েছে। কোট পাঠাতে কমপক্ষে ৳${minToReactivate.toLocaleString('en-US')} পরিশোধ করুন।`
          : `Account suspended. Pay at least ৳${minToReactivate.toLocaleString('en-US')} to submit quotes.`
      );
      return;
    }
    if (!existingQuote && findProviderQuote(req, profile?.id)) return;
    setQuoteError(null);
    setConfirmingQuote(false);
    setEditingQuoteId(existingQuote?.id || null);
    setQuotePrice(existingQuote ? String(existingQuote.estimatedPrice) : '');
    setQuoteNote(existingQuote?.note || '');
    setSelectedRequest(req);
  };

  const handleWithdrawQuote = async (reqId: string, quoteId: string) => {
    try {
      await bookingService.withdrawQuote(reqId, quoteId);
      setOpenRequests((prev) =>
        prev.map((r) =>
          r.id === reqId ? { ...r, quotes: (r.quotes || []).filter((q) => q.id !== quoteId) } : r
        )
      );
      fetchData(true);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || submittingQuote) return;
    if (!editingQuoteId && findProviderQuote(selectedRequest, profile?.id)) {
      setQuoteError(isBn ? 'এই অনুরোধে ইতিমধ্যে কোট পাঠানো হয়েছে।' : 'Quote already sent for this request.');
      return;
    }
    const parsedPrice = Number(quotePrice);
    if (!quotePrice.trim() || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      setQuoteError(isBn ? '৳০-এর বেশি কোট মূল্য লিখুন।' : 'Enter a price above ৳0');
      return;
    }
    if (!confirmingQuote) {
      setQuoteError(null);
      setConfirmingQuote(true);
      return;
    }
    setSubmittingQuote(true);
    setQuoteError(null);
    try {
      if (editingQuoteId) {
        const updated = await bookingService.updateQuote(selectedRequest.id, editingQuoteId, {
          estimatedPrice: parsedPrice,
          note: quoteNote,
        });
        setOpenRequests((prev) =>
          prev.map((req) =>
            req.id === selectedRequest.id
              ? {
                ...req,
                quotes: (req.quotes || []).map((q) => (q.id === editingQuoteId ? updated : q)),
              }
              : req
          )
        );
      } else {
        const createdQuote = await bookingService.submitQuote(selectedRequest.id, {
          estimatedPrice: parsedPrice,
          note: quoteNote,
        });
        setOpenRequests((prev) =>
          prev.map((req) =>
            req.id === selectedRequest.id
              ? { ...req, quotes: [...(req.quotes || []), createdQuote] }
              : req
          )
        );
      }
      setSelectedRequest(null);
      setEditingQuoteId(null);
      setConfirmingQuote(false);
      setQuoteNote('');
      fetchData(true);
    } catch (err: any) {
      console.error(err);
      const errMsg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        'Failed to submit quote. Please try again.';
      setQuoteError(errMsg);
      setConfirmingQuote(false);
      fetchData(true);
    } finally {
      setSubmittingQuote(false);
    }
  };

  const startOfToday = getBdStartOfToday();

  const activeBookings = bookings.filter(
    (b) => ['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(b.status)
  );
  const futureConfirmedSchedule = getFutureConfirmedScheduleBookings(bookings);

  const previousBookings = sortPreviousActivityStack(
    bookings.filter((b) => ['COMPLETED', 'CANCELLED'].includes(b.status))
  );
  const pendingBookings = bookings.filter((b) => {
    if (b.status !== 'PENDING') return false;
    if (b.scheduledAt) {
      const scheduled = new Date(b.scheduledAt);
      if (!isNaN(scheduled.getTime()) && scheduled < startOfToday) return false;
    }
    return true;
  });

  const mapState = useCustomerWorkMap({
    providerLocation: [profile?.latitude || 23.8103, profile?.longitude || 90.4125],
    providerRadiusKm: profile?.serviceRadiusKm || 15,
    bookings: activeBookings,
    openRequests,
    selectedJobId,
    onUpdateLocation: async (latitude, longitude) => {
      const updated = await electricianService.updateProfile({ latitude, longitude });
      setProfile(updated);
    },
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <LoadingSpinner label="Loading dashboard & schedule..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080C14] text-slate-900 dark:text-slate-100 py-5 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="w-full space-y-4 max-w-7xl mx-auto">
        {/* 3 Separate Header Boxes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Box 1: Provider Identity */}
          <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setShowAvatarModal(true)}
              className="relative group cursor-pointer shrink-0 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              title={isBn ? 'প্রোফাইল ছবি দেখুন বা পরিবর্তন করুন' : 'View or manage profile picture'}
            >
              <UserAvatar
                name={profile?.user?.name || user?.name || 'Service Provider'}
                avatarUrl={profile?.user?.avatarUrl || user?.avatarUrl}
                className="w-9 h-9 rounded-lg text-xs shadow-xs ring-1 ring-slate-200 dark:ring-white/10"
              />
              <div className="absolute inset-0 bg-slate-950/55 rounded-lg opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white backdrop-blur-[1px]">
                <Search className="w-3 h-3 text-amber-400" />
              </div>
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                {profile?.user?.name || user?.name || 'rifat'}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {profile?.city || 'Dhaka'} • ৳{profile?.hourlyRate || 200}/hr
              </p>
            </div>
          </div>

          {/* Box 2: Overview Stats Toggle */}
          <button
            type="button"
            onClick={toggleStats}
            aria-expanded={showStats}
            className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs hover:border-amber-500/40 transition-all flex items-center justify-between gap-3 cursor-pointer"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </span>
              <span className="text-left min-w-0">
                <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">
                  {showStats
                    ? (isBn ? 'পরিসংখ্যান লুকান' : 'Minimize Stats')
                    : (isBn ? 'পরিসংখ্যান দেখুন' : 'Overview Stats')}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {isBn ? 'আয়, রেটিং ও কাজের সংখ্যা' : 'Earnings, rating & jobs'}
                </span>
              </span>
            </span>
            {showStats ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {/* Box 3: Availability Status & Toggle */}
          <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${profile?.isOnline ? 'bg-emerald-500 ring-4 ring-emerald-500/20' : 'bg-slate-400 dark:bg-slate-500'}`}
              />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                {profile?.isOnline ? t('onlineAcceptingJobs') : t('offlineOnBreak')}
              </span>
            </div>

            <button
              onClick={handleToggleOnline}
              disabled={togglingOnline}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${profile?.isOnline
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-xs'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{profile?.isOnline ? t('goOffline') : t('goOnline')}</span>
            </button>
          </div>
        </div>

        {/* Verification Status Banner if not approved */}
        {profile?.verificationStatus !== 'APPROVED' && (
          <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <h4 className="text-xs font-semibold">{t('verificationInProgressTitle')}</h4>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                {t('verificationInProgressDesc')}
              </p>
            </div>
          </div>
        )}

        {/* Commission Due Warning (৳400+) or Auto-Suspension Banner (>= ৳500) */}
        {isSuspended ? (
          <div className="px-4 py-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-rose-900 dark:text-rose-100">
                  {isBn
                    ? `অ্যাকাউন্ট স্থগিত হয়েছে। পুনরায় সক্রিয় করতে কমপক্ষে ৳${minToReactivate.toLocaleString('en-US')} পরিশোধ করুন`
                    : `Account suspended. Pay at least ৳${minToReactivate.toLocaleString('en-US')} to reactivate`}
                </h4>
                <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">
                  {isBn
                    ? `বর্তমান বকেয়া কমিশন: ৳${Math.round(commissionDueAmount).toLocaleString('en-US')} (সীমা: ৳${Math.round(suspendLimitAmount).toLocaleString('en-US')})। নতুন কাজ ও সার্চ তালিকা বন্ধ, তবে চলমান কাজ, চ্যাট, পেমেন্ট ও ওয়ালেট চালু আছে।`
                    : `Current due: ৳${Math.round(commissionDueAmount).toLocaleString('en-US')} (limit ৳${Math.round(suspendLimitAmount).toLocaleString('en-US')}). Hidden from search & new jobs/quotes blocked, while ongoing jobs, chat, payouts & wallet stay active.`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                selectTab('earnings');
                setTimeout(() => document.getElementById('provider-pay-due-section')?.scrollIntoView({ behavior: 'smooth' }), 120);
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
            >
              {isBn ? 'পরিশোধ করুন' : 'Pay Due'}
            </button>
          </div>
        ) : graceActive && dueGraceDeadline ? (
          <div className="px-4 py-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/50 text-amber-950 dark:text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <h4 className="text-xs sm:text-sm font-bold">
                  {isBn
                    ? `বকেয়া কমিশন ৳${Math.round(commissionDueAmount).toLocaleString('en-US')}। ${dueGraceHours} ঘণ্টার মধ্যে পরিশোধ করুন, অন্যথায় আপনার অ্যাকাউন্ট স্থগিত হয়ে যাবে।`
                    : `Commission due ৳${Math.round(commissionDueAmount).toLocaleString('en-US')}. Pay within ${dueGraceHours} hours, otherwise your account will be suspended.`}
                </h4>
                <p className="text-xs text-amber-900/80 dark:text-amber-200/90 mt-0.5">
                  {isBn
                    ? `শেষ সময়: ${formatNotificationDate(dueGraceDeadline, language)} · ${graceCountdown && graceCountdown.diffMs > 0 ? `বাকি ${graceCountdown.hrs} ঘণ্টা ${graceCountdown.mins} মিনিট` : 'সময়সীমা শেষ — এখনই পরিশোধ করুন'}`
                    : `Deadline: ${formatNotificationDate(dueGraceDeadline, language)} · ${graceCountdown && graceCountdown.diffMs > 0 ? `${graceCountdown.hrs}h ${graceCountdown.mins}m remaining` : 'Deadline reached — pay due immediately'}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                selectTab('earnings');
                setTimeout(() => document.getElementById('provider-pay-due-section')?.scrollIntoView({ behavior: 'smooth' }), 120);
              }}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0 cursor-pointer transition-colors"
            >
              {isBn ? 'পরিশোধ করুন' : 'Pay Due'}
            </button>
          </div>
        ) : commissionDueAmount >= warnLimitAmount ? (
          <div className="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <h4 className="text-xs font-bold">
                  {isBn
                    ? `সতর্কতা: ৳${Math.round(suspendLimitAmount).toLocaleString('en-US')} বকেয়া হলে ${dueGraceHours} ঘণ্টার মধ্যে পরিশোধ না করলে অ্যাকাউন্ট স্থগিত হবে`
                    : `Cash due approaching ৳${Math.round(suspendLimitAmount).toLocaleString('en-US')} limit`}
                </h4>
                <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                  {isBn
                    ? `আপনার বর্তমান নগদ বকেয়া কমিশন ৳${Math.round(commissionDueAmount).toLocaleString('en-US')}। স্বয়ংক্রিয় স্থগিতাদেশ এড়াতে পরিশোধ করুন।`
                    : `Your cash commission due is ৳${Math.round(commissionDueAmount).toLocaleString('en-US')}. Pay before reaching ৳${Math.round(suspendLimitAmount).toLocaleString('en-US')}.`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                selectTab('earnings');
                setTimeout(() => document.getElementById('provider-pay-due-section')?.scrollIntoView({ behavior: 'smooth' }), 120);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0 cursor-pointer transition-colors"
            >
              {isBn ? 'পরিশোধ করুন' : 'Pay Due'}
            </button>
          </div>
        ) : null}

        {suspensionActionError && (
          <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
            <span>{suspensionActionError}</span>
            <button type="button" onClick={() => setSuspensionActionError(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Compact Metrics Strip (Expandable / Minimizable via Header Button) */}
        {showStats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <TakaIcon size="sm" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block leading-tight truncate">
                  {isBn ? 'মোট ব্যালেন্স' : 'Total Balance'}
                </span>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                    ৳{earnings ? Number(earnings.totalBalance ?? earnings.totalNet ?? earnings.availableBalance ?? earnings.totalEarnings ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                    {(() => {
                      const cnt = earnings ? (earnings.completedPayouts ?? earnings.completedJobs ?? 0) : 0;
                      return `• ${cnt} ${isBn ? 'টি পেআউট' : cnt === 1 ? 'payout' : 'payouts'}`;
                    })()}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                <Star className="w-4 h-4 fill-current" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block leading-tight truncate">
                  {t('customerRating')}
                </span>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                    {profile?.reviewCount && profile.reviewCount > 0 ? profile.ratingAverage.toFixed(1) : '5.0'}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                    • {profile?.reviewCount && profile.reviewCount > 0 ? `${profile.reviewCount} ${isBn ? 'রিভিউ' : 'reviews'}` : t('topRatedProvider')}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block leading-tight truncate">
                  {t('assignedJobs')}
                </span>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                    Total {bookings.filter((b) => b.status !== 'PENDING').length}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                    · Active {activeBookings.length}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-500/10 text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block leading-tight truncate">
                  {t('hourlyRateLabel')}
                </span>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                    ৳{profile?.hourlyRate || 200}/hr
                  </span>
                  <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                    • {profile?.city || 'Dhaka'} ({profile?.serviceRadiusKm || 15}km)
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Two-Column Provider Workspace: Vertical Left Options Sidebar + Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Vertical Options Sidebar */}
          <aside className={`${activeTab === 'map' ? 'lg:col-span-4' : 'lg:col-span-3'} relative z-20 lg:sticky lg:top-20 space-y-4`}>
            <div className="rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs p-3 space-y-4">
              <div>
                <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {isBn ? 'প্রোভাইডার অপশনসমূহ' : 'Provider Options'}
                </p>
                <nav className="grid grid-cols-2 lg:grid-cols-1 gap-1.5 lg:gap-1">
                  {[
                    {
                      id: 'jobs' as const,
                      label: t('tabAssignedJobs', { count: activeBookings.length }).replace(/\s*\(\d+\)\s*$/, ''),
                      icon: Wrench,
                      count: activeBookings.length,
                      alert: activeBookings.length > 0,
                    },
                    {
                      id: 'schedule' as const,
                      label: isBn ? 'নিশ্চিত সময়সূচী' : 'Confirmed Schedule',
                      icon: Calendar,
                      count: futureConfirmedSchedule.length,
                      alert: false,
                    },
                    {
                      id: 'bids' as const,
                      label: isBn ? 'নতুন অনুরোধসমূহ' : 'New Requests',
                      icon: Send,
                      count: pendingBookings.length + openRequests.length,
                      alert: pendingBookings.length + openRequests.length > 0,
                    },
                    {
                      id: 'previous-activity' as const,
                      label: t('tabPreviousActivity'),
                      icon: History,
                      count: previousBookings.length > 0 ? previousBookings.length : undefined,
                      alert: false,
                    },
                    {
                      id: 'earnings' as const,
                      label: isBn ? 'ওয়ালেট ও আয়' : 'Wallet & Earnings',
                      icon: TakaIcon,
                      count: undefined,
                      alert: commissionDueAmount > 0,
                    },
                    {
                      id: 'map' as const,
                      label: t('tabJobMap'),
                      icon: Compass,
                      count: undefined,
                      alert: false,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectTab(item.id)}
                        className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${isActive
                          ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                          }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.count !== undefined && (
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold leading-none shrink-0 ${item.alert
                              ? 'bg-amber-500 text-slate-950'
                              : isActive
                                ? 'bg-white/20 text-white dark:bg-slate-950/15 dark:text-slate-950'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                          >
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>
            </div>

            {/* Job Map Filters & Nearby Customers directly under Job Map option */}
            {activeTab === 'map' && (
              <CustomerJobOptionsPanel
                state={mapState}
                providerId={profile?.id}
                providerRadiusKm={profile?.serviceRadiusKm || 15}
                selectedJobId={selectedJobId}
                onSelectJob={(job) => setSelectedJobId(job.id)}
                onSubmitQuote={openQuoteModal}
                onAcceptBooking={handleAcceptBooking}
                onRejectBooking={openRejectModal}
                onChangeRadius={async (serviceRadiusKm) => {
                  setProfile((prev) => (prev ? { ...prev, serviceRadiusKm } : prev));
                  const updated = await electricianService.updateProfile({ serviceRadiusKm });
                  setProfile(updated);
                }}
              />
            )}
          </aside>

          {/* Right Main Workspace */}
          <div className={`${activeTab === 'map' ? 'lg:col-span-8' : 'lg:col-span-9'} relative z-10 space-y-6 min-w-0`}>

            {/* TAB 1: ASSIGNED JOBS */}
            {activeTab === 'jobs' && (
              <div className="space-y-4">
                {activeBookings.length === 0 ? (
                  <div className="p-12 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-slate-400">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('noAssignedJobsTitle')}</p>
                    <p className="mt-1">{t('noAssignedJobsDesc')}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeBookings.map((b) => {
                      const distanceKm = getBookingDistanceKm(
                        b.addressLat,
                        b.addressLng,
                        profile?.latitude,
                        profile?.longitude
                      );
                      const canChat = b.status !== 'PENDING';
                      return (
                        <div
                          key={b.id}
                          className={`p-5 rounded-2xl bg-white dark:bg-[#0D1322] border transition-all flex flex-col justify-between gap-4 ${selectedJobId === b.id
                            ? 'border-amber-500 shadow-md ring-2 ring-amber-500/30'
                            : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap min-w-0">
                                <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">#{b.bookingNumber}</span>
                                <StatusBadge status={b.status} />
                                <WorkDurationTimer
                                  status={b.status}
                                  statusHistory={b.statusHistory}
                                  updatedAt={b.updatedAt}
                                  isBn={isBn}
                                />
                                {(() => {
                                  const remMs = getPendingAutoDiscardRemainingMs(b);
                                  if (remMs === null) return null;
                                  return (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                      <Clock className="w-3 h-3 shrink-0" />
                                      {formatAutoDiscardCountdown(remMs, isBn)}
                                    </span>
                                  );
                                })()}
                                {b.isEmergency && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                    {t('emergencyTag').toUpperCase()}
                                  </span>
                                )}
                                {(() => {
                                  if (b.invoice?.status === 'PAID') {
                                    const grossAmt = Math.round(Number(b.invoice.totalAmount || b.invoice.laborCost || 0));
                                    const split = computeCommissionBreakdown(grossAmt, b.invoice.commissionRate ?? 0.10);
                                    const netAmt = b.invoice.netPayout !== undefined ? Math.round(b.invoice.netPayout) : split.netPayout;
                                    return (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                        {isBn ? 'পরিশোধিত' : 'PAID'} ৳{grossAmt.toLocaleString('en-US')} · {isBn ? 'নিট আয়' : 'Net'} ৳{netAmt.toLocaleString('en-US')}
                                      </span>
                                    );
                                  }
                                  if (b.status === 'COMPLETED') {
                                    if (b.invoice) {
                                      const billedAmt = Math.round(Number(b.invoice.totalAmount || 0));
                                      return (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                          {isBn ? `বিল ৳${billedAmt.toLocaleString('en-US')} · পেমেন্ট অপেক্ষমাণ` : `Billed ৳${billedAmt.toLocaleString('en-US')} · Awaiting payment`}
                                        </span>
                                      );
                                    }
                                    return (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                                        {isBn ? 'সম্পন্ন · চূড়ান্ত বিল তৈরি করুন' : 'Completed · Issue final invoice'}
                                      </span>
                                    );
                                  }
                                  if (isBidBooking(b)) {
                                    const quotedAmt = Math.round(getBookingAgreedAmount(b));
                                    return (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                                        {isBn ? 'কোট' : 'Quoted'} ৳{quotedAmt.toLocaleString('en-US')}
                                      </span>
                                    );
                                  }
                                  const rateAmt = Math.round(getDirectBookingRate(b, profile?.hourlyRate));
                                  return (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-300/60 dark:border-white/10">
                                      {isBn ? `রেট ৳${rateAmt.toLocaleString('en-US')}/ঘণ্টা · কাজ শেষে বিল` : `Rate ৳${rateAmt.toLocaleString('en-US')}/hr · Bill after work`}
                                    </span>
                                  );
                                })()}
                              </div>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                                {formatBdDateTime(b.scheduledAt)}
                              </span>
                            </div>

                            <div>
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white">{b.problemDescription}</h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                <span>{b.addressStreet}, {b.addressCity}</span>
                                {distanceKm !== null && (
                                  <span className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                                    • {distanceKm.toFixed(1)} km {isBn ? 'দূরে' : 'away'}
                                  </span>
                                )}
                              </p>
                            </div>

                            <div className="pt-2 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                              <span className="font-semibold text-slate-900 dark:text-white">{b.customer?.name}</span>
                              {b.customerPhone && (
                                <a
                                  href={`tel:${b.customerPhone}`}
                                  className="text-amber-600 dark:text-amber-400 hover:underline"
                                >
                                  {b.customerPhone}
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedJobId(b.id);
                                  setActiveTab('map');
                                }}
                                className="text-amber-600 dark:text-amber-400 hover:underline text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Compass className="w-3 h-3" />
                                <span>Map</span>
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between pt-3 border-t border-slate-100 dark:border-white/[0.08] gap-2">
                            <div className="flex items-center gap-2">
                              {b.status === 'PENDING' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isSuspended}
                                    onClick={() => handleAcceptBooking(b.id)}
                                    title={isSuspended ? 'Account suspended — pay commission due to accept new jobs' : undefined}
                                    className={isSuspended
                                      ? 'px-3.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 font-bold text-xs cursor-not-allowed opacity-60'
                                      : 'px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-xs cursor-pointer transition-colors'}
                                  >
                                    {t('acceptJob')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openRejectModal(b)}
                                    className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>{isBn ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                                  </button>
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={!canChat}
                                onClick={() => canChat && openChat(b.id, b.customer?.name || 'Customer', b.customer?.avatarUrl)}
                                className={
                                  canChat
                                    ? 'btn-secondary !py-1.5 !px-3 text-xs flex items-center gap-1.5 relative cursor-pointer'
                                    : 'px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 opacity-60 cursor-not-allowed'
                                }
                                title={
                                  canChat
                                    ? 'Chat with Customer'
                                    : isBn
                                      ? 'কাজ গ্রহণ করার পর চ্যাট চালু হবে'
                                      : 'Chat unlocks once accepted'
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
                              <Link
                                to={`/bookings/${b.id}`}
                                className="btn-secondary !py-1.5 !px-3 text-xs flex items-center gap-1"
                              >
                                <span>{t('manageJob')}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 1B: CONFIRMED SCHEDULE (Future dates only, tomorrow onwards) */}
            {activeTab === 'schedule' && (
              <div className="space-y-4">
                {futureConfirmedSchedule.length === 0 ? (
                  <div className="p-12 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                    <Calendar className="w-10 h-10 text-amber-500 mx-auto opacity-80" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {isBn ? 'আগামী দিনের কোনো নিশ্চিত সময়সূচী নেই' : 'No Upcoming Future Schedule Yet'}
                    </p>
                    <p>
                      {isBn
                        ? 'আগামীকাল বা পরবর্তী দিনের কোনো কাজ গ্রহণ করলে সেই লকড সময়সূচী এখানে দেখা যাবে। আজকের কাজগুলো বরাদ্দকৃত কাজ ট্যাবে থাকবে।'
                        : "Future-day accepted jobs (tomorrow onwards) will appear here. Today's jobs stay in Assigned Jobs."}
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => selectTab('bids')}
                        className="btn-primary !text-xs !py-2 !px-4 cursor-pointer"
                      >
                        {isBn ? 'নতুন অনুরোধ দেখুন' : 'View New Requests'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {isBn ? 'আগামী দিনের নিশ্চিত সময়সূচী' : 'Confirmed Schedule'}
                        </h3>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {isBn
                          ? 'আগামী দিনের গৃহীত কাজ — এই সময়গুলোতে নতুন বুকিং ব্লক থাকবে'
                          : 'Future-day bookings locked against overlapping requests'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {futureConfirmedSchedule.map((sb) => {
                          const startMs = new Date(sb.scheduledAt).getTime();
                          const durMs = Math.max(30, sb.estimatedDurationMin || 60) * 60_000;
                          const endDate = new Date(startMs + durMs + 30 * 60_000);
                          const diffMins = Math.round((startMs - Date.now()) / 60_000);
                          const isDueNow = sb.status === 'ACCEPTED' && diffMins <= 60;
                          return (
                            <div
                              key={`sched-${sb.id}`}
                              className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${isDueNow
                                  ? 'bg-amber-500/10 border-amber-500/40'
                                  : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/[0.06]'
                                }`}
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                                    #{sb.bookingNumber}
                                  </span>
                                  <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
                                    {sb.customer?.name}
                                  </span>
                                  {isDueNow ? (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold">
                                      {diffMins <= 0
                                        ? (isBn ? 'এখনই শুরু করুন' : 'Due Now')
                                        : (isBn ? `${diffMins}মি বাকি` : `In ${diffMins}m`)}
                                    </span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-semibold">
                                      {isBn ? 'লকড স্লট' : 'Slot Locked'}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                  {formatNotificationDate(sb.scheduledAt, language)} – {formatBdTime(endDate)} · {sb.addressCity || 'Dhaka'}
                                </p>
                              </div>
                              <Link
                                to={`/bookings/${sb.id}`}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-500/60 shrink-0"
                              >
                                {isBn ? 'দেখুন' : 'Open'}
                              </Link>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: NEW REQUESTS (Direct Booking Requests + Open Customer Requests) */}
            {activeTab === 'bids' && (
              <div className="space-y-5">
                {pendingBookings.length > 0 && (
                  <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-300/80 dark:border-amber-500/30 p-4 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                          <Bell className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                            {isBn
                              ? `${pendingBookings.length}টি সরাসরি বুকিং অনুরোধ`
                              : `${pendingBookings.length} Direct Booking Request${pendingBookings.length > 1 ? 's' : ''}`}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {isBn
                              ? 'গ্রহণ করলে কাজটি Assigned Jobs-এ যুক্ত হবে; প্রত্যাখ্যান করলে অনুরোধটি তালিকা থেকে সরে যাবে'
                              : 'Accept to move the job to Assigned Jobs, or reject to remove it from New Requests'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {pendingBookings.map((b) => {
                        const remainingMs = getPendingAutoDiscardRemainingMs(b);
                        return (
                          <div
                            key={b.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-[#0D1322] border border-amber-200/80 dark:border-white/[0.08]"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {b.customer?.name || (isBn ? 'নতুন গ্রাহক' : 'Customer')}
                                </span>
                                {b.isEmergency && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                                    24/7
                                  </span>
                                )}
                                <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                                  #{b.bookingNumber}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  · {formatBdDateTime(b.scheduledAt)}
                                </span>
                                {remainingMs !== null && remainingMs > 0 && (
                                  <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                                    • {formatAutoDiscardCountdown(remainingMs, isBn)}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-700 dark:text-slate-200 font-medium">
                                {b.service?.title ? `${b.service.title} — ` : ''}
                                {b.problemDescription || (isBn ? 'সার্ভিস অনুরোধ' : 'Service request')}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{b.addressCity || 'Dhaka'}</span>
                                <span>·</span>
                                <span className="font-semibold text-amber-600 dark:text-amber-400">
                                  {isBn
                                    ? `রেট ৳${Math.round(getDirectBookingRate(b, profile?.hourlyRate)).toLocaleString('en-US')}/ঘণ্টা · কাজ শেষে বিল`
                                    : `Rate ৳${Math.round(getDirectBookingRate(b, profile?.hourlyRate)).toLocaleString('en-US')}/hr · Bill after work`}
                                </span>
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={isSuspended}
                                onClick={() => handleAcceptBooking(b.id)}
                                title={isSuspended ? 'Account suspended — pay commission due to accept new jobs' : undefined}
                                className={isSuspended
                                  ? 'px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-400 text-xs font-semibold cursor-not-allowed opacity-60'
                                  : 'px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer'}
                              >
                                {isBn ? 'গ্রহণ করুন' : 'Accept'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openRejectModal(b)}
                                className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                {isBn ? 'প্রত্যাখ্যান' : 'Reject'}
                              </button>
                              <Link
                                to={`/bookings/${b.id}`}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-500/60 transition-colors"
                              >
                                {isBn ? 'বিস্তারিত' : 'Details'}
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {pendingBookings.length === 0 && openRequests.length === 0 ? (
                  <div className="p-12 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="w-10 h-10 text-slate-400 mx-auto mb-2 opacity-60" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('noOpenRequestsTitle')}</p>
                    <p className="mt-1">{t('noOpenRequestsDesc')}</p>
                  </div>
                ) : openRequests.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {openRequests.map((req) => {
                      const myQuote = findProviderQuote(req, profile?.id);
                      const reqDistKm = getBookingDistanceKm(
                        req.addressLat,
                        req.addressLng,
                        profile?.latitude,
                        profile?.longitude
                      );
                      const qCount = req.quotes?.length || 0;
                      return (
                        <div
                          key={req.id}
                          className={`p-4 rounded-2xl bg-white dark:bg-[#0D1322] border transition-all flex flex-col justify-between gap-3 ${selectedJobId === req.id
                            ? 'border-violet-500 shadow-md ring-2 ring-violet-500/30'
                            : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">#{req.bookingNumber}</span>
                              <span className="text-slate-500 text-[11px]">
                                Needed: {formatBdDateTime(req.scheduledAt)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {req.category?.name && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                                  {req.category.name}
                                </span>
                              )}
                              {req.estimatedPrice && req.estimatedPrice > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  Budget ৳{req.estimatedPrice}
                                </span>
                              )}
                              {req.isEmergency && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                  EMERGENCY
                                </span>
                              )}
                              {reqDistKm !== null && (
                                <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                  {reqDistKm.toFixed(1)} km away
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-slate-800 dark:text-slate-200 font-medium line-clamp-3">
                              {req.problemDescription}
                            </p>

                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-slate-400" />
                                {req.addressCity}
                              </span>
                              <span className="font-medium text-amber-600 dark:text-amber-400">
                                {qCount} {qCount === 1 ? 'quote' : 'quotes'}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3 text-slate-400 shrink-0" />
                              Exact address shared after acceptance
                            </p>
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.08]">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedJobId(req.id);
                                setActiveTab('map');
                              }}
                              className="py-1.5 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-center gap-1 cursor-pointer transition-colors"
                              title="Locate customer on map"
                            >
                              <Compass className="w-3.5 h-3.5 text-violet-500" />
                              <span>Map</span>
                            </button>
                            {myQuote ? (
                              <div className="flex-1 flex flex-wrap items-center justify-end gap-1.5">
                                <span className="py-1.5 px-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1 select-none">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>৳{myQuote.estimatedPrice}</span>
                                </span>
                                {myQuote.status === 'PENDING' && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isSuspended}
                                      onClick={() => openQuoteModal(req, myQuote)}
                                      className={isSuspended
                                        ? 'py-1.5 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-400 text-xs font-semibold cursor-not-allowed opacity-60'
                                        : 'py-1.5 px-2.5 rounded-xl border border-amber-400/50 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 text-xs font-semibold cursor-pointer'}
                                    >
                                      {isBn ? 'সম্পাদনা' : 'Edit'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleWithdrawQuote(req.id, myQuote.id)}
                                      className="py-1.5 px-2.5 rounded-xl border border-rose-400/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold cursor-pointer"
                                    >
                                      {isBn ? 'প্রত্যাহার' : 'Withdraw'}
                                    </button>
                                  </>
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isSuspended}
                                onClick={() => openQuoteModal(req)}
                                title={isSuspended ? 'Account suspended — pay commission due to submit quotes' : undefined}
                                className={isSuspended
                                  ? 'flex-1 justify-center py-1.5 px-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 text-xs font-semibold flex items-center gap-1.5 cursor-not-allowed opacity-60'
                                  : 'btn-primary flex-1 justify-center !py-1.5 text-xs flex items-center gap-1.5'}
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{t('submitQuoteBtn')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: JOB LOCATIONS MAP */}
            {activeTab === 'map' && (
              <CustomerWorkMapCanvas
                state={mapState}
                providerId={profile?.id}
                providerCity={profile?.city || 'Dhaka'}
                providerRadiusKm={profile?.serviceRadiusKm || 15}
                selectedJobId={selectedJobId}
                onSelectJob={(job) => setSelectedJobId(job.id)}
                onSubmitQuote={openQuoteModal}
                onAcceptBooking={handleAcceptBooking}
                onRejectBooking={openRejectModal}
                height="580px"
              />
            )}

            {/* TAB 4: PREVIOUS ACTIVITY (Completed & Cancelled Jobs History) */}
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
                  b.customer?.name?.toLowerCase().includes(query) ||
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

                  {filteredHistory.length === 0 ? (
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
                            ? 'আপনার সম্পন্ন বা বাতিল হওয়া কাজগুলো এখানে দেখা যাবে।'
                            : 'Completed and cancelled jobs will appear here.'
                          : isBn
                            ? 'অন্য ফিল্টার বা শব্দ দিয়ে চেষ্টা করুন।'
                            : 'Try adjusting your filter or search term.'
                      }
                      action={
                        <button
                          type="button"
                          onClick={() => selectTab('jobs')}
                          className="btn-primary !text-xs !py-2 !px-4 cursor-pointer"
                        >
                          {t('assignedJobs')}
                        </button>
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      {filteredHistory.map((b) => {
                        const isCompleted = b.status === 'COMPLETED';
                        const counterpartName = b.customer?.name || (isBn ? 'গ্রাহক' : 'Customer');
                        const counterpartAvatar = b.customer?.avatarUrl;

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

                            <div className="shrink-0 flex flex-wrap items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-white/[0.06]">
                              {b.invoice?.totalAmount != null && (
                                <div className="text-right pr-1">
                                  <span className="text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                                    ৳{Math.round(Number(b.invoice.totalAmount)).toLocaleString('en-US')}
                                  </span>
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-1.5">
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
            {/* TAB 4: EARNINGS & INVOICES */}
            {activeTab === 'earnings' && (() => {
              const ledgerEntries: any[] = Array.isArray(earnings?.ledgerEntries) ? earnings.ledgerEntries : [];
              const ledgerByBookingId = new Map<string, any>(
                ledgerEntries.map((le) => [String(le.bookingId), le])
              );
              const cashLedgerEntries: any[] = Array.isArray(earnings?.cashLedgerEntries) ? earnings.cashLedgerEntries : [];

              const jobRows = [...bookings]
                .filter((b) => b.status === 'COMPLETED' || Boolean(b.invoice) || ledgerByBookingId.has(String(b.id)))
                .sort((a, b) => {
                  const ta = new Date(a.invoice?.createdAt || a.updatedAt || a.scheduledAt).getTime() || 0;
                  const tb = new Date(b.invoice?.createdAt || b.updatedAt || b.scheduledAt).getTime() || 0;
                  return tb - ta;
                });

              const paidRows = jobRows.filter((b) => b.invoice?.status === 'PAID');
              const awaitingPayRows = jobRows.filter((b) => b.invoice && b.invoice.status !== 'PAID');
              const awaitingInvoiceRows = jobRows.filter((b) => b.status === 'COMPLETED' && !b.invoice);

              const rowNet = (b: Booking) => {
                const ledger = ledgerByBookingId.get(String(b.id));
                if (ledger?.status === 'REVERSED' || b.status === 'CANCELLED') return 0;
                if (ledger) return Number(ledger.netPayout ?? 0);
                const gross = Number(b.invoice?.totalAmount ?? getBookingAgreedAmount(b));
                if (b.invoice?.netPayout !== undefined) return Number(b.invoice.netPayout);
                return computeCommissionBreakdown(gross).netPayout;
              };

              const computedPaidNet = paidRows.reduce((acc, b) => acc + rowNet(b), 0);
              const totalEarnedNet = Number(earnings?.totalNet ?? earnings?.totalEarnings ?? computedPaidNet);
              const totalBalanceAmt = Number(earnings?.totalBalance ?? totalEarnedNet);
              const paidCashCommission = Number(earnings?.paidCommission ?? 0);
              const activePaidCount = paidRows.filter((b) => {
                const ledger = ledgerByBookingId.get(String(b.id));
                return ledger?.status !== 'REVERSED' && b.status !== 'CANCELLED';
              }).length;
              const commissionDueCash = Number(earnings?.commissionDue ?? 0);
              const dueOnlyRows = cashLedgerEntries.filter((e) => e.status === 'DUE');
              const sortedTransactions = [...ledgerEntries].sort(
                (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
              );
              const pendingJobs = jobRows.filter((b) => b.invoice?.status !== 'PAID' && !ledgerByBookingId.has(String(b.id)));
              const insufficientForFullDue = commissionDueCash > totalBalanceAmt + 0.01;
              const isMobileMethod = (m: string) => m === 'BKASH_SANDBOX' || m === 'NAGAD_SANDBOX' || m === 'ROCKET_SANDBOX';
              const activePayMethod =
                duePayMethod === 'WALLET_BALANCE' && insufficientForFullDue && !partialPayInput
                  ? 'BKASH_SANDBOX'
                  : duePayMethod;

              const handlePayDue = async (payload: { ledgerId?: string; amount?: number; rowAmount?: number }, key: string) => {
                setDuePayError(null);
                setDuePayNotice(null);
                const targetAmt = payload.amount ?? payload.rowAmount ?? commissionDueCash;
                if (activePayMethod === 'WALLET_BALANCE' && targetAmt > totalBalanceAmt + 0.01) {
                  setDuePayMethod('BKASH_SANDBOX');
                  setDuePayError(
                    isBn
                      ? `আপনার মোট ব্যালেন্স (৳${Math.round(totalBalanceAmt).toLocaleString('en-US')}) এই বকেয়ার (৳${Math.round(targetAmt).toLocaleString('en-US')}) চেয়ে কম। আপনার ব্যক্তিগত মোবাইল ব্যাংকিং (বিকাশ / নগদ / রকেট) নির্বাচন করে পরিশোধ করুন।`
                      : `Your Total Balance (৳${Math.round(totalBalanceAmt).toLocaleString('en-US')}) is less than ৳${Math.round(targetAmt).toLocaleString('en-US')}. Switched to personal Mobile Banking — enter your mobile number (optional) and click Pay.`
                  );
                  return;
                }
                const trimmedPhone = personalMobileNumber.trim();
                const phoneDigits = trimmedPhone.replace(/\D/g, '');
                if (isMobileMethod(activePayMethod) && trimmedPhone && (phoneDigits.length < 10 || phoneDigits.length > 15)) {
                  setDuePayError(
                    isBn
                      ? 'সঠিক ব্যক্তিগত মোবাইল ব্যাংকিং নম্বর (১০–১৫ সংখ্যা) দিন বা খালি রাখুন।'
                      : 'Enter a valid personal mobile banking number (10-15 digits) or leave blank.'
                  );
                  return;
                }
                setPayingDueKey(key);
                try {
                  const res = await invoiceService.payCommissionDue({
                    ledgerId: payload.ledgerId,
                    amount: payload.amount,
                    method: activePayMethod,
                    mobileAccount: isMobileMethod(activePayMethod) && trimmedPhone ? trimmedPhone : undefined,
                  });
                  setPartialPayInput('');
                  const paidAmt = Math.round(Number(res.paidAmount || 0)).toLocaleString('en-US');
                  const refCode = res.paymentRef || '';
                  const methodUsed = res.paymentMethod || activePayMethod;
                  const reactivatedNote = res.reactivated
                    ? (isBn ? ' অ্যাকাউন্ট পুনরায় সক্রিয় হয়েছে!' : ' Account automatically reactivated!')
                    : res.graceCleared
                      ? (isBn ? ' সতর্কবার্তা বাতিল হয়েছে!' : ' Grace warning cleared!')
                      : '';
                  setDuePayNotice(
                    isBn
                      ? `${res.source === 'TOTAL_BALANCE' ? 'মোট ব্যালেন্স থেকে' : `${methodUsed} এর মাধ্যমে`} ৳${paidAmt} বকেয়া কমিশন পরিশোধ হয়েছে (রেফ: ${refCode})। বাকি ডিউ: ৳${Math.round(Number(res.remainingTotalDue || 0)).toLocaleString('en-US')}।${reactivatedNote}`
                      : `Paid ৳${paidAmt} ${res.source === 'TOTAL_BALANCE' ? 'from Total Balance' : `via ${methodUsed}`} (Ref: ${refCode}). Remaining due: ৳${Math.round(Number(res.remainingTotalDue || 0)).toLocaleString('en-US')}.${reactivatedNote}`
                  );
                  await fetchData(true);
                } catch (err: any) {
                  setDuePayError(
                    err?.response?.data?.error?.message ||
                    (isBn ? 'কমিশন পরিশোধ করা যায়নি।' : 'Could not complete due payment.')
                  );
                } finally {
                  setPayingDueKey(null);
                }
              };

              return (
                <div className="space-y-4">
                  {/* Provider Wallet Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-blue-500/30">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isBn ? 'মোট ব্যালেন্স' : 'Total Balance'}
                      </p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                        ৳{totalBalanceAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {commissionDueCash > 0
                          ? (isBn
                            ? `${activePaidCount} টি কাজ · ডিউ পরিশোধের পর নিট: ৳${Math.round(totalEarnedNet).toLocaleString('en-US')}`
                            : `${activePaidCount} ${activePaidCount === 1 ? 'job' : 'jobs'} · Net after due: ৳${Math.round(totalEarnedNet).toLocaleString('en-US')}`)
                          : `${activePaidCount} ${isBn ? 'টি কাজ (অনলাইন + নগদ নিট)' : `${activePaidCount === 1 ? 'job' : 'jobs'} (online + cash net)`}`}
                      </p>
                    </div>
                    <div className={`p-4 rounded-2xl bg-white dark:bg-[#0D1322] border ${commissionDueCash > 0 ? 'border-rose-500/60 bg-rose-50/40 dark:bg-rose-500/[0.06] ring-1 ring-rose-500/20' : 'border-slate-200/80 dark:border-white/[0.08]'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          {isBn ? 'কমিশন বাকি / ডিউ (নগদ)' : 'Commission Due (Cash)'}
                        </p>
                        {commissionDueCash > 0 && (
                          <button
                            type="button"
                            onClick={() => document.getElementById('provider-pay-due-section')?.scrollIntoView({ behavior: 'smooth' })}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer shrink-0 transition-colors"
                          >
                            {isBn ? 'পরিশোধ করুন' : 'Pay Due'}
                          </button>
                        )}
                      </div>
                      <p className={`text-2xl font-bold mt-1 tabular-nums ${commissionDueCash > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`}>
                        ৳{commissionDueCash.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {commissionDueCash > 0
                          ? (isBn
                            ? `${dueOnlyRows.length}টি নগদ কাজের ১০% ডিউ (সীমা ৳${Math.round(suspendLimitAmount).toLocaleString('en-US')})`
                            : `${dueOnlyRows.length} cash ${dueOnlyRows.length === 1 ? 'job' : 'jobs'} owed · Paid ৳${Math.round(paidCashCommission).toLocaleString('en-US')}`)
                          : (isBn
                            ? `কোনো বাকি নেই · পরিশোধিত ৳${Math.round(paidCashCommission).toLocaleString('en-US')}`
                            : `No cash due · Paid ৳${Math.round(paidCashCommission).toLocaleString('en-US')}`)}
                      </p>
                    </div>
                  </div>

                  {/* Cash Commission Due Breakdown & Online / bKash Payment */}
                  {(cashLedgerEntries.length > 0 || commissionDueCash > 0) && (
                    <div id="provider-pay-due-section" className="rounded-2xl bg-white dark:bg-[#0D1322] border border-rose-500/25 overflow-hidden">
                      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-white/[0.08] bg-rose-50/50 dark:bg-rose-500/[0.05] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {isBn ? 'নগদ কাজের বকেয়া কমিশন বিবরণ ও পরিশোধ' : 'Commission Due Breakdown (Cash Jobs)'}
                        </h3>

                        {commissionDueCash > 0 && (
                          <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
                            {insufficientForFullDue && (
                              <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1">
                                {isBn
                                  ? `মোট ব্যালেন্স (৳${Math.round(totalBalanceAmt).toLocaleString('en-US')}) বকেয়ার চেয়ে কম — নিচ থেকে ব্যক্তিগত মোবাইল ব্যাংকিং (বিকাশ / নগদ / রকেট) দিয়ে পরিশোধ করুন।`
                                  : `Total Balance (৳${Math.round(totalBalanceAmt).toLocaleString('en-US')}) is less than due — pay from your personal Mobile Banking account below.`}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5">
                              {([
                                { id: 'WALLET_BALANCE', label: isBn ? `মোট ব্যালেন্স (৳${Math.round(totalBalanceAmt).toLocaleString('en-US')})` : `Total Balance (৳${Math.round(totalBalanceAmt).toLocaleString('en-US')})` },
                                { id: 'BKASH_SANDBOX', label: isBn ? 'ব্যক্তিগত বিকাশ' : 'Personal bKash' },
                                { id: 'NAGAD_SANDBOX', label: isBn ? 'ব্যক্তিগত নগদ' : 'Personal Nagad' },
                                { id: 'ROCKET_SANDBOX', label: isBn ? 'ব্যক্তিগত রকেট' : 'Personal Rocket' },
                                { id: 'SSLCOMMERZ_SANDBOX', label: isBn ? 'অনলাইন (SSLCommerz)' : 'Online (SSLCommerz)' },
                              ] as const).map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  disabled={m.id === 'WALLET_BALANCE' && totalBalanceAmt <= 0}
                                  onClick={() => {
                                    setDuePayMethod(m.id);
                                    if (duePayError) setDuePayError(null);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${activePayMethod === m.id
                                    ? 'bg-pink-600 text-white border-pink-600 shadow-xs'
                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                                    }`}
                                >
                                  {m.label}
                                </button>
                              ))}
                            </div>
                            {isMobileMethod(activePayMethod) && (
                              <input
                                type="tel"
                                value={personalMobileNumber}
                                onChange={(e) => {
                                  setPersonalMobileNumber(e.target.value);
                                  if (duePayError) setDuePayError(null);
                                }}
                                placeholder={isBn ? 'ব্যক্তিগত মোবাইল নম্বর (যেমন 017XXXXXXXX)' : 'Personal mobile number (e.g. 017XXXXXXXX)'}
                                className="w-full sm:w-64 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                              />
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={1}
                                  max={commissionDueCash}
                                  step="1"
                                  value={partialPayInput}
                                  onChange={(e) => {
                                    setPartialPayInput(e.target.value);
                                    if (duePayError) setDuePayError(null);
                                  }}
                                  placeholder={isBn ? 'আংশিক ৳ পরিমাণ' : 'Partial amount (৳)'}
                                  className="w-36 h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  disabled={payingDueKey !== null || !partialPayInput}
                                  onClick={() => {
                                    const amt = Number(partialPayInput);
                                    if (!amt || amt <= 0 || amt > commissionDueCash) {
                                      setDuePayError(
                                        isBn
                                          ? `১ থেকে ৳${commissionDueCash.toLocaleString('en-US')} এর মধ্যে পরিমাণ লিখুন।`
                                          : `Enter a valid amount between ৳1 and ৳${commissionDueCash.toLocaleString('en-US')}.`
                                      );
                                      return;
                                    }
                                    handlePayDue({ amount: amt }, 'CUSTOM');
                                  }}
                                  className="btn-secondary !h-9 !px-3 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {payingDueKey === 'CUSTOM'
                                    ? (isBn ? 'প্রক্রিয়াধীন...' : 'Processing...')
                                    : (isBn ? 'আংশিক পরিশোধ' : 'Pay Partial')}
                                </button>
                              </div>
                              <button
                                type="button"
                                disabled={payingDueKey !== null}
                                onClick={() => handlePayDue({}, 'ALL')}
                                className="btn-primary !h-9 !px-3.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                {payingDueKey === 'ALL'
                                  ? (isBn ? 'পরিশোধ হচ্ছে...' : 'Paying...')
                                  : (isBn
                                    ? `পরিশোধ করুন ৳${commissionDueCash.toLocaleString('en-US')}`
                                    : `Pay Due ৳${commissionDueCash.toLocaleString('en-US')}`)}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {duePayNotice && (
                        <div className="mx-4 mt-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                          {duePayNotice}
                        </div>
                      )}
                      {duePayError && (
                        <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-medium">
                          {duePayError}
                        </div>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.08]">
                            <tr>
                              <th className="py-2.5 px-3 font-semibold">{isBn ? 'কাজ #' : 'Job ID'}</th>
                              <th className="py-2.5 px-3 font-semibold">{isBn ? 'তারিখ' : 'Date'}</th>
                              <th className="py-2.5 px-3 font-semibold">{isBn ? 'গ্রাহক' : 'Customer'}</th>
                              <th className="py-2.5 px-3 font-semibold text-right">{isBn ? 'গৃহীত নগদ' : 'Gross Cash'}</th>
                              <th className="py-2.5 px-3 font-semibold text-center">{isBn ? 'হার' : 'Rate'}</th>
                              <th className="py-2.5 px-3 font-semibold text-right">{isBn ? 'কমিশন বকেয়া' : 'Commission Due'}</th>
                              <th className="py-2.5 px-3 font-semibold">{isBn ? 'অবস্থা' : 'Status'}</th>
                              <th className="py-2.5 px-3 font-semibold text-right">{isBn ? 'কার্যক্রম' : 'Action'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                            {cashLedgerEntries.map((row) => {
                              const gross = Math.round(Number(row.grossAmount || 0));
                              const comm = Math.round(Number(row.commissionAmount || 0));
                              const paidAmt = Math.round(Number(row.paidAmount || 0));
                              const isPaidRow = Boolean(row.isPaid || row.displayStatus === 'PAID');
                              const remDue = row.status === 'DUE' ? Math.max(0, Math.round(Number(row.remainingDue ?? (comm - paidAmt)))) : 0;
                              const statusBadge =
                                isPaidRow
                                  ? (isBn ? 'পরিশোধিত' : 'Paid')
                                  : row.status === 'WAIVED'
                                    ? (isBn ? 'মওকুফ' : 'Waived')
                                    : row.status === 'REVERSED'
                                      ? (isBn ? 'বাতিল / রিভার্সড' : 'Reversed')
                                      : (isBn ? 'বকেয়া' : 'Due');
                              const statusCls =
                                isPaidRow
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                  : row.status === 'REVERSED'
                                    ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                                    : row.status === 'WAIVED'
                                      ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25'
                                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25';

                              return (
                                <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                  <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                    #{row.bookingNumber}
                                    {row.isLegacy && (
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-sans font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                        {isBn ? 'পূর্ববর্তী ফি মডেল' : 'Legacy fee model'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                    {formatNotificationDate(row.createdAt, language)}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200">
                                    {row.customerName}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                                    ৳{gross.toLocaleString('en-US')}
                                  </td>
                                  <td className="py-2.5 px-3 text-center text-slate-500">
                                    {Math.round(Number(row.commissionRate || 0.1) * 100)}%
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                    {row.status === 'DUE' ? (
                                      <span className="font-bold text-rose-600 dark:text-rose-400">
                                        ৳{remDue.toLocaleString('en-US')}
                                        {paidAmt > 0 && (
                                          <span className="block text-[10px] font-normal text-slate-400">
                                            (Paid ৳{paidAmt.toLocaleString('en-US')} of ৳{comm.toLocaleString('en-US')})
                                          </span>
                                        )}
                                      </span>
                                    ) : isPaidRow ? (
                                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                        ৳{comm.toLocaleString('en-US')} paid
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 line-through">৳{comm.toLocaleString('en-US')}</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${statusCls}`}>
                                      {statusBadge}
                                    </span>
                                    {isPaidRow && row.paidAt && (
                                      <span className="block text-[10px] text-slate-400 mt-0.5">
                                        {formatNotificationDate(row.paidAt, language)}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    {row.status === 'DUE' ? (
                                      <button
                                        type="button"
                                        disabled={payingDueKey !== null}
                                        onClick={() => handlePayDue({ ledgerId: row.id, rowAmount: remDue }, row.id)}
                                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-[10px] font-bold hover:opacity-90 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                      >
                                        {payingDueKey === row.id
                                          ? (isBn ? 'পরিশোধ হচ্ছে...' : 'Paying...')
                                          : (isBn ? `পরিশোধ করুন ৳${remDue.toLocaleString('en-US')}` : `Pay ৳${remDue.toLocaleString('en-US')}`)}
                                      </button>
                                    ) : (
                                      <span className="text-[10px] text-slate-400">{row.paymentMethodLabel || '—'}</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Wallet Transaction History (Newest First) */}
                  <div className="rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {isBn ? 'ওয়ালেট লেনদেনের তালিকা' : 'Wallet Transactions'}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {sortedTransactions.length} {isBn ? 'টি লেনদেন' : sortedTransactions.length === 1 ? 'transaction' : 'transactions'}
                      </span>
                    </div>
                    {sortedTransactions.length === 0 && pendingJobs.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        {isBn ? 'এখনো কোনো লেনদেন নেই।' : 'No wallet transactions yet.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                        {sortedTransactions.map((le) => {
                          const methodUpper = String(le.paymentMethod || '').toUpperCase();
                          const isCash = methodUpper === 'CASH' || methodUpper === 'COD';
                          const grossAmt = Math.round(Number(le.grossAmount || 0));
                          const commAmt = Math.round(Number(le.commissionAmount || 0));
                          const netAmt = le.status === 'REVERSED' ? 0 : Math.round(Number(le.netPayout || 0));
                          const isPaidTx = Boolean(le.isPaid || le.displayStatus === 'PAID');
                          const statusBadge =
                            le.status === 'DEDUCTED' || isPaidTx
                              ? (isBn ? 'পরিশোধিত' : 'Paid')
                              : le.status === 'WAIVED'
                                ? (isBn ? 'মওকুফ' : 'Waived')
                                : le.status === 'REVERSED'
                                  ? (isBn ? 'রিভার্সড' : 'Reversed')
                                  : (isBn ? 'বকেয়া' : 'Due');
                          const statusCls =
                            le.status === 'DEDUCTED' || isPaidTx
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                              : le.status === 'DUE'
                                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
                                : le.status === 'WAIVED'
                                  ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400';

                          return (
                            <div key={le.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                                    #{le.bookingNumber}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${isCash
                                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                    : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                                    }`}>
                                    {isCash ? (isBn ? 'নগদ (Cash)' : 'Cash') : (methodUpper === 'SSLCOMMERZ' ? 'SSLCommerz' : 'Online')}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusCls}`}>
                                    {statusBadge}
                                  </span>
                                  {le.isLegacy && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                      {isBn ? 'পূর্ববর্তী ফি মডেল' : 'Legacy fee model'}
                                    </span>
                                  )}
                                </div>
                                <p className="text-slate-500 dark:text-slate-400">
                                  {formatNotificationDate(le.createdAt, language)} · {le.customerName}
                                </p>
                                {le.status === 'REVERSED' ? (
                                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                    {isBn ? 'কমিশন ও নিট আয় ফেরত/বাতিল করা হয়েছে' : 'Refunded / Reversed — Commission & Net ৳0'}
                                  </p>
                                ) : isCash ? (
                                  <p className="text-[11px] font-medium text-slate-800 dark:text-slate-100">
                                    {isBn
                                      ? `নগদ গৃহীত ৳${grossAmt.toLocaleString('en-US')} → কমিশন বাকি ৳${commAmt.toLocaleString('en-US')} → আপনার আয় ৳${netAmt.toLocaleString('en-US')}`
                                      : `Cash received ৳${grossAmt.toLocaleString('en-US')} → Commission Due ৳${commAmt.toLocaleString('en-US')} → Your earning ৳${netAmt.toLocaleString('en-US')}`}
                                  </p>
                                ) : (
                                  <p className="text-[11px] font-medium text-slate-800 dark:text-slate-100">
                                    {isBn
                                      ? `গ্রাহক পরিশোধ করেছেন ৳${grossAmt.toLocaleString('en-US')} → কমিশন −৳${commAmt.toLocaleString('en-US')} → আপনি পেয়েছেন ৳${netAmt.toLocaleString('en-US')}`
                                      : `Customer paid ৳${grossAmt.toLocaleString('en-US')} → Commission −৳${commAmt.toLocaleString('en-US')} → You received ৳${netAmt.toLocaleString('en-US')}`}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <Link to={`/bookings/${le.bookingId}`} className="btn-secondary !py-1.5 !px-3 text-[11px]">
                                  {isBn ? 'বিস্তারিত' : 'View Job'}
                                </Link>
                              </div>
                            </div>
                          );
                        })}

                        {pendingJobs.map((b) => {
                          const hasInvoice = Boolean(b.invoice);
                          const grossAmt = Math.round(Number(b.invoice?.totalAmount ?? 0));
                          const rateAmt = Math.round(getDirectBookingRate(b, profile?.hourlyRate));
                          const bidJob = isBidBooking(b);
                          const quotedAmt = bidJob ? Math.round(getBookingAgreedAmount(b)) : 0;
                          return (
                            <div key={b.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs bg-slate-50/40 dark:bg-slate-900/20">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-slate-900 dark:text-white">#{b.bookingNumber}</span>
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                    {hasInvoice ? (isBn ? 'পেমেন্ট অপেক্ষমাণ' : 'Awaiting Payment') : (isBn ? 'ইনভয়েস বাকি' : 'Awaiting Invoice')}
                                  </span>
                                </div>
                                <p className="text-slate-500 dark:text-slate-400">
                                  {formatNotificationDate(b.invoice?.createdAt || b.updatedAt || b.scheduledAt, language)} · {b.customer?.name || 'Customer'}
                                </p>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                  {hasInvoice
                                    ? (isBn
                                      ? `চূড়ান্ত বিল ৳${grossAmt.toLocaleString('en-US')} — গ্রাহক পেমেন্ট করার পর নিট আয় হিসাব হবে`
                                      : `Final bill ৳${grossAmt.toLocaleString('en-US')} issued — earning finalizes after customer payment`)
                                    : bidJob
                                      ? (isBn
                                        ? `কোট ৳${quotedAmt.toLocaleString('en-US')} — পেমেন্টের জন্য ইনভয়েস তৈরি করুন`
                                        : `Quoted ৳${quotedAmt.toLocaleString('en-US')} — issue invoice to request payment`)
                                      : (isBn
                                        ? `রেট ৳${rateAmt.toLocaleString('en-US')}/ঘণ্টা — কাজের ঘণ্টা/পরিমাণ অনুযায়ী ইনভয়েস তৈরি করুন`
                                        : `Rate ৳${rateAmt.toLocaleString('en-US')}/hr — issue invoice based on completed hours/work`)}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <Link to={`/bookings/${b.id}`} className="btn-secondary !py-1.5 !px-3 text-[11px]">
                                  {b.invoice ? (isBn ? 'ইনভয়েস দেখুন' : 'View Invoice') : (isBn ? 'ইনভয়েস তৈরি করুন' : 'Issue Invoice')}
                                </Link>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Modal for Submitting Quote on Open Request */}
        {selectedRequest && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-4">
            <div className="relative my-auto w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 space-y-4 animate-in fade-in text-slate-900 dark:text-slate-100">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Submit Quote for #{selectedRequest.bookingNumber}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{selectedRequest.problemDescription}</p>

              <form onSubmit={handleSubmitQuote} noValidate className="space-y-4 pt-2">
                {quoteError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-medium">
                    {quoteError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Your Total Estimated Price (৳)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={MAX_SERVICE_AMOUNT}
                    placeholder="e.g. 450 (recommended min ৳100)"
                    value={quotePrice}
                    onChange={(e) => {
                      setQuotePrice(e.target.value);
                      if (quoteError) setQuoteError(null);
                    }}
                    className={`input-base ${quoteError ? '!border-rose-500 ring-1 ring-rose-500/40' : ''}`}
                  />
                  {quoteError && (
                    <p className="text-[11px] text-rose-500 mt-1 font-medium">{quoteError}</p>
                  )}
                  {Number(quotePrice) > 0 && (() => {
                    const split = computeCommissionBreakdown(Number(quotePrice));
                    return (
                      <div className="mt-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200">
                        Customer pays <strong>৳{split.grossAmount.toLocaleString('en-US')}</strong> · Platform commission (10%) <strong className="text-rose-600 dark:text-rose-400">−৳{split.commissionAmount.toLocaleString('en-US')}</strong> · You receive <strong className="text-emerald-600 dark:text-emerald-400">৳{split.netPayout.toLocaleString('en-US')}</strong>
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Note for Homeowner
                  </label>
                  <textarea
                    rows={3}
                    value={quoteNote}
                    onChange={(e) => setQuoteNote(e.target.value)}
                    placeholder="e.g. Can complete job in 2 hours with genuine parts and guarantee included."
                    className="w-full rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/[0.08] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500 resize-none"
                  />
                </div>

                {confirmingQuote && (() => {
                  const split = computeCommissionBreakdown(Number(quotePrice));
                  return (
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-xs space-y-1">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {editingQuoteId
                          ? `Confirm updating quote to ৳${split.grossAmount.toLocaleString('en-US')} for ${selectedRequest.customer?.name || 'Customer'}?`
                          : `Send quote ৳${split.grossAmount.toLocaleString('en-US')} to ${selectedRequest.customer?.name || 'Customer'} for #${selectedRequest.bookingNumber}?`}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        Customer pays <strong>৳{split.grossAmount.toLocaleString('en-US')}</strong> · Platform commission (10%) <strong className="text-rose-600 dark:text-rose-400">−৳{split.commissionAmount.toLocaleString('en-US')}</strong> · You receive <strong className="text-emerald-600 dark:text-emerald-400">৳{split.netPayout.toLocaleString('en-US')}</strong>
                      </p>
                    </div>
                  );
                })()}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmingQuote) {
                        setConfirmingQuote(false);
                      } else {
                        setSelectedRequest(null);
                      }
                    }}
                    className="btn-secondary !py-2 !px-4"
                  >
                    {confirmingQuote ? 'Back to Edit' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={submittingQuote}
                    className="btn-primary !py-2 !px-5"
                  >
                    {submittingQuote
                      ? 'Submitting...'
                      : confirmingQuote
                        ? (editingQuoteId ? 'Confirm Update' : 'Confirm & Send Quote')
                        : 'Review Quote'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Modal for Rejecting Pending Booking */}
        {rejectingBooking && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-4">
            <div className="relative my-auto w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 space-y-4 animate-in fade-in text-slate-900 dark:text-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {isBn ? `বুকিং #${rejectingBooking.bookingNumber} প্রত্যাখ্যান` : `Reject Booking #${rejectingBooking.bookingNumber}`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isBn ? 'গ্রাহক আপনার কারণটি দেখতে পাবেন' : 'The customer will see your reason'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleConfirmReject} className="space-y-3 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {(isBn
                    ? ['সময়সূচী মিলছে না', 'এলাকা অনেক দূরে', 'অন্য কাজে ব্যস্ত']
                    : ['Unavailable at requested time', 'Location too far', 'Currently on another job']
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRejectReason(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${rejectReason === preset
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'কারণ' : 'Reason for rejection'}
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder={isBn ? 'প্রত্যাখ্যানের কারণ লিখুন...' : 'Explain briefly why you cannot take this job...'}
                    className="w-full rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/[0.08] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-rose-500 resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setRejectingBooking(null)}
                    className="btn-secondary !py-2 !px-4"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={rejecting}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {rejecting
                      ? isBn ? 'প্রক্রিয়াধীন...' : 'Rejecting...'
                      : isBn ? 'প্রত্যাখ্যান নিশ্চিত করুন' : 'Confirm Reject'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <ProfilePhotoModal
          isOpen={showAvatarModal}
          onClose={() => setShowAvatarModal(false)}
          name={profile?.user?.name || user?.name || 'Service Provider'}
          avatarUrl={profile?.user?.avatarUrl || user?.avatarUrl}
          onUpdated={() => fetchData(true)}
        />
      </div>
    </div>
  );
};
