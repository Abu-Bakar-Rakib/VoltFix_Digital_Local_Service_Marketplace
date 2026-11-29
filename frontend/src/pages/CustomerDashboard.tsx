import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { bookingService } from '../services/booking.service';
import { electricianService } from '../services/electrician.service';
import { Booking, ElectricianProfile } from '../types';
import { UserAvatar } from '../components/common/UserAvatar';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { InvoiceModal } from '../components/invoice/InvoiceModal';
import { useChat } from '../contexts/ChatContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  Calendar,
  Clock,
  MapPin,
  Plus,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  Search,
  Loader2,
  MessageSquare,
  History,
  CreditCard,
  Heart,
} from 'lucide-react';

export const CustomerDashboard: React.FC = () => {
  const { unreadByBooking, openChat } = useChat();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'bookings' | 'open-requests' | 'new-request'>('bookings');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [favorites, setFavorites] = useState<ElectricianProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [payModalBooking, setPayModalBooking] = useState<Booking | null>(null);

  // Open request form state
  const [openProblem, setOpenProblem] = useState('');
  const [openStreet, setOpenStreet] = useState('House 10, Road 4, Banani');
  const [openCity, setOpenCity] = useState('Dhaka');
  const [openPhone, setOpenPhone] = useState('+8801711223344');
  const [openDate, setOpenDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [isEmergency, setIsEmergency] = useState(false);
  const [submittingOpen, setSubmittingOpen] = useState(false);
  const [openSuccess, setOpenSuccess] = useState(false);
  const [acceptingQuoteId, setAcceptingQuoteId] = useState<string | null>(null);
  const [acceptNotice, setAcceptNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchBookings = () => {
    setLoading(true);
    bookingService
      .getMyBookings()
      .then(setBookings)
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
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
  }, []);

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
    if (!openProblem || openProblem.length < 10) return;

    setSubmittingOpen(true);
    try {
      const scheduledAt = new Date(`${openDate}T10:00:00`).toISOString();
      await bookingService.createOpenRequest({
        problemDescription: openProblem,
        scheduledAt,
        isEmergency,
        addressStreet: openStreet,
        addressCity: openCity,
        addressLat: 23.7925,
        addressLng: 90.4078,
        customerPhone: openPhone,
      });

      setOpenSuccess(true);
      setOpenProblem('');
      fetchBookings();
      setTimeout(() => {
        setOpenSuccess(false);
        setActiveTab('open-requests');
      }, 1500);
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
        message: 'Quote accepted successfully! Specialist has been assigned to your service.',
      });
      await fetchBookings();
      setTimeout(() => setAcceptNotice(null), 5000);
    } catch (err: any) {
      console.error(err);
      const errMsg =
        err.response?.data?.message || err.message || 'Failed to accept quote. Please try again.';
      setAcceptNotice({ type: 'error', message: errMsg });
    } finally {
      setAcceptingQuoteId(null);
    }
  };

  // Find active on-site technician job
  const activeJob = bookings.find((b) =>
    ['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(b.status)
  );

  // Filter present active tasks vs past completed/cancelled work
  const activeBookings = bookings.filter(
    (b) => !['COMPLETED', 'CANCELLED'].includes(b.status)
  );
  const previousBookings = bookings.filter(
    (b) => ['COMPLETED', 'CANCELLED'].includes(b.status)
  );

  const openRequestsList = bookings.filter(
    (b) => b.type === 'OPEN_REQUEST' && !['COMPLETED', 'CANCELLED'].includes(b.status)
  );
  const totalReceivedQuotes = openRequestsList.reduce(
    (acc, b) => acc + (b.quotes?.length || 0),
    0
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 lg:px-10 transition-colors">
      <div className="w-full space-y-6 max-w-5xl mx-auto">
        {/* Quiet, Purposeful Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t('customerDashboardTitle')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('customerDashboardSubtitle')}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'new-request' ? (
              <button
                onClick={() => setActiveTab('bookings')}
                className="btn-secondary !text-xs !py-2 !px-3.5 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t('backToBookings')}</span>
              </button>
            ) : (
              <>
                <Link
                  to="/search"
                  className="btn-secondary !text-xs !py-2 !px-3.5 flex items-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t('findSpecialists')}</span>
                </Link>
                <button
                  onClick={() => setActiveTab('new-request')}
                  className="btn-primary !text-xs !py-2 !px-3.5 flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('requestService')}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live Service Spotlight Card (rendered ONLY when there is an active job) */}
        {activeJob && (
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0D1322] border border-amber-500/30 shadow-xs relative overflow-hidden">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-white/[0.08]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {t('activeJobNumber', { number: activeJob.bookingNumber })}
                    </span>
                    <StatusBadge status={activeJob.status} />
                    {activeJob.isEmergency && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                        {t('emergencyTag').toUpperCase()}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {activeJob.problemDescription}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                {activeJob.electricianPhone && (
                  <a
                    href={`tel:${activeJob.electricianPhone}`}
                    className="btn-secondary !py-1.5 !px-3 text-xs"
                  >
                    {t('callPro')}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => openChat(activeJob.id, activeJob.electrician?.user?.name || 'Specialist', activeJob.electrician?.user?.avatarUrl)}
                  className="btn-secondary !py-1.5 !px-3 text-xs flex items-center gap-1.5 relative cursor-pointer"
                  title="Message assigned specialist"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-blue-500" />
                  <span>{t('messagePro')}</span>
                  {(unreadByBooking[activeJob.id] || 0) > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-extrabold animate-pulse">
                      {unreadByBooking[activeJob.id]}
                    </span>
                  )}
                </button>
                {activeJob.invoice?.status !== 'PAID' && (
                  <button
                    type="button"
                    onClick={() => setPayModalBooking(activeJob)}
                    className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                    title="Pay via bKash, Card, or COD"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-slate-950" />
                    <span>
                      {t('payAmount', { amount: activeJob.invoice ? activeJob.invoice.totalAmount : (activeJob.electrician?.hourlyRate || 200) })}
                    </span>
                  </button>
                )}
                <Link
                  to={`/bookings/${activeJob.id}`}
                  className="btn-primary !py-1.5 !px-3.5 text-xs flex items-center gap-1"
                >
                  <span>{t('trackLive')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Stepper Progress bar */}
            <div className="pt-3.5 grid grid-cols-4 gap-2 text-center">
              {[
                { label: t('stepConfirmed'), done: true },
                { label: t('stepDispatched'), done: ['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(activeJob.status) },
                { label: t('stepOnRoute'), done: ['ON_THE_WAY', 'IN_PROGRESS'].includes(activeJob.status) },
                { label: t('stepOnSite'), done: activeJob.status === 'IN_PROGRESS' },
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
                      to={`/electricians/${fav.id}`}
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

        {/* Tab Navigation (Only shown when not composing a new request) */}
        {activeTab !== 'new-request' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('bookings')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${activeTab === 'bookings'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
              >
                {t('tabPresentTasks')} {activeBookings.length > 0 && `(${activeBookings.length})`}
              </button>
              <button
                onClick={() => setActiveTab('open-requests')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${activeTab === 'open-requests'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
              >
                <span>{t('tabQuotesAndBids')}</span>
                {totalReceivedQuotes > 0 && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 font-bold">
                    {totalReceivedQuotes}
                  </span>
                )}
              </button>
            </div>

            {previousBookings.length > 0 && (
              <Link
                to="/previous-activity"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 bg-slate-100/80 dark:bg-slate-800/60 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-all flex items-center gap-1.5"
                title="View completed and cancelled orders"
              >
                <History className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('tabPreviousActivity')} ({previousBookings.length})</span>
                <ArrowRight className="w-3 h-3 text-slate-400" />
              </Link>
            )}
          </div>
        )}

        {/* TAB 1: PRESENT APPOINTMENTS & BOOKINGS */}
        {activeTab === 'bookings' && (
          <div>
            {loading ? (
              <LoadingSpinner label="Loading your appointments..." />
            ) : activeBookings.length === 0 ? (
              <EmptyState
                title={t('noPresentTasksTitle')}
                description={t('noPresentTasksDesc')}
                action={
                  <div className="flex flex-wrap items-center gap-2 justify-center">
                    <Link
                      to="/search"
                      className="btn-primary !text-xs !py-2 !px-4"
                    >
                      {t('findSpecialists')}
                    </Link>
                    <button
                      onClick={() => setActiveTab('new-request')}
                      className="btn-secondary !text-xs !py-2 !px-4"
                    >
                      {t('postOpenRequest')}
                    </button>
                    {previousBookings.length > 0 && (
                      <Link
                        to="/previous-activity"
                        className="btn-secondary !text-xs !py-2 !px-4 flex items-center gap-1.5"
                      >
                        <History className="w-3.5 h-3.5 text-amber-500" />
                        <span>{t('tabPreviousActivity')} ({previousBookings.length})</span>
                      </Link>
                    )}
                  </div>
                }
              />
            ) : (
              <div className="space-y-3">
                {activeBookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">#{b.bookingNumber}</span>
                        <StatusBadge status={b.status} />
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
                        {b.problemDescription}
                      </h3>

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
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {new Date(b.scheduledAt).toLocaleDateString()}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {b.addressCity}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2.5 w-full md:w-auto justify-end">
                      {b.electrician && (
                        <button
                          type="button"
                          onClick={() => openChat(b.id, b.electrician?.user?.name || 'Specialist', b.electrician?.user?.avatarUrl)}
                          className="btn-secondary !py-2 !px-3 text-xs flex items-center gap-1.5 relative cursor-pointer"
                          title="Chat with assigned specialist"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-blue-500" />
                          <span>{t('chat')}</span>
                          {(unreadByBooking[b.id] || 0) > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-extrabold animate-pulse">
                              {unreadByBooking[b.id]}
                            </span>
                          )}
                        </button>
                      )}
                      {b.invoice?.status !== 'PAID' && (
                        <button
                          type="button"
                          onClick={() => setPayModalBooking(b)}
                          className="btn-primary !py-2 !px-3 text-xs flex items-center gap-1.5 cursor-pointer"
                          title="Pay via bKash, Card, or COD"
                        >
                          <CreditCard className="w-3.5 h-3.5 text-slate-950" />
                          <span>{t('payAmount', { amount: b.invoice ? b.invoice.totalAmount : (b.electrician?.hourlyRate || 200) })}</span>
                        </button>
                      )}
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

                {previousBookings.length > 0 && (
                  <div className="pt-2 text-center">
                    <Link
                      to="/previous-activity"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 py-2 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <History className="w-3.5 h-3.5 text-amber-500" />
                      <span>
                        {t('lookingForPastOrders', { count: previousBookings.length })}
                      </span>
                    </Link>
                  </div>
                )}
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
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          #{req.bookingNumber}
                        </span>
                        <StatusBadge status={req.status} />
                        <span className="text-xs text-slate-500">
                          Scheduled: {new Date(req.scheduledAt).toLocaleDateString()}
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
                    <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
                      {t('receivedQuotes')}
                    </h4>
                    {!req.quotes || req.quotes.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-3">
                        {t('waitingQuotesDesc')}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {req.quotes.map((q) => {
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
                                <span className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                  ৳{q.estimatedPrice}
                                </span>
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
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                Describe your repair or maintenance needs. Local specialists will review details and send quotes.
              </p>
            </div>

            {openSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Request submitted! Local specialists will review your requirements.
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
                    className="input-base"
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
                    className="input-base"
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
                    className="input-base"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Preferred Service Date
                  </label>
                  <input
                    type="date"
                    required
                    value={openDate}
                    onChange={(e) => setOpenDate(e.target.value)}
                    className="input-base"
                  />
                </div>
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
      </div>

      {payModalBooking && (
        <InvoiceModal
          bookingId={payModalBooking.id}
          invoice={payModalBooking.invoice || null}
          isElectrician={false}
          isOpen={true}
          defaultAmount={payModalBooking.electrician?.hourlyRate || 200}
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
