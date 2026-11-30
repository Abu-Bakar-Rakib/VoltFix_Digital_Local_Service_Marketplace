import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { bookingService } from '../services/booking.service';
import { invoiceService } from '../services/invoice.service';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Booking, BookingStatus } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useChat } from '../contexts/ChatContext';
import { ChatDrawer } from '../components/chat/ChatDrawer';
import { InvoiceModal } from '../components/invoice/InvoiceModal';
import { ReviewModal } from '../components/review/ReviewModal';
import { LiveTrackingMap } from '../components/maps/LiveTrackingMap';
import { DispatchNotificationModal } from '../components/notifications/DispatchNotificationModal';
import {
  formatBdDate,
  formatBdDateTime,
  toBdDateTimeLocalInput,
  fromBdDateTimeLocalInput,
} from '../utils/dateTime';
import {
  Calendar,
  Clock,
  MapPin,
  Phone,
  MessageSquare,
  FileText,
  Star,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  XCircle,
  Truck,
  Wrench,
  Check,
  Smartphone,
  Navigation,
  Home,
  ArrowLeft,
  ChevronRight,
  Banknote,
} from 'lucide-react';

const STATUS_STEPS: BookingStatus[] = ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS', 'COMPLETED'];

export const BookingDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { user, isCustomer, isElectrician } = useAuth();
  const { unreadByBooking } = useChat();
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
  const [dispatchModalOpen, setDispatchModalOpen] = useState<boolean>(
    searchParams.get('showDispatch') === 'true'
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [acknowledgingPayment, setAcknowledgingPayment] = useState<boolean>(false);
  const [rescheduleOpen, setRescheduleOpen] = useState<boolean>(false);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleReason, setRescheduleReason] = useState<string>('');
  const [rescheduling, setRescheduling] = useState<boolean>(false);
  const [disputeOpen, setDisputeOpen] = useState<boolean>(false);
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [disputeDescription, setDisputeDescription] = useState<string>('');
  const [submittingDispute, setSubmittingDispute] = useState<boolean>(false);
  const [disputeNotice, setDisputeNotice] = useState<string | null>(null);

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
    }, 10000);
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

  const currentStepIdx = STATUS_STEPS.indexOf(booking.status);
  const isCompleted = booking.status === 'COMPLETED';
  const isCancelled = booking.status === 'CANCELLED';
  const latestCompletedPayment = booking.payments?.find((p) => p.status === 'COMPLETED');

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
  const handleUpdateStatus = async (toStatus: string, reason?: string) => {
    setActionError(null);
    try {
      await bookingService.updateStatus(booking.id, toStatus, reason);
      fetchBooking();
    } catch (err: any) {
      setActionError(err.response?.data?.error?.message || 'Failed to update status.');
    }
  };

  const handleCancelBooking = async () => {
    const reason = window.prompt('Please provide a reason for cancelling this booking:');
    if (!reason) return;
    try {
      await bookingService.cancelBooking(booking.id, reason);
      fetchBooking();
    } catch (err: any) {
      setActionError(err.response?.data?.error?.message || 'Failed to cancel booking.');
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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 lg:px-10 transition-colors">
      <div className="w-full space-y-6">
        {/* Navigation Breadcrumb & Back Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Link
              to="/"
              className="flex items-center gap-1 hover:text-volt-600 dark:hover:text-volt-400 transition-colors font-semibold"
            >
              <Home className="w-3.5 h-3.5" />
              <span>{t('navHome')}</span>
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <Link
              to={isElectrician ? '/electrician/dashboard' : '/dashboard'}
              className="hover:text-volt-600 dark:hover:text-volt-400 transition-colors font-medium"
            >
              {t('navDashboard')}
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="text-slate-900 dark:text-white font-semibold">
              #{booking.bookingNumber}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold flex items-center gap-1.5 shadow-sm transition-all"
            >
              <Home className="w-3.5 h-3.5 text-volt-500" />
              <span>{t('backToHome')}</span>
            </Link>
            <Link
              to={isElectrician ? '/electrician/dashboard' : '/dashboard'}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold flex items-center gap-1.5 shadow-sm transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
              <span>{t('backToDashboard')}</span>
            </Link>
          </div>
        </div>

        {/* Top Header Card */}
        <div className="p-6 rounded-3xl glass-panel border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm dark:shadow-none">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                Booking #{booking.bookingNumber}
              </h1>
              <StatusBadge status={booking.status} />
              {booking.isEmergency && (
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
                  EMERGENCY
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Created on {formatBdDate(booking.createdAt)} • {booking.type}
            </p>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2">
            {!isCompleted && !isCancelled && (
              <button
                onClick={() => setDispatchModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-2 transition-all shadow-sm"
              >
                <Smartphone className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                <span>{t('viewAlertsBtn')}</span>
              </button>
            )}

            <button
              onClick={() => setChatOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-volt-500 text-slate-900 dark:text-white font-bold text-xs flex items-center gap-2 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all shadow-sm relative cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-blue-500" />
              <span>Chat</span>
              {(booking && unreadByBooking[booking.id] || 0) > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-extrabold animate-pulse">
                  {unreadByBooking[booking.id]}
                </span>
              )}
            </button>
          </div>
        </div>

        {actionError && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Status Stepper Timeline */}
        {!isCancelled ? (
          <div className="p-6 rounded-3xl glass-panel border border-slate-200 dark:border-slate-800 overflow-x-auto shadow-sm dark:shadow-none">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-6">
              {t('jobTrackerTitle')}
            </h3>
            <div className="flex items-center justify-between min-w-[500px]">
              {STATUS_STEPS.map((stepName, idx) => {
                const isPassed = currentStepIdx >= idx;
                const isCurrent = currentStepIdx === idx;

                return (
                  <React.Fragment key={stepName}>
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all ${isCurrent
                          ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-500/30 font-bold'
                          : isPassed
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700'
                          }`}
                      >
                        {isPassed ? <Check className="w-4 h-4 stroke-[2.5]" /> : idx + 1}
                      </div>
                      <span
                        className={`text-[11px] mt-2 whitespace-nowrap ${isCurrent
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : isPassed
                            ? 'text-slate-800 dark:text-slate-200 font-medium'
                            : 'text-slate-400 dark:text-slate-500'
                          }`}
                      >
                        {getStatusLabel(stepName)}
                      </span>
                    </div>

                    {idx < STATUS_STEPS.length - 1 && (
                      <div
                        className={`flex-1 h-0.5 mx-2 rounded-full transition-colors ${currentStepIdx > idx ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-6 rounded-3xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-sm">
            <strong>Booking Cancelled:</strong> {booking.cancellationReason || 'No reason provided.'}
          </div>
        )}

        {/* Live Technician Arrival GPS Tracking Map */}
        {!isCancelled && booking.electrician && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-amber-500" />
                <span>{t('liveTrackingTitle')}</span>
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                {t('liveTrackingSub')}
              </span>
            </div>

            <LiveTrackingMap
              customerLocation={[booking.addressLat || 23.8103, booking.addressLng || 90.4125]}
              electricianLocation={[
                booking.electrician?.latitude || (booking.addressLat ? booking.addressLat + 0.018 : 23.7925),
                booking.electrician?.longitude || (booking.addressLng ? booking.addressLng - 0.015 : 90.4078),
              ]}
              electricianName={booking.electrician?.user?.name || counterpartName}
              electricianPhone={isElectrician ? undefined : (booking.electrician?.user?.phone || '+8801700112233')}
              electricianAvatar={booking.electrician?.user?.avatarUrl}
              customerName={booking.customer?.name}
              customerPhone={booking.customerPhone || booking.customer?.phone}
              customerAvatar={booking.customer?.avatarUrl}
              customerAddress={`${booking.addressStreet}, ${booking.addressCity}`}
              bookingStatus={booking.status}
              isEmergency={booking.isEmergency}
              onOpenChat={() => setChatOpen(true)}
            />
          </div>
        )}

        {/* Details Grid: Left Information & Right Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Service & Location Information */}
          <div className="lg:col-span-2 space-y-6">
            {/* Problem Details */}
            <div className="p-6 rounded-3xl glass-panel border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm dark:shadow-none">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                {t('jobRequestDetails')}
              </h3>
              <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed bg-slate-100/90 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 font-medium">
                {booking.problemDescription}
              </p>

              <div className="grid grid-cols-2 gap-4 text-xs pt-2">
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block mb-1 font-medium">{t('scheduledAtLabel')}</span>
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-volt-600 dark:text-volt-400" />
                    {formatBdDateTime(booking.scheduledAt)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block mb-1 font-medium">{t('estimatedDurationLabel')}</span>
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-volt-600 dark:text-volt-400" />
                    ~{booking.estimatedDurationMin} minutes
                  </p>
                </div>
              </div>
            </div>

            {/* Address & Privacy Contact Card */}
            <div className="p-6 rounded-3xl glass-panel border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm dark:shadow-none">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                {t('serviceLocationAndContact')}
              </h3>

              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs">
                <MapPin className="w-4 h-4 text-volt-600 dark:text-volt-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{booking.addressStreet}</p>
                  <p className="text-slate-600 dark:text-slate-400 font-medium">{booking.addressCity}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs">
                <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block text-[10px] font-medium">{t('customerPhoneLabel')}</span>
                  <span className="font-bold text-slate-900 dark:text-white">{booking.customerPhone || 'Not provided'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Actions & Billing */}
          <div className="space-y-6">
            {/* Electrician Controls */}
            {isElectrician && !isCancelled && (
              <div className="p-6 rounded-3xl glass-panel border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm dark:shadow-none">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                  {t('jobManagement')}
                </h3>

                {booking.status === 'PENDING' && (
                  <button
                    onClick={() => handleUpdateStatus('ACCEPTED', 'Accepted by pro')}
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {t('acceptBooking')}
                  </button>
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
                  <button
                    onClick={() => handleUpdateStatus('IN_PROGRESS', 'Arrived and started diagnostic')}
                    className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <Wrench className="w-4 h-4" />
                    {t('startWork')}
                  </button>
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

                <button
                  onClick={() => setInvoiceModalOpen(true)}
                  className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-volt-600 dark:text-volt-400 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  {booking.invoice ? t('viewManageInvoice') : t('createInvoice')}
                </button>

                {latestCompletedPayment && (
                  <div className="pt-3 mt-1 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    {latestCompletedPayment.acknowledgedAt ? (
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{isBn ? 'পেমেন্ট গৃহীত হয়েছে' : 'Payment Acknowledged'}</span>
                        </div>
                        <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-1">
                          ৳{latestCompletedPayment.amount.toFixed(2)} ({latestCompletedPayment.method}) •{' '}
                          {formatBdDateTime(latestCompletedPayment.acknowledgedAt)}
                        </p>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 space-y-2.5">
                        <div className="flex items-start gap-2">
                          <Banknote className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <p className="font-bold text-slate-900 dark:text-white">
                              {isBn ? 'পেমেন্ট প্রাপ্ত হয়েছে:' : 'Payment Received:'} ৳{latestCompletedPayment.amount.toFixed(2)}
                            </p>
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
                )}

                {!['COMPLETED', 'IN_PROGRESS', 'CANCELLED'].includes(booking.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRescheduleDate(toBdDateTimeLocalInput(booking.scheduledAt));
                      setRescheduleOpen(true);
                    }}
                    className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{isBn ? 'সময় পরিবর্তন করুন' : 'Reschedule Booking'}</span>
                  </button>
                )}

                {!['COMPLETED', 'IN_PROGRESS', 'CANCELLED'].includes(booking.status) && (
                  <button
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
              <div className="p-6 rounded-3xl glass-panel border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-2">
                  {t('customerActions')}
                </h3>

                {isCustomer && !isCancelled && (() => {
                  const isPaid = booking.invoice?.status === 'PAID';
                  const canPay = isPaid || booking.status === 'COMPLETED';
                  return (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        disabled={!canPay}
                        onClick={() => canPay && setInvoiceModalOpen(true)}
                        title={
                          canPay
                            ? undefined
                            : isBn
                              ? 'কাজ সম্পন্ন হলে পেমেন্ট করা যাবে'
                              : 'Payment unlocks after specialist marks the job Completed'
                        }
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
                            : booking.invoice
                              ? `Pay Invoice (৳${booking.invoice.totalAmount.toFixed(2)})`
                              : `Pay / Settle Service Fee (৳${(booking.electrician?.hourlyRate || 200).toFixed(2)})`}
                        </span>
                      </button>
                      {!canPay && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                          {isBn
                            ? 'স্পেশালিস্ট কাজ সম্পন্ন করলে পেমেন্ট বাটন সক্রিয় হবে।'
                            : 'Payment button unlocks once the specialist completes the job.'}
                        </p>
                      )}
                    </div>
                  );
                })()}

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
                        {latestCompletedPayment.acknowledgedAt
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

                {!['COMPLETED', 'IN_PROGRESS'].includes(booking.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRescheduleDate(toBdDateTimeLocalInput(booking.scheduledAt));
                      setRescheduleOpen(true);
                    }}
                    className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{isBn ? 'সময় পরিবর্তন করুন' : 'Reschedule Booking'}</span>
                  </button>
                )}

                {!['COMPLETED', 'IN_PROGRESS'].includes(booking.status) && (
                  <button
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

      {/* Real-time Chat Drawer */}
      <ChatDrawer
        bookingId={booking.id}
        counterpartName={counterpartName}
        isOpen={chatOpen}
        onClose={() => setChatOpen(false)}
        readOnly={isCompleted || isCancelled}
      />

      {/* Invoice Modal */}
      <InvoiceModal
        bookingId={booking.id}
        invoice={booking.invoice || null}
        isElectrician={isElectrician}
        canPay={booking.status === 'COMPLETED'}
        isOpen={invoiceModalOpen}
        defaultAmount={booking.electrician?.hourlyRate || 200}
        onClose={() => setInvoiceModalOpen(false)}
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

      {/* Instant Dispatch Notification Modal (SMS & WhatsApp Simulation) */}
      <DispatchNotificationModal
        isOpen={dispatchModalOpen}
        onClose={() => setDispatchModalOpen(false)}
        bookingNumber={booking.bookingNumber}
        isEmergency={booking.isEmergency}
        electricianName={booking.electrician?.user?.name || counterpartName}
        electricianPhone={booking.electrician?.user?.phone || '+8801700112233'}
        customerName={booking.customer?.name || user?.name || 'Customer'}
        customerPhone={booking.customerPhone || user?.phone || '+8801811223344'}
        serviceAddress={`${booking.addressStreet}, ${booking.addressCity}`}
        problemDescription={booking.problemDescription}
        estimatedFee={booking.electrician?.hourlyRate || 450}
      />

      {/* Reschedule Modal */}
      {rescheduleOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rescheduleDate) return;
              setRescheduling(true);
              setActionError(null);
              try {
                await bookingService.rescheduleBooking(
                  booking.id,
                  fromBdDateTimeLocalInput(rescheduleDate),
                  rescheduleReason || undefined
                );
                setRescheduleOpen(false);
                setRescheduleReason('');
                fetchBooking();
              } catch (err: any) {
                setActionError(err.response?.data?.error?.message || 'Failed to reschedule booking.');
              } finally {
                setRescheduling(false);
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-white/10 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isBn ? 'অর্ডারের সময় পরিবর্তন করুন' : 'Reschedule Booking'}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isBn ? 'নতুন তারিখ ও সময়' : 'New Date & Time'}
              </label>
              <input
                type="datetime-local"
                required
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isBn ? 'কারণ (ঐচ্ছিক)' : 'Reason (optional)'}
              </label>
              <input
                type="text"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder={isBn ? 'যেমন: সময়ের পরিবর্তন প্রয়োজন' : 'e.g. Schedule conflict'}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={rescheduling} className="btn-primary">
                {rescheduling ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : (isBn ? 'নিশ্চিত করুন' : 'Confirm')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!disputeReason.trim() || !disputeDescription.trim()) return;
              setSubmittingDispute(true);
              setActionError(null);
              try {
                await bookingService.createDispute(booking.id, disputeReason.trim(), disputeDescription.trim());
                setDisputeOpen(false);
                setDisputeReason('');
                setDisputeDescription('');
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
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-white/10 shadow-2xl space-y-4"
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
    </div>
  );
};
