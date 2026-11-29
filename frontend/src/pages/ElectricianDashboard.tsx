import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { electricianService } from '../services/electrician.service';
import { bookingService } from '../services/booking.service';
import { invoiceService } from '../services/invoice.service';
import { ElectricianProfile, Booking } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { TakaIcon } from '../components/common/TakaIcon';
import {
  Wrench,
  Star,
  CheckCircle2,
  Clock,
  MapPin,
  Calendar,
  AlertTriangle,
  Upload,
  ArrowRight,
  ShieldCheck,
  Send,
  Power,
  Edit3,
  X,
  Compass,
  MessageSquare,
} from 'lucide-react';
import { CustomerWorkMap } from '../components/maps/CustomerWorkMap';
import { useChat } from '../contexts/ChatContext';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { UserAvatar } from '../components/common/UserAvatar';

export const ElectricianDashboard: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const { unreadByBooking, openChat } = useChat();
  const [profile, setProfile] = useState<ElectricianProfile | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [openRequests, setOpenRequests] = useState<Booking[]>([]);
  const [earnings, setEarnings] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [togglingOnline, setTogglingOnline] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'jobs' | 'bids' | 'map'>('jobs');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  // Profile editing state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editHourlyRate, setEditHourlyRate] = useState<number>(35);
  const [editBio, setEditBio] = useState('');
  const [editRadius, setEditRadius] = useState<number>(15);
  const [savingProfile, setSavingProfile] = useState(false);

  // Quote submission state
  const [selectedRequest, setSelectedRequest] = useState<Booking | null>(null);
  const [quotePrice, setQuotePrice] = useState<number>(100);
  const [quoteNote, setQuoteNote] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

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
    const onFocus = () => fetchData(true);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    if (profile) {
      setEditHourlyRate(profile.hourlyRate || 35);
      setEditBio(profile.bio || '');
      setEditRadius(profile.serviceRadiusKm || 15);
    }
  }, [profile]);

  useEffect(() => {
    if (searchParams.get('editRates') === 'true') {
      setEditModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('editRates');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'bids' || tabParam === 'jobs' || tabParam === 'map') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await electricianService.updateProfile({
        hourlyRate: editHourlyRate,
        bio: editBio,
        serviceRadiusKm: editRadius,
      });
      setEditModalOpen(false);
      fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setSavingProfile(false);
    }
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

  const handleAcceptBooking = async (bookingId: string) => {
    try {
      await bookingService.updateStatus(bookingId, 'ACCEPTED', 'Confirmed by pro');
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    setSubmittingQuote(true);
    try {
      await bookingService.submitQuote(selectedRequest.id, {
        estimatedPrice: quotePrice,
        note: quoteNote,
      });
      setSelectedRequest(null);
      setQuoteNote('');
      fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingQuote(false);
    }
  };

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const activeBookings = bookings.filter((b) => {
    if (['COMPLETED', 'CANCELLED'].includes(b.status)) return false;
    if (b.status === 'PENDING' && b.scheduledAt) {
      const scheduled = new Date(b.scheduledAt);
      if (!isNaN(scheduled.getTime()) && scheduled < startOfToday) return false;
    }
    return true;
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <LoadingSpinner label="Loading dashboard & schedule..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080C14] text-slate-900 dark:text-slate-100 py-6 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="w-full space-y-6 max-w-7xl mx-auto">
        {/* Simple & Friendly Header */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <UserAvatar
              name={profile?.user?.name || user?.name || 'Service Provider'}
              avatarUrl={profile?.user?.avatarUrl || user?.avatarUrl}
              className="w-10 h-10 rounded-xl text-xs shadow-xs ring-1 ring-slate-200 dark:ring-white/10"
            />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {profile?.user?.name || user?.name || 'rifat'}
            </h1>
          </div>

          {/* Simple Availability Toggle */}
          <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-900 p-2 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
            <div className="flex items-center gap-2 px-2">
              <span
                className={`w-2.5 h-2.5 rounded-full transition-all ${profile?.isOnline
                    ? 'bg-emerald-500 ring-4 ring-emerald-500/20'
                    : 'bg-slate-400 dark:bg-slate-600'
                  }`}
              />
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {profile?.isOnline ? t('onlineAcceptingJobs') : t('offlineOnBreak')}
              </span>
            </div>

            <button
              onClick={handleToggleOnline}
              disabled={togglingOnline}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${profile?.isOnline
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
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <h4 className="text-xs font-semibold">{t('verificationInProgressTitle')}</h4>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                {t('verificationInProgressDesc')}
              </p>
            </div>
          </div>
        )}

        {/* Simple Metrics Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1">
              {t('totalEarnings')}
            </span>
            <div className="flex items-center justify-between">
              <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                ৳{earnings ? ((earnings.totalNet ?? earnings.availableBalance ?? earnings.totalEarnings ?? 0)).toFixed(2) : '0.00'}
              </span>
              <TakaIcon size="sm" className="text-emerald-500" />
            </div>
            <span className="text-[11px] text-slate-400 mt-1 block">
              {t('completedPayoutsCount', { count: earnings ? (earnings.completedPayouts ?? earnings.completedJobs ?? 0) : 0 })}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1">
              {t('customerRating')}
            </span>
            <div className="flex items-center justify-between">
              <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {profile?.reviewCount && profile.reviewCount > 0
                  ? profile.ratingAverage.toFixed(1)
                  : '5.0'}
              </span>
              <Star className="w-4 h-4 text-amber-500 fill-current" />
            </div>
            <span className="text-[11px] text-slate-400 mt-1 block">
              {profile?.reviewCount && profile.reviewCount > 0
                ? t('customerReviewsCount', { count: profile.reviewCount })
                : t('topRatedProvider')}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1">
              {t('assignedJobs')}
            </span>
            <div className="flex items-center justify-between">
              <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {bookings.length}
              </span>
              <Wrench className="w-4 h-4 text-blue-500" />
            </div>
            <span className="text-[11px] text-slate-400 mt-1 block">
              {t('currentlyActiveCount', { count: activeBookings.length })}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1">
              {t('hourlyRateLabel')}
            </span>
            <div className="flex items-center justify-between">
              <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                ৳{profile?.hourlyRate || 200}/hr
              </span>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>
            <span className="text-[11px] text-slate-400 mt-1 block">
              {t('serviceRadiusNote', { city: profile?.city || 'Dhaka', radius: profile?.serviceRadiusKm || 15 })}
            </span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('jobs')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'jobs'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white border border-slate-200/80 dark:border-white/10'
                }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>{t('tabAssignedJobs', { count: activeBookings.length })}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('bids')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'bids'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white border border-slate-200/80 dark:border-white/10'
                }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t('tabOpenBidsBoard', { count: openRequests.length })}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'map'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white border border-slate-200/80 dark:border-white/10'
                }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{t('tabJobMap')}</span>
            </button>
          </div>
        </div>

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
                {activeBookings.map((b) => (
                  <div
                    key={b.id}
                    className={`p-5 rounded-2xl bg-white dark:bg-[#0D1322] border transition-all flex flex-col justify-between gap-4 ${selectedJobId === b.id
                        ? 'border-amber-500 shadow-md ring-2 ring-amber-500/30'
                        : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">#{b.bookingNumber}</span>
                          <StatusBadge status={b.status} />
                          {b.isEmergency && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                              {t('emergencyTag').toUpperCase()}
                            </span>
                          )}
                          {(b.invoice?.status === 'PAID' || b.status === 'COMPLETED') && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              PAID {b.invoice ? `৳${b.invoice.laborCost || b.invoice.totalAmount}` : ''}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {new Date(b.scheduledAt).toLocaleDateString()}
                        </span>
                      </div>

                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">{b.problemDescription}</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>{b.addressStreet}, {b.addressCity}</span>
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
                      <div>
                        {b.status === 'PENDING' && (
                          <button
                            onClick={() => handleAcceptBooking(b.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-xs"
                          >
                            {t('acceptJob')}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openChat(b.id, b.customer?.name || 'Customer', b.customer?.avatarUrl)}
                          className="btn-secondary !py-1.5 !px-3 text-xs flex items-center gap-1.5 relative cursor-pointer"
                          title="Chat with Customer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-blue-500" />
                          <span>{t('chat')}</span>
                          {(unreadByBooking[b.id] || 0) > 0 && (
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
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: OPEN BIDS BOARD */}
        {activeTab === 'bids' && (
          <div className="space-y-4">
            {openRequests.length === 0 ? (
              <div className="p-12 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-slate-400">
                <Clock className="w-10 h-10 text-slate-400 mx-auto mb-2 opacity-60" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('noOpenRequestsTitle')}</p>
                <p className="mt-1">{t('noOpenRequestsDesc')}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {openRequests.map((req) => (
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
                          Needed: {new Date(req.scheduledAt).toLocaleDateString()}
                        </span>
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
                          {req.quotes?.length || 0} quotes
                        </span>
                      </div>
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
                      <button
                        onClick={() => setSelectedRequest(req)}
                        className="btn-primary flex-1 justify-center !py-1.5 text-xs flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{t('submitQuoteBtn')}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: JOB LOCATIONS MAP */}
        {activeTab === 'map' && (
          <div className="space-y-4">
            <CustomerWorkMap
              providerLocation={[profile?.latitude || 23.8103, profile?.longitude || 90.4125]}
              providerCity={profile?.city || 'Dhaka'}
              providerRadiusKm={profile?.serviceRadiusKm || 15}
              bookings={activeBookings}
              openRequests={openRequests}
              selectedJobId={selectedJobId}
              onSelectJob={(job) => setSelectedJobId(job.id)}
              onSubmitQuote={(job) => setSelectedRequest(job)}
              onAcceptBooking={handleAcceptBooking}
              height="580px"
            />
          </div>
        )}

        {/* Modal for Submitting Quote on Open Request */}
        {selectedRequest && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4">
            <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 space-y-4 animate-in fade-in text-slate-900 dark:text-slate-100">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Submit Quote for #{selectedRequest.bookingNumber}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{selectedRequest.problemDescription}</p>

              <form onSubmit={handleSubmitQuote} className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Your Total Estimated Price (৳)
                  </label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={quotePrice}
                    onChange={(e) => setQuotePrice(parseFloat(e.target.value) || 0)}
                    className="input-base"
                  />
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

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRequest(null)}
                    className="btn-secondary !py-2 !px-4"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingQuote}
                    className="btn-primary !py-2 !px-5"
                  >
                    {submittingQuote ? 'Submitting...' : 'Send Quote'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Edit Profile & Rates Modal */}
        {editModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-white/10 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-amber-500" />
                  Edit Profile & Service Rates
                </h3>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Standard Hourly Rate (৳ / hr)
                  </label>
                  <input
                    type="number"
                    min={10}
                    step={5}
                    required
                    value={editHourlyRate}
                    onChange={(e) => setEditHourlyRate(Number(e.target.value))}
                    className="input-base"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Active Service Radius (km)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={editRadius}
                    onChange={(e) => setEditRadius(Number(e.target.value))}
                    className="input-base"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Bio & Trade Expertise
                  </label>
                  <textarea
                    rows={3}
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    placeholder="Describe your trade experience, certifications, and specialties..."
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/[0.08] px-3.5 py-2 text-xs text-slate-900 dark:text-white resize-none focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(false)}
                    className="btn-secondary !text-xs !py-2 !px-4"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="btn-primary !text-xs !py-2 !px-4"
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
