import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { electricianService } from '../services/electrician.service';
import { api } from '../services/api';
import { ElectricianProfile, Service, Review } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { StarRating } from '../components/common/StarRating';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { UserAvatar } from '../components/common/UserAvatar';
import { BookingWizardModal } from '../components/booking/BookingWizardModal';
import { AuthRequiredModal } from '../components/booking/AuthRequiredModal';
import { formatTime24To12h, getBdDayOfWeek, formatBdDate } from '../utils/dateTime';
import {
  ShieldCheck,
  MapPin,
  Calendar,
  Zap,
  Heart,
  ArrowLeft,
  MessageSquare,
} from 'lucide-react';

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const ElectricianDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const [electrician, setElectrician] = useState<ElectricianProfile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [bookingModalOpen, setBookingModalOpen] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalAction, setAuthModalAction] = useState<'book' | 'save'>('book');
  const [selectedService, setSelectedService] = useState<Service | undefined>(undefined);
  const [isFavorite, setIsFavorite] = useState<boolean>(false);
  const [togglingFav, setTogglingFav] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  useEffect(() => {
    if (id) {
      electricianService
        .getProfile(id)
        .then((data) => setElectrician(data))
        .catch((err) => console.error(err))
        .finally(() => setLoading(false));

      api
        .get(`/reviews/electrician/${id}/`)
        .then((res: any) => {
          const list = Array.isArray(res.data?.data) ? res.data.data : [];
          setReviews(list);
        })
        .catch(() => setReviews([]));
    }
  }, [id]);

  useEffect(() => {
    if (user?.role === 'CUSTOMER' && id) {
      electricianService
        .getFavorites()
        .then((favs) => setIsFavorite(favs.some((f) => f.id === id)))
        .catch(() => { });
    }
  }, [user, id]);

  const handleToggleFavorite = async () => {
    if (!user) {
      setAuthModalAction('save');
      setAuthModalOpen(true);
      return;
    }
    if (!id || togglingFav) return;
    setTogglingFav(true);
    try {
      if (isFavorite) {
        await electricianService.removeFavorite(id);
        setIsFavorite(false);
        setSaveToast('Removed from Saved Specialists');
      } else {
        await electricianService.addFavorite(id);
        setIsFavorite(true);
        setSaveToast('Saved to Saved Specialists ✓');
      }
      setTimeout(() => setSaveToast(null), 2500);
    } catch (err) {
      console.error(err);
    } finally {
      setTogglingFav(false);
    }
  };

  // If user was redirected back after logging in to book, auto-open the booking wizard
  useEffect(() => {
    if (electrician && user && searchParams.get('openBooking') === 'true') {
      const srvId = searchParams.get('serviceId');
      const srv = electrician.services?.find((s) => s.id === srvId);
      setSelectedService(srv);
      setBookingModalOpen(true);
      // Clean up search params so page refresh doesn't reopen modal
      setSearchParams({}, { replace: true });
    }
  }, [electrician, user, searchParams]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 transition-colors">
        <LoadingSpinner label="Loading specialist profile & credentials..." />
      </div>
    );
  }

  if (!electrician) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white p-4">
        <h2 className="text-xl font-bold mb-2">Specialist Profile Not Found</h2>
        <button
          onClick={() => navigate('/search')}
          className="btn-primary !py-2 !px-4"
        >
          Return to Search
        </button>
      </div>
    );
  }

  const handleBookService = (service?: Service) => {
    setSelectedService(service);
    // If user is already logged in, they don't need to do it again!
    if (!user) {
      setAuthModalAction('book');
      setAuthModalOpen(true);
      return;
    }
    setBookingModalOpen(true);
  };

  const handleBookingSuccess = (bookingId: string) => {
    setBookingModalOpen(false);
    navigate(`/bookings/${bookingId}?showDispatch=true`);
  };

  const todayIndex = getBdDayOfWeek();
  const weeklySchedule = SHORT_DAYS.map((dayLabel, dayIndex) => {
    const slot = electrician.availabilitySlots?.find((s) => s.dayOfWeek === dayIndex);
    if (electrician.availabilitySlots && electrician.availabilitySlots.length > 0) {
      const active = Boolean(slot && slot.isActive);
      return {
        dayLabel,
        dayIndex,
        active,
        hours: active && slot ? `${formatTime24To12h(slot.startTime)} – ${formatTime24To12h(slot.endTime)}` : 'Off',
      };
    }
    const active = dayIndex !== 0;
    return {
      dayLabel,
      dayIndex,
      active,
      hours: active ? '8:00 AM – 8:00 PM' : 'Off',
    };
  });
  const todaySchedule = weeklySchedule[todayIndex];

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 py-5 pb-14 px-4 sm:px-6 transition-colors">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Compact Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/search'))}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Specialists</span>
          </button>

          <div className="flex items-center gap-2">
            {electrician.isSuspended ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                {isBn ? 'সাময়িকভাবে স্থগিত' : 'Temporarily Unavailable'}
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${electrician.isOnline
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${electrician.isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                {electrician.isOnline ? 'Online • Available Now' : 'Currently Offline'}
              </span>
            )}
            {electrician.emergencyAvailable && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-[11px] font-semibold">
                <Zap className="w-3 h-3" />
                24/7 Emergency
              </span>
            )}
          </div>
        </div>

        {/* Compact Unified Profile Header Card */}
        <section className="rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs p-4 sm:p-5 transition-colors">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <UserAvatar
                  name={electrician.user?.name}
                  avatarUrl={electrician.user?.avatarUrl}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl text-xl shadow-sm"
                />
                {electrician.isOnline && (
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white dark:border-[#0D1322]"
                    title="Available for immediate dispatch"
                  />
                )}
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                    {electrician.user?.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-700 dark:text-cyan-400 text-[11px] font-semibold">
                    <ShieldCheck className="w-3 h-3" />
                    Verified
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                  <StarRating rating={electrician.ratingAverage} showText reviewCount={electrician.reviewCount} />
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {electrician.experienceYears} yrs exp
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                    <MapPin className="w-3.5 h-3.5 text-amber-500" />
                    {electrician.addressText || electrician.city}
                    {electrician.serviceRadiusKm ? ` (±${electrician.serviceRadiusKm} km)` : ''}
                  </span>
                </div>

                {electrician.skills && electrician.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {electrician.skills.map((sk, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 font-medium border border-slate-200/80 dark:border-slate-700/70"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Integrated Rate & Quick Actions */}
            <div className="flex items-center justify-between md:justify-end gap-4 pt-3 md:pt-0 border-t md:border-t-0 md:border-l border-slate-100 dark:border-white/[0.06] md:pl-5 shrink-0">
              <div className="text-left md:text-right">
                <div className="flex items-baseline gap-1">
                  <span className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                    ৳{electrician.hourlyRate}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">/hr</span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Standard Rate</span>
              </div>

              <div className="flex items-center gap-2">
                {(!user || user.role === 'CUSTOMER') && (
                  <button
                    type="button"
                    onClick={handleToggleFavorite}
                    disabled={togglingFav}
                    title={isFavorite ? 'Remove from saved' : 'Save specialist'}
                    className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${isFavorite
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-rose-400'
                      }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current text-rose-500' : ''}`} />
                    <span>{isFavorite ? (isBn ? 'সংরক্ষিত' : 'Saved') : (isBn ? 'সংরক্ষণ' : 'Save')}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(electrician.isSuspended)}
                  onClick={() => !electrician.isSuspended && handleBookService()}
                  title={electrician.isSuspended ? 'Specialist is temporarily suspended and cannot accept new bookings' : undefined}
                  className={
                    electrician.isSuspended
                      ? 'h-9 py-0 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 text-xs font-semibold flex items-center gap-1.5 cursor-not-allowed opacity-70'
                      : 'btn-primary !h-9 !py-0 !px-4 !text-xs flex items-center gap-1.5 cursor-pointer'
                  }
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {electrician.isSuspended
                      ? (isBn ? 'বুকিং বন্ধ' : 'Unavailable')
                      : (isBn ? 'বুক করুন' : 'Book Specialist')}
                  </span>
                </button>
              </div>
              {saveToast && (
                <div className="mt-2 text-right text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {saveToast}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Portfolio Photos (only if present) */}
        {electrician.portfolioPhotos && electrician.portfolioPhotos.length > 0 && (
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mb-3">
              Recent Job Photos
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {electrician.portfolioPhotos.map((photo, i) => (
                <img
                  key={i}
                  src={photo}
                  alt={`Portfolio ${i + 1}`}
                  className="rounded-xl h-28 w-full object-cover border border-slate-200 dark:border-white/[0.08]"
                />
              ))}
            </div>
          </div>
        )}

        {/* Compact Weekly Hours */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-500" />
              Weekly Hours
            </h3>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${todaySchedule.active
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
            >
              {todaySchedule.active ? 'Open Today' : 'Off Today'}
            </span>
          </div>

          <div className="space-y-1 text-xs">
            {weeklySchedule.map(({ dayLabel, dayIndex, active, hours }) => {
              const isToday = dayIndex === todayIndex;
              return (
                <div
                  key={dayLabel}
                  className={`flex items-center justify-between py-1 px-2 rounded-lg ${isToday
                    ? 'bg-amber-500/10 text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400'
                    }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span>{dayLabel}</span>
                    {isToday && (
                      <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold">
                        Today
                      </span>
                    )}
                  </span>
                  <span
                    className={`tabular-nums text-[11px] ${active
                      ? 'text-slate-800 dark:text-slate-200 font-medium'
                      : 'text-slate-400 dark:text-slate-500'
                      }`}
                  >
                    {hours}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Customer Reviews of Previous Work */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-amber-500" />
              Customer Reviews ({reviews.length})
            </h3>
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              Verified completed jobs only
            </span>
          </div>

          {reviews.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
              No customer reviews yet.
            </p>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/60 dark:border-white/[0.06]"
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <UserAvatar
                        name={rev.customer?.name || 'Customer'}
                        avatarUrl={rev.customer?.avatarUrl}
                        className="w-8 h-8"
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          {rev.customer?.name || 'Verified Customer'}
                        </p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500">
                          {formatBdDate(rev.createdAt)}
                        </p>
                      </div>
                    </div>
                    <StarRating rating={rev.rating} />
                  </div>
                  {rev.comment && (
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed mt-1">
                      {rev.comment}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Auth Requirement Prompt Modal if not logged in */}
      <AuthRequiredModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        actionType={authModalAction}
        electrician={electrician}
        service={selectedService}
        redirectUrl={`/electricians/${electrician.id}?openBooking=true${selectedService ? `&serviceId=${selectedService.id}` : ''}`}
        onLoginSuccess={() => {
          setAuthModalOpen(false);
          setBookingModalOpen(true);
        }}
      />

      {/* Booking Wizard Modal */}
      <BookingWizardModal
        electrician={electrician}
        initialService={selectedService}
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        onSuccess={handleBookingSuccess}
      />
    </div>
  );
};
