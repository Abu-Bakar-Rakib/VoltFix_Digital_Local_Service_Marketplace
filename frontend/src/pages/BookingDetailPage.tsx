import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { bookingService } from '../services/booking.service';
import { invoiceService } from '../services/invoice.service';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Booking } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ChatDrawer } from '../components/chat/ChatDrawer';
import { InvoiceModal } from '../components/invoice/InvoiceModal';
import { ReviewModal } from '../components/review/ReviewModal';
import { LiveTrackingMap } from '../components/maps/LiveTrackingMap';
import { JobProgressTracker } from '../components/booking/JobProgressTracker';
import { formatBdDateTime } from '../utils/dateTime';
import { computeCommissionBreakdown, getBookingAgreedAmount, getDirectBookingRate, isBidBooking } from '../utils/bookingUtils';
import {
  formatAutoDiscardCountdown,
  getPendingAutoDiscardRemainingMs,
} from '../utils/bookingUtils';
import { getBookingDistanceKm, formatDistanceKm } from '../utils/distance';
import {
  Calendar,
  Clock,
  MapPin,
  Phone,
  FileText,
  Star,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Truck,
  Wrench,
  Navigation,
  Home,
  ChevronRight,
  Banknote,
} from 'lucide-react';

export const BookingDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isCustomer, isElectrician } = useAuth();
  const { t, language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [chatOpen, setChatOpen] = useState<boolean>(
    searchParams.get('chat') === 'true'
  );
  const [invoiceModalOpen, setInvoiceModalOpen] = useState<boolean>(false);
  const [reviewModalOpen, setReviewModalOpen] = useState<boolean>(false);
  const [requestSentBanner, setRequestSentBanner] = useState<boolean>(
    searchParams.get('requestSent') === 'true' || searchParams.get('showDispatch') === 'true'
  );

  const [gatewayBanner, setGatewayBanner] = useState<{ status: 'success' | 'failed' | 'cancelled' | 'pending'; tranId?: string } | null>(null);

  useEffect(() => {
    const pStatus = searchParams.get('paymentStatus');
    const pTranId = searchParams.get('tranId') || undefined;
    const hasRequestSent =
      searchParams.get('requestSent') === 'true' || searchParams.get('showDispatch') === 'true';
    if (hasRequestSent) {
      setRequestSentBanner(true);
    }
    if (hasRequestSent || pStatus) {
      if (pStatus === 'success' || pStatus === 'failed' || pStatus === 'cancelled' || pStatus === 'pending') {
        setGatewayBanner({ status: pStatus, tranId: pTranId });
      }
      const next = new URLSearchParams(searchParams);
      next.delete('requestSent');
      next.delete('showDispatch');
      next.delete('paymentStatus');
      next.delete('tranId');
      next.delete('review');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [acknowledgingPayment, setAcknowledgingPayment] = useState<boolean>(false);
  const [disputeOpen, setDisputeOpen] = useState<boolean>(false);
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [disputeDescription, setDisputeDescription] = useState<string>('');
  const [disputeFiles, setDisputeFiles] = useState<File[]>([]);
  const [submittingDispute, setSubmittingDispute] = useState<boolean>(false);
  const [disputeNotice, setDisputeNotice] = useState<string | null>(null);
  const [reasonModalMode, setReasonModalMode] = useState<'cancel' | 'reject' | null>(null);
  const [reasonInput, setReasonInput] = useState<string>('');
  const [submittingCancelOrReject, setSubmittingCancelOrReject] = useState<boolean>(false);
  const [startOtpInput, setStartOtpInput] = useState<string>('');

  const fetchBooking = () => {
    if (id) {
      bookingService
        .getBookingById(id)
        .then(setBooking)
        .catch((err: any) => console.error(err))
        .finally(() => setLoading(false));
    }
  };

  useEffect(() => {
    fetchBooking();
    const timer = setInterval(() => {
      if (id) {
        bookingService.getBookingById(id).then(setBooking).catch(() => { });
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 transition-colors">
        <LoadingSpinner label="Loading booking details & live status..." />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white p-4 transition-colors">
        <h2 className="text-xl font-bold mb-2">Booking Not Found</h2>
        <button
          onClick={() => navigate('/dashboard')}
          className="btn-primary"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const isCompleted = booking.status === 'COMPLETED';
  const isCancelled = booking.status === 'CANCELLED';
  const canChat = booking.status !== 'PENDING';
  const canCancel = !['ON_THE_WAY', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].includes(booking.status);
  const providerDistanceKm = getBookingDistanceKm(
    booking.addressLat,
    booking.addressLng,
    booking.electrician?.latitude,
    booking.electrician?.longitude
  );
  const latestCompletedPayment = booking.payments?.find((p) => p.status === 'COMPLETED');
  const pendingCashPayment = booking.payments?.find((p) => p.status === 'PENDING' && ['CASH', 'COD'].includes(p.method));
  const isBookingPaid = Boolean(latestCompletedPayment || booking.invoice?.status === 'PAID');

  const counterpartName = isCustomer
    ? booking.electrician?.user?.name || 'Assigned Specialist'
    : booking.customer?.name || 'Customer';

  const getStatusLabel = (s: string) => {
    switch (s) {
      case 'PENDING':
        return t('statusPending');
      case 'ACCEPTED':
        return t('statusAccepted');
      case 'ON_THE_WAY':
        return t('statusOnTheWay');
      case 'IN_PROGRESS':
        return t('statusInProgress');
      case 'COMPLETED':
        return t('statusCompleted');
      case 'CANCELLED':
        return t('statusCancelled');
      default:
        return s.replace(/_/g, ' ');
    }
  };

  // Handle status update
  const handleUpdateStatus = async (toStatus: string, reason?: string, otp?: string) => {
    setActionError(null);
    try {
      await bookingService.updateStatus(booking.id, toStatus, reason, otp);
      setStartOtpInput('');
      fetchBooking();
    } catch (err: any) {
      setActionError(err.response?.data?.error?.message || 'Failed to update status.');
    }
  };

  const handleCancelBooking = () => {
    setReasonInput(isBn ? 'সময়সূচী পরিবর্তন করতে চাই' : 'Need to reschedule');
    setReasonModalMode('cancel');
  };

  const handleRejectBooking = () => {
    setReasonInput(isBn ? 'এই মুহূর্তে সময়সূচী মিলছে না' : 'Unavailable at the requested time');
    setReasonModalMode('reject');
  };

  const handleConfirmCancelOrReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonModalMode || submittingCancelOrReject) return;
    const trimmed = reasonInput.trim();
    if (!trimmed) return;
    setSubmittingCancelOrReject(true);
    setActionError(null);
    try {
      await bookingService.cancelBooking(booking.id, trimmed);
      setReasonModalMode(null);
      setReasonInput('');
      fetchBooking();
    } catch (err: any) {
      setActionError(
        err.response?.data?.error?.message ||
        (reasonModalMode === 'reject' ? 'Failed to reject booking.' : 'Failed to cancel booking.')
      );
      setReasonModalMode(null);
    } finally {
      setSubmittingCancelOrReject(false);
    }
  };

  const handleAcknowledgePayment = async (paymentId: string) => {
    setAcknowledgingPayment(true);
    setActionError(null);
    try {
      await invoiceService.acknowledgePayment(paymentId);
      fetchBooking();
    } catch (err: any) {
      setActionError(err.response?.data?.error?.message || 'Failed to acknowledge payment.');
    } finally {
      setAcknowledgingPayment(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-5 sm:py-8 px-3 sm:px-6 lg:px-10 transition-colors">
      <div className="w-full space-y-4 sm:space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <Link
              to="/"
              className="flex items-center gap-1 hover:text-volt-600 dark:hover:text-volt-400 transition-colors font-semibold"
            >
              <Home className="w-3.5 h-3.5" />
              <span>{t('navHome')}</span>
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <Link
              to={isElectrician ? '/service-provider/dashboard' : '/dashboard'}
              className="hover:text-volt-600 dark:hover:text-volt-400 transition-colors font-medium"
            >
              {t('navDashboard')}
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="text-slate-900 dark:text-white font-semibold">
              #{booking.bookingNumber}
            </span>
          </div>

          {(() => {
            const remMs = getPendingAutoDiscardRemainingMs(booking);
            if (remMs === null) return null;
            return (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                {formatAutoDiscardCountdown(remMs, isBn)}
              </span>
            );
          })()}
        </div>

        {requestSentBanner && booking.status === 'PENDING' && (
          <div className="px-4 py-3 rounded-xl border bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {isBn
                ? 'অনুরোধ পাঠানো হয়েছে, প্রোভাইডারের উত্তরের অপেক্ষায়।'
                : 'Request sent, waiting for reply.'}
            </span>
            <button
              type="button"
              onClick={() => setRequestSentBanner(false)}
              className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {actionError && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Interactive Milestone Progress Tracker */}
        <JobProgressTracker
          status={booking.status}
          statusHistory={booking.statusHistory}
          cancellationReason={booking.cancellationReason}
          cancelledById={booking.cancelledBy_id}
          customerId={booking.customerId}
          createdAt={booking.createdAt}
          updatedAt={booking.updatedAt}
          isBn={isBn}
          title={t('jobTrackerTitle')}
          getStatusLabel={getStatusLabel}
        />

        {/* Scheduled Notice (before provider starts travel) OR Route Preview (ON_THE_WAY only) */}
        {!isCompleted && !isCancelled && booking.electrician && (
          booking.status === 'ON_THE_WAY' || booking.status === 'IN_PROGRESS' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-amber-500" />
                  <span>{isBn ? 'রুট প্রিভিউ' : 'Route Preview'}</span>
                </h2>
              </div>

              <LiveTrackingMap
                customerLocation={[booking.addressLat || 23.8103, booking.addressLng || 90.4125]}
                electricianLocation={[
                  booking.electrician?.latitude || (booking.addressLat ? booking.addressLat + 0.018 : 23.7925),
                  booking.electrician?.longitude || (booking.addressLng ? booking.addressLng - 0.015 : 90.4078),
                ]}
                electricianName={booking.electrician?.user?.name || counterpartName}
                electricianPhone={isElectrician ? undefined : (booking.electricianPhone || booking.electrician?.user?.phone)}
                electricianAvatar={booking.electrician?.user?.avatarUrl}
                customerName={booking.customer?.name}
                customerPhone={booking.customerPhone || booking.customer?.phone}
                customerAvatar={booking.customer?.avatarUrl}
                customerAddress={`${booking.addressStreet}, ${booking.addressCity}`}
                bookingStatus={booking.status}
                isEmergency={booking.isEmergency}
                onOpenChat={() => canChat && setChatOpen(true)}
              />
            </div>
          ) : (
            <div className="px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {isBn
                    ? `নির্ধারিত সময়: ${formatBdDateTime(booking.scheduledAt, 'bn')} — কারিগর এখনো যাত্রা শুরু করেননি`
                    : `Scheduled for ${formatBdDateTime(booking.scheduledAt, 'en')} — provider has not started yet`}
                </span>
              </div>
              {providerDistanceKm !== null && (
                <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                  {`${formatDistanceKm(providerDistanceKm, language)} ${isBn ? 'দূরে' : 'away'}`}
                </span>
              )}
            </div>
          )
        )}

        {/* Details Grid: Left Information & Right Actions */}
        {gatewayBanner && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${gatewayBanner.status === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : gatewayBanner.status === 'pending'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
          >
            <span>
              {gatewayBanner.status === 'success'
                ? isBn
                  ? `SSLCommerz পেমেন্ট সম্পন্ন হয়েছে${gatewayBanner.tranId ? ` (TrxID: ${gatewayBanner.tranId})` : ''}।`
                  : `SSLCommerz payment confirmed${gatewayBanner.tranId ? ` (TrxID: ${gatewayBanner.tranId})` : ''}.`
                : gatewayBanner.status === 'pending'
                  ? isBn
                    ? `SSLCommerz পেমেন্ট যাচাইয়ের জন্য হোল্ড করা হয়েছে${gatewayBanner.tranId ? ` (TrxID: ${gatewayBanner.tranId})` : ''}।`
                    : `SSLCommerz payment is held for verification${gatewayBanner.tranId ? ` (TrxID: ${gatewayBanner.tranId})` : ''}.`
                  : gatewayBanner.status === 'cancelled'
                    ? isBn
                      ? 'SSLCommerz পেমেন্ট বাতিল করা হয়েছে। আপনি চাইলে আবার চেষ্টা করতে পারেন।'
                      : 'SSLCommerz payment was cancelled. You can retry anytime.'
                    : isBn
                      ? 'SSLCommerz পেমেন্ট ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
                      : 'SSLCommerz payment failed. Please try again.'}
            </span>
            <button
              type="button"
              onClick={() => setGatewayBanner(null)}
              className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Left 2 Cols: Compact Service & Location Summary */}
          <div className="lg:col-span-2">
            <div className="px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl glass-panel border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm dark:shadow-none">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800/80">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {t('jobRequestDetails')}
                </h3>
                <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                  #{booking.bookingNumber}
                </span>
              </div>

              {/* Service Name, Provider Name & Amount Summary (Always Visible) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="px-3 py-2 rounded-xl bg-amber-500/[0.06] dark:bg-amber-500/10 border border-amber-500/20">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block leading-tight">
                    {isBn ? 'সেবা' : 'Service'}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white truncate block">
                    {booking.service?.title || booking.category?.name || (isBn ? 'সাধারণ ইলেকট্রিক্যাল সেবা' : 'General Electrical Service')}
                  </span>
                </div>
                <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block leading-tight">
                    {isBn ? 'সার্ভিস প্রোভাইডার' : 'Provider'}
                    {booking.customer?.name ? ` · ${isBn ? 'গ্রাহক' : 'Customer'}: ${booking.customer.name}` : ''}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white truncate block">
                    {booking.electrician?.user?.name || (isBn ? 'নির্ধারণের অপেক্ষায়' : 'Awaiting Assignment')}
                  </span>
                </div>
                <div className="px-3 py-2 rounded-xl bg-emerald-500/[0.06] dark:bg-emerald-500/10 border border-emerald-500/20">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block leading-tight">
                    {booking.invoice
                      ? (isBn ? 'ইনভয়েস মোট' : 'Invoice Total')
                      : isBidBooking(booking)
                        ? (isBn ? 'চুক্তিকৃত মূল্য' : 'Agreed Amount')
                        : (isBn ? 'বেস রেট' : 'Base Rate')}
                  </span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 block tabular-nums">
                    {booking.invoice
                      ? `৳${Number(booking.invoice.totalAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : isBidBooking(booking)
                        ? `৳${Math.round(getBookingAgreedAmount(booking)).toLocaleString('en-US')}`
                        : `৳${Math.round(getDirectBookingRate(booking)).toLocaleString('en-US')}/hr`}
                  </span>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-snug bg-slate-100/90 dark:bg-slate-800/60 px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 font-medium">
                {booking.problemDescription}
              </p>

              {Array.isArray(booking.photos) && booking.photos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {booking.photos.map((photo, idx) => (
                    <a
                      key={photo.id || idx}
                      href={photo.photoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 hover:border-amber-500 transition-colors"
                    >
                      <img src={photo.photoUrl} alt={photo.caption || `Problem photo ${idx + 1}`} className="w-full h-full object-cover" />
                    </a>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                  <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block leading-tight">
                      {t('scheduledAtLabel')}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate block">
                      {formatBdDateTime(booking.scheduledAt, language)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                  <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block leading-tight">
                      {isBn ? 'সেবার ঠিকানা' : 'Service Address'}
                      {providerDistanceKm !== null && (
                        <span className="ml-1.5 font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                          {`• ${formatDistanceKm(providerDistanceKm, language)} ${isBn ? 'দূরে' : 'away'}`}
                        </span>
                      )}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate block" title={`${booking.addressStreet}, ${booking.addressCity}`}>
                      {booking.addressStreet}, {booking.addressCity}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                  <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <div className="min-w-0">
                    {isCustomer && booking.startOtp && ['ACCEPTED', 'ON_THE_WAY'].includes(booking.status) && (
                      <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold text-purple-800 dark:text-purple-200 block">
                            {isBn ? 'কাজ শুরুর OTP কোড' : 'Start Work OTP'}
                          </span>
                          <span className="text-[11px] text-purple-700/80 dark:text-purple-300/80">
                            {isBn ? 'প্রোভাইডার এলে এই কোডটি দিন' : 'Share this 4-digit code when specialist arrives'}
                          </span>
                        </div>
                        <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-purple-500/40 font-mono text-base font-extrabold tracking-widest text-purple-700 dark:text-purple-300 shrink-0">
                          {booking.startOtp}
                        </span>
                      </div>
                    )}

                    {(() => {
                      const contactLabel = isCustomer
                        ? isBn
                          ? 'সার্ভিস প্রোভাইডার ফোন:'
                          : 'Service Provider Phone:'
                        : t('customerPhoneLabel');
                      const contactPhone = isCustomer
                        ? booking.electricianPhone || booking.electrician?.user?.phone
                        : booking.customerPhone;
                      const fallbackText = isCustomer
                        ? isBn
                          ? 'এখনও নির্ধারিত হয়নি'
                          : 'Not assigned yet'
                        : 'Not provided';
                      const canCall = Boolean(contactPhone && !contactPhone.startsWith('[Protected'));

                      return (
                        <>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block leading-tight">
                            {contactLabel}
                          </span>
                          {canCall ? (
                            <a
                              href={`tel:${contactPhone}`}
                              className="font-semibold text-slate-900 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 transition-colors block truncate"
                            >
                              {contactPhone}
                            </a>
                          ) : (
                            <span className="font-semibold text-slate-500 dark:text-slate-400 block truncate">
                              {contactPhone || fallbackText}
                            </span>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Actions & Billing (moves first on mobile once job is completed) */}
          <div className={`space-y-4 ${isCompleted ? 'order-first lg:order-last' : ''}`}>
            {/* Electrician Controls */}
            {isElectrician && !isCancelled && (
              <div className="px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl glass-panel border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-sm dark:shadow-none">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {t('jobManagement')}
                </h3>

                {booking.status === 'PENDING' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={Boolean(booking.electrician?.isSuspended)}
                      onClick={() => handleUpdateStatus('ACCEPTED', 'Accepted by pro')}
                      title={booking.electrician?.isSuspended ? 'Account suspended — pay commission due before accepting jobs' : undefined}
                      className={booking.electrician?.isSuspended
                        ? 'w-full py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 font-bold text-xs flex items-center justify-center gap-1.5 cursor-not-allowed opacity-60'
                        : 'w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer'}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{t('acceptBooking')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRejectBooking}
                      className="w-full py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>{isBn ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                    </button>
                  </div>
                )}

                {booking.status === 'ACCEPTED' && (
                  <button
                    onClick={() => handleUpdateStatus('ON_THE_WAY', 'En route to customer')}
                    className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <Truck className="w-4 h-4" />
                    {t('markOnTheWay')}
                  </button>
                )}

                {booking.status === 'ON_THE_WAY' && (
                  <div className="space-y-2">
                    {booking.hasStartOtp && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          {isBn ? 'গ্রাহকের ৪-ডিজিট OTP দিন' : 'Customer 4-Digit Start OTP'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={startOtpInput}
                          onChange={(e) => setStartOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          placeholder="e.g. 4821"
                          className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-purple-500/40 px-3 py-2 text-xs font-mono font-bold tracking-widest text-center text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={Boolean(booking.hasStartOtp) && startOtpInput.length !== 4}
                      onClick={() => handleUpdateStatus('IN_PROGRESS', 'Arrived and started diagnostic', startOtpInput)}
                      className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Wrench className="w-4 h-4" />
                      {t('startWork')}
                    </button>
                  </div>
                )}

                {booking.status === 'IN_PROGRESS' && (
                  <button
                    onClick={() => handleUpdateStatus('COMPLETED', 'Electrical work completed and tested')}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {t('markCompleted')}
                  </button>
                )}

                {(() => {
                  const bidJob = isBidBooking(booking);
                  const canCreateDirectInvoice = booking.status === 'COMPLETED' || Boolean(booking.invoice);
                  if (!bidJob && !canCreateDirectInvoice) {
                    if (!['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(booking.status)) return null;
                    return (
                      <div className="space-y-1">
                        <button
                          type="button"
                          disabled
                          className="w-full py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 border border-slate-300/70 dark:border-slate-700 text-slate-400 dark:text-slate-500 font-bold text-xs flex items-center justify-center gap-2 opacity-60 cursor-not-allowed"
                        >
                          <FileText className="w-4 h-4" />
                          {t('createInvoice')}
                        </button>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                          {isBn
                            ? 'কাজ সম্পন্ন করার পর ঘণ্টা/কাজের পরিমাণ অনুযায়ী চূড়ান্ত বিল তৈরি করুন।'
                            : 'Complete the job first to set final hours/work amount and issue the invoice.'}
                        </p>
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-2">
                      <button
                        onClick={() => setInvoiceModalOpen(true)}
                        className={
                          booking.status === 'COMPLETED' && !booking.invoice
                            ? 'btn-primary w-full justify-center !py-2.5 text-xs flex items-center gap-2 cursor-pointer'
                            : 'w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-volt-600 dark:text-volt-400 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer'
                        }
                      >
                        <FileText className="w-4 h-4" />
                        {booking.invoice
                          ? (isBn ? 'ইনভয়েস দেখুন (লকড)' : 'View Invoice (Locked)')
                          : t('createInvoice')}
                      </button>

                      {booking.invoice && (
                        <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-[11px] flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            {isBn ? 'পেমেন্ট অবস্থা:' : 'Payment Status:'}
                          </span>
                          <span className={`font-bold ${latestCompletedPayment || booking.invoice.status === 'PAID'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : pendingCashPayment
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                            }`}>
                            {latestCompletedPayment || booking.invoice.status === 'PAID'
                              ? `${isBn ? 'পরিশোধিত' : 'Paid'}${latestCompletedPayment?.transactionId ? ` · TrxID: ${latestCompletedPayment.transactionId}` : ''}`
                              : pendingCashPayment
                                ? (isBn ? 'ক্যাশ নিশ্চিতকরণ বাকি' : 'Cash Pending')
                                : (isBn ? 'অপরিশোধিত (Unpaid)' : 'Unpaid')}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {pendingCashPayment && !latestCompletedPayment && (
                  <div className="pt-3 mt-1 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 space-y-2.5">
                      <div className="flex items-start gap-2">
                        <Banknote className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div className="text-xs flex-1 space-y-1">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {isBn ? 'নগদ পেমেন্ট নিশ্চিতকরণের অপেক্ষায়:' : 'Pending Cash Payment:'} ৳{Math.round(pendingCashPayment.amount).toLocaleString('en-US')}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {isBn
                              ? 'গ্রাহক নগদ পেমেন্ট জমা দিয়েছেন। নগদ অর্থ গ্রহণ করে নিশ্চিত করলে ইনভয়েস পরিশোধিত হিসেবে গণ্য হবে।'
                              : 'Customer submitted cash payment. Confirm receipt of cash to complete payment and record commission.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={acknowledgingPayment}
                        onClick={() => handleAcknowledgePayment(pendingCashPayment.id)}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {acknowledgingPayment
                            ? (isBn ? 'নিশ্চিত করা হচ্ছে...' : 'Confirming...')
                            : (isBn ? 'নগদ পেমেন্ট প্রাপ্তি নিশ্চিত করুন' : 'Acknowledge Cash Payment Received')}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {latestCompletedPayment && (() => {
                  const split = computeCommissionBreakdown(
                    latestCompletedPayment.amount,
                    booking.invoice?.commissionRate ?? 0.10,
                    booking.invoice?.partsCost ?? 0
                  );
                  const isLegacy = Boolean(
                    booking.invoice?.isLegacy ||
                    latestCompletedPayment.metadata?.legacyFeeModel ||
                    (booking.invoice && booking.invoice.totalAmount > booking.invoice.laborCost + booking.invoice.partsCost + (booking.invoice.tax || 0) + 0.5)
                  );
                  const commissionAmt = Number(latestCompletedPayment.metadata?.commissionAmount ?? booking.invoice?.platformFee ?? split.commissionAmount);
                  const netAmt = Number(latestCompletedPayment.metadata?.payoutAmount ?? booking.invoice?.netPayout ?? Math.max(0, Math.round(latestCompletedPayment.amount) - Math.round(commissionAmt)));
                  const isCashMethod = ['CASH', 'COD'].includes(latestCompletedPayment.method);
                  return (
                    <div className="pt-3 mt-1 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                      {latestCompletedPayment.acknowledgedAt ? (
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>
                                {(latestCompletedPayment.metadata?.autoPaidToProvider || Boolean(latestCompletedPayment.metadata?.payoutDisbursedAt))
                                  ? isBn
                                    ? 'পেমেন্ট গৃহীত ও কমিশন কর্তন হয়েছে'
                                    : 'Customer Payment & Commission Deducted'
                                  : isBn
                                    ? 'পেমেন্ট গৃহীত হয়েছে'
                                    : 'Payment Acknowledged'}
                              </span>
                            </div>
                            {isLegacy && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                {isBn ? 'পূর্ববর্তী ফি মডেল' : 'Legacy fee model'}
                              </span>
                            )}
                          </div>
                          <div className="space-y-0.5 text-[11px] pt-1 border-t border-emerald-200/70 dark:border-emerald-500/20">
                            <div className="flex justify-between text-slate-700 dark:text-slate-200">
                              <span>{isBn ? 'গ্রাহক পরিশোধ করেছেন:' : 'Customer paid:'}</span>
                              <span className="font-semibold">৳{Math.round(latestCompletedPayment.amount).toLocaleString('en-US')}</span>
                            </div>
                            <div className="flex justify-between text-rose-600 dark:text-rose-400">
                              <span>
                                {isLegacy
                                  ? (isBn ? 'পূর্ববর্তী প্ল্যাটফর্ম ফি:' : 'Legacy platform fee:')
                                  : isCashMethod
                                    ? (isBn ? 'কমিশন বাকি / ডিউ (১০%):' : 'Commission Due (10% cash):')
                                    : (isBn ? 'কমিশন (১০% অনলাইন):' : 'Commission (10% online):')}
                              </span>
                              <span className="font-semibold">
                                −৳{Math.round(commissionAmt).toLocaleString('en-US')}
                              </span>
                            </div>
                            <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-300 pt-0.5">
                              <span>{isBn ? 'আপনার নিট আয়:' : 'Your net earning:'}</span>
                              <span>৳{Math.round(netAmt).toLocaleString('en-US')}</span>
                            </div>
                          </div>
                          <p className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">
                            ({latestCompletedPayment.method}) • {formatBdDateTime(latestCompletedPayment.acknowledgedAt)}
                          </p>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 space-y-2.5">
                          <div className="flex items-start gap-2">
                            <Banknote className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <div className="text-xs flex-1 space-y-1">
                              <p className="font-bold text-slate-900 dark:text-white">
                                {isBn ? 'গ্রাহক পরিশোধ করেছেন:' : 'Customer paid:'} ৳{Math.round(latestCompletedPayment.amount).toLocaleString('en-US')}
                              </p>
                              <div className="text-[11px] space-y-0.5">
                                <p className="text-rose-600 dark:text-rose-400">
                                  {isCashMethod
                                    ? (isBn ? 'কমিশন বাকি / ডিউ (১০%):' : 'Commission Due (10% cash):')
                                    : (isBn ? 'কমিশন (১০% অনলাইন):' : 'Commission (10% online):')} −৳{Math.round(commissionAmt).toLocaleString('en-US')}
                                </p>
                                <p className="font-bold text-emerald-700 dark:text-emerald-400">
                                  {isBn ? 'আপনার নিট আয়:' : 'Your net earning:'} ৳{Math.round(netAmt).toLocaleString('en-US')}
                                </p>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                {latestCompletedPayment.method}
                                {latestCompletedPayment.transactionId ? ` • ${latestCompletedPayment.transactionId}` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={acknowledgingPayment}
                            onClick={() => handleAcknowledgePayment(latestCompletedPayment.id)}
                            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {acknowledgingPayment
                                ? isBn
                                  ? 'নিশ্চিত করা হচ্ছে...'
                                  : 'Acknowledging...'
                                : isBn
                                  ? 'পেমেন্ট প্রাপ্তি নিশ্চিত করুন'
                                  : 'Acknowledge Payment Received'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {canCancel && !isBookingPaid && !booking.review && booking.status !== 'PENDING' && (
                  <button
                    type="button"
                    onClick={handleCancelBooking}
                    className="w-full py-2.5 rounded-xl border border-rose-300 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-bold transition-colors cursor-pointer"
                  >
                    {t('cancelBookingBtn')}
                  </button>
                )}

                {['COMPLETED', 'IN_PROGRESS'].includes(booking.status) && (
                  <button
                    type="button"
                    onClick={() => setDisputeOpen(true)}
                    className="w-full py-2.5 rounded-xl border border-amber-300 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{isBn ? 'অভিযোগ / ডিসপিউট করুন' : 'File a Dispute'}</span>
                  </button>
                )}
              </div>
            )}

            {/* Customer Controls */}
            {isCustomer && !isCancelled && (
              <div className="px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl glass-panel border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-sm">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  {t('customerActions')}
                </h3>

                {isCustomer && booking.startOtp && ['ACCEPTED', 'ON_THE_WAY'].includes(booking.status) && (
                  <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-purple-800 dark:text-purple-200 block">
                        {isBn ? 'কাজ শুরুর OTP কোড' : 'Start Work OTP'}
                      </span>
                      <span className="text-[11px] text-purple-700/80 dark:text-purple-300/80">
                        {isBn ? 'প্রোভাইডার এলে এই কোডটি দিন' : 'Share this 4-digit code when specialist arrives'}
                      </span>
                    </div>
                    <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-purple-500/40 font-mono text-base font-extrabold tracking-widest text-purple-700 dark:text-purple-300 shrink-0">
                      {booking.startOtp}
                    </span>
                  </div>
                )}

                {(() => {
                  const isPaid = booking.invoice?.status === 'PAID';
                  const hasInvoice = Boolean(booking.invoice);
                  const canPay = isPaid || (booking.status === 'COMPLETED' && hasInvoice && !pendingCashPayment);
                  const lockedTooltip = pendingCashPayment
                    ? isBn
                      ? 'স্পেশালিস্ট নগদ অর্থ প্রাপ্তি নিশ্চিত করার অপেক্ষায়'
                      : 'Cash payment submitted — awaiting specialist acknowledgement'
                    : booking.status !== 'COMPLETED'
                      ? isBn
                        ? 'কাজ সম্পন্ন হলে এবং প্রোভাইডার ইনভয়েস দিলে পেমেন্ট করা যাবে'
                        : 'Payment unlocks after specialist completes the job and issues an invoice'
                      : isBn
                        ? 'প্রোভাইডার ইনভয়েস ইস্যু করলে পেমেন্ট করা যাবে'
                        : 'Payment unlocks after the service provider issues an invoice';
                  return (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        disabled={!canPay}
                        onClick={() => canPay && setInvoiceModalOpen(true)}
                        title={canPay ? undefined : lockedTooltip}
                        className={
                          canPay
                            ? 'btn-primary w-full justify-center !py-2.5 cursor-pointer'
                            : 'w-full py-2.5 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300/70 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-2 opacity-60 cursor-not-allowed'
                        }
                      >
                        <FileText className={`w-4 h-4 ${canPay ? 'text-slate-950' : 'text-slate-400'}`} />
                        <span>
                          {isPaid
                            ? t('viewPaidReceipt')
                            : pendingCashPayment
                              ? (isBn ? 'ক্যাশ নিশ্চিতকরণের অপেক্ষায়' : 'Cash Pending Confirmation')
                              : booking.invoice
                                ? `Pay Invoice (৳${booking.invoice.totalAmount.toFixed(2)})`
                                : isBn
                                  ? 'প্রোভাইডারের ইনভয়েসের অপেক্ষায়'
                                  : 'Waiting for Provider Invoice'}
                        </span>
                      </button>
                      {!canPay && !pendingCashPayment && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                          {booking.status !== 'COMPLETED'
                            ? isBn
                              ? 'কাজ সম্পন্ন ও প্রোভাইডার ইনভয়েস ইস্যু করলে পেমেন্ট বাটন সক্রিয় হবে।'
                              : 'Payment button unlocks once the job is completed and an invoice is issued.'
                            : isBn
                              ? 'প্রোভাইডার ইনভয়েস ইস্যু করলে পেমেন্ট বাটন সক্রিয় হবে।'
                              : 'Payment button unlocks once the specialist issues an invoice.'}
                        </p>
                      )}
                      {pendingCashPayment && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 text-center font-medium">
                          {isBn
                            ? 'ইলেকট্রিশিয়ানের ক্যাশ নিশ্চিতকরণের অপেক্ষায়।'
                            : 'Waiting for the electrician to confirm cash.'}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {pendingCashPayment && !latestCompletedPayment && (
                  <div className="p-3 rounded-xl border text-xs flex items-start gap-2 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {isBn
                          ? `ক্যাশ পেমেন্ট (৳${Math.round(pendingCashPayment.amount).toLocaleString('en-US')}) জমা হয়েছে — স্পেশালিস্টের নিশ্চিতকরণের অপেক্ষায়`
                          : `Cash payment (৳${Math.round(pendingCashPayment.amount).toLocaleString('en-US')}) submitted — awaiting specialist acknowledgement`}
                      </p>
                    </div>
                  </div>
                )}

                {latestCompletedPayment && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${latestCompletedPayment.acknowledgedAt
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300'
                      }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {(latestCompletedPayment.metadata?.autoPaidToProvider || Boolean(latestCompletedPayment.metadata?.payoutDisbursedAt))
                          ? isBn
                            ? 'স্পেশালিস্টকে স্বয়ংক্রিয়ভাবে পেমেন্ট পাঠানো হয়েছে'
                            : `Automatically sent to ${latestCompletedPayment.metadata?.providerName || counterpartName}`
                          : latestCompletedPayment.acknowledgedAt
                            ? isBn
                              ? 'স্পেশালিস্ট পেমেন্ট প্রাপ্তি নিশ্চিত করেছেন'
                              : 'Payment acknowledged by specialist'
                            : isBn
                              ? 'স্পেশালিস্টের পেমেন্ট নিশ্চিতকরণের অপেক্ষায়'
                              : 'Awaiting specialist acknowledgement'}
                      </p>
                      {latestCompletedPayment.acknowledgedAt && (
                        <p className="text-[11px] opacity-80 mt-0.5">
                          {formatBdDateTime(latestCompletedPayment.acknowledgedAt)}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {isCompleted && !booking.review && (
                  <button
                    onClick={() => setReviewModalOpen(true)}
                    className="btn-primary w-full justify-center !py-2.5"
                  >
                    <Star className="w-4 h-4 fill-current text-slate-950" />
                    <span>{t('reviewModalTitle')}</span>
                  </button>
                )}

                {canCancel && !isBookingPaid && !booking.review && (
                  <button
                    type="button"
                    onClick={handleCancelBooking}
                    className="w-full py-2.5 rounded-xl border border-rose-300 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-bold transition-colors cursor-pointer"
                  >
                    {t('cancelBookingBtn')}
                  </button>
                )}

                {['COMPLETED', 'IN_PROGRESS'].includes(booking.status) && (
                  <button
                    type="button"
                    onClick={() => setDisputeOpen(true)}
                    className="w-full py-2.5 rounded-xl border border-amber-300 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{isBn ? 'অভিযোগ / ডিসপিউট করুন' : 'File a Dispute'}</span>
                  </button>
                )}

                {disputeNotice && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                    {disputeNotice}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Real-time Chat Drawer (locked before acceptance) */}
      <ChatDrawer
        bookingId={booking.id}
        counterpartName={counterpartName}
        isOpen={canChat && chatOpen}
        onClose={() => setChatOpen(false)}
        readOnly={isCompleted || isCancelled}
      />

      {/* Invoice Modal */}
      <InvoiceModal
        bookingId={booking.id}
        invoice={booking.invoice || null}
        payments={booking.payments || []}
        isElectrician={isElectrician}
        canPay={booking.status === 'COMPLETED' && Boolean(booking.invoice)}
        isDirectBooking={!isBidBooking(booking)}
        hourlyRate={booking.electrician?.hourlyRate}
        isOpen={invoiceModalOpen}
        defaultAmount={getBookingAgreedAmount(booking)}
        electricianName={booking.electrician?.user?.name}
        electricianPhone={booking.electrician?.user?.phone}
        onClose={() => setInvoiceModalOpen(false)}
        onDispute={() => setDisputeOpen(true)}
        onSuccess={() => {
          setInvoiceModalOpen(false);
          fetchBooking();
        }}
      />

      {/* Review Modal */}
      <ReviewModal
        bookingId={booking.id}
        electricianName={counterpartName}
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        onSuccess={() => {
          setReviewModalOpen(false);
          fetchBooking();
        }}
      />

      {/* Dispute Modal */}
      {disputeOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!disputeReason.trim() || !disputeDescription.trim()) return;
              if (disputeFiles.length === 0) {
                setActionError(
                  isBn
                    ? 'অভিযোগের সাথে কমপক্ষে একটি প্রমাণ (ছবি বা ফাইল) সংযুক্ত করুন।'
                    : 'Please attach at least one proof image or file for your dispute.'
                );
                return;
              }
              setSubmittingDispute(true);
              setActionError(null);
              try {
                await bookingService.createDispute(
                  booking.id,
                  disputeReason.trim(),
                  disputeDescription.trim(),
                  disputeFiles
                );
                setDisputeOpen(false);
                setDisputeReason('');
                setDisputeDescription('');
                setDisputeFiles([]);
                setDisputeNotice(
                  isBn
                    ? 'আপনার অভিযোগ অ্যাডমিন ডিসপিউট ডেস্কে পাঠানো হয়েছে।'
                    : 'Your dispute has been submitted to the Admin Dispute Desk.'
                );
              } catch (err: any) {
                setActionError(err.response?.data?.error?.message || 'Failed to submit dispute.');
              } finally {
                setSubmittingDispute(false);
              }
            }}
            className="relative my-auto bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 dark:border-white/10 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>{isBn ? 'অভিযোগ / ডিসপিউট দাখিল করুন' : 'File a Dispute'}</span>
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isBn ? 'অভিযোগের বিষয়' : 'Reason'}
              </label>
              <input
                type="text"
                required
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder={isBn ? 'যেমন: অসম্পূর্ণ কাজ বা অতিরিক্ত চার্জ' : 'e.g. Incomplete work or billing issue'}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isBn ? 'বিস্তারিত বিবরণ' : 'Description'}
              </label>
              <textarea
                rows={3}
                required
                value={disputeDescription}
                onChange={(e) => setDisputeDescription(e.target.value)}
                placeholder={isBn ? 'ঘটনাটি বিস্তারিত লিখুন...' : 'Describe what happened...'}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isBn ? 'প্রমাণ সংযুক্ত করুন (ছবি / ফাইল) *' : 'Attach Proof (Images / Files) *'}
              </label>
              <input
                type="file"
                accept="image/*,.pdf"
                multiple
                onChange={(e) => {
                  const files = Array.from(e.target.files || []).slice(0, 5);
                  setDisputeFiles(files);
                }}
                className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-500/15 file:text-amber-700 dark:file:text-amber-300 hover:file:bg-amber-500/25 cursor-pointer"
              />
              {disputeFiles.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {disputeFiles.map((f, idx) => (
                    <span
                      key={`${f.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      <span className="truncate max-w-[140px]">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => setDisputeFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDisputeOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={submittingDispute} className="btn-primary">
                {submittingDispute ? (isBn ? 'পাঠানো হচ্ছে...' : 'Submitting...') : (isBn ? 'দাখিল করুন' : 'Submit Dispute')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile-Friendly Cancel / Reject Reason Modal */}
      {reasonModalMode && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleConfirmCancelOrReject}
            className="relative my-auto bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 dark:border-white/10 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {reasonModalMode === 'reject'
                    ? isBn
                      ? 'বুকিং প্রত্যাখ্যান করুন'
                      : 'Reject Booking'
                    : isBn
                      ? 'বুকিং বাতিল করুন'
                      : 'Cancel Booking'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {reasonModalMode === 'reject'
                    ? isBn
                      ? 'গ্রাহক আপনার কারণটি দেখতে পাবেন'
                      : 'Visible to the customer'
                    : isBn
                      ? 'বাতিল করার কারণ লিখুন'
                      : 'Please provide a brief reason'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(reasonModalMode === 'reject'
                ? isBn
                  ? ['সময়সূচী মিলছে না', 'এলাকা অনেক দূরে', 'অন্য কাজে ব্যস্ত']
                  : ['Unavailable at requested time', 'Location too far', 'On another job']
                : isBn
                  ? ['সময়সূচী পরিবর্তন করতে চাই', 'সমস্যা সমাধান হয়ে গেছে', 'অন্য সময় বুক করবো']
                  : ['Need to reschedule', 'Issue already resolved', 'Booked by mistake']
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReasonInput(preset)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${reasonInput === preset
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div>
              <textarea
                rows={3}
                required
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder={isBn ? 'কারণ লিখুন...' : 'Enter reason...'}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReasonModalMode(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {isBn ? 'ফিরে যান' : 'Back'}
              </button>
              <button
                type="submit"
                disabled={submittingCancelOrReject}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-60"
              >
                {submittingCancelOrReject
                  ? isBn
                    ? 'প্রক্রিয়াধীন...'
                    : 'Submitting...'
                  : reasonModalMode === 'reject'
                    ? isBn
                      ? 'প্রত্যাখ্যান নিশ্চিত করুন'
                      : 'Confirm Reject'
                    : isBn
                      ? 'বাতিল নিশ্চিত করুন'
                      : 'Confirm Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
