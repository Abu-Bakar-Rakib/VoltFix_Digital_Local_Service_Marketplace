import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { electricianService } from '../services/electrician.service';
import { ElectricianProfile, Service } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { StarRating } from '../components/common/StarRating';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { UserAvatar } from '../components/common/UserAvatar';
import { BookingWizardModal } from '../components/booking/BookingWizardModal';
import { AuthRequiredModal } from '../components/booking/AuthRequiredModal';
import {
  ShieldCheck,
  MapPin,
  Clock,
  Calendar,
  CheckCircle2,
  Zap,
  Phone,
  MessageSquare,
  Wrench,
  Award,
  ChevronRight,
  Sparkles,
  Heart,
} from 'lucide-react';

export const ElectricianDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const [electrician, setElectrician] = useState<ElectricianProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [bookingModalOpen, setBookingModalOpen] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [selectedService, setSelectedService] = useState<Service | undefined>(undefined);
  const [isFavorite, setIsFavorite] = useState<boolean>(false);
  const [togglingFav, setTogglingFav] = useState<boolean>(false);

  useEffect(() => {
    if (id) {
      electricianService
        .getProfile(id)
        .then((data) => setElectrician(data))
        .catch((err) => console.error(err))
        .finally(() => setLoading(false));
    }
  }, [id]);

  useEffect(() => {
    if (user?.role === 'CUSTOMER' && id) {
      electricianService
        .getFavorites()
        .then((favs) => setIsFavorite(favs.some((f) => f.id === id)))
        .catch(() => {});
    }
  }, [user, id]);

  const handleToggleFavorite = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!id || togglingFav) return;
    setTogglingFav(true);
    try {
      if (isFavorite) {
        await electricianService.removeFavorite(id);
        setIsFavorite(false);
      } else {
        await electricianService.addFavorite(id);
        setIsFavorite(true);
      }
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
      setAuthModalOpen(true);
      return;
    }
    setBookingModalOpen(true);
  };

  const handleBookingSuccess = (bookingId: string) => {
    setBookingModalOpen(false);
    navigate(`/bookings/${bookingId}?showDispatch=true`);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 transition-colors">
      {/* Profile Header Hero */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 pt-10 pb-12 px-4 sm:px-6 lg:px-10 transition-colors w-full">
        <div className="w-full flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-start gap-5">
            <div className="relative shrink-0">
              <UserAvatar
                name={electrician.user?.name}
                avatarUrl={electrician.user?.avatarUrl}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl text-2xl shadow-xl"
              />
              {electrician.isOnline && (
                <span
                  className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-emerald-500 border-3 border-white dark:border-slate-900"
                  title="Available for immediate dispatch"
                />
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {electrician.user?.name}
                </h1>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-600 dark:text-cyan-400 text-xs font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified Specialist
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                <StarRating rating={electrician.ratingAverage} showText reviewCount={electrician.reviewCount} />
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <span className="font-medium">{electrician.experienceYears} Years Experience</span>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  {electrician.addressText || electrician.city}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {electrician.skills?.map((sk, idx) => (
                  <span
                    key={idx}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold border border-slate-200/80 dark:border-slate-700/80"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Price & Action Card */}
          <div className="flex sm:flex-col items-center sm:items-end justify-between w-full md:w-auto gap-3 p-4 sm:p-5 rounded-2xl glass-panel border border-slate-200 dark:border-slate-800/80 shadow-sm shrink-0">
            <div className="text-left sm:text-right">
              <span className="text-2xl font-black text-slate-900 dark:text-white">৳{electrician.hourlyRate}</span>
              <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">Standard Hourly Rate</span>
            </div>
            <div className="flex items-center gap-2">
              {(!user || user.role === 'CUSTOMER') && (
                <button
                  type="button"
                  onClick={handleToggleFavorite}
                  disabled={togglingFav}
                  className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isFavorite
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-rose-400'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current text-rose-500' : ''}`} />
                  <span>{isFavorite ? 'Saved' : 'Save'}</span>
                </button>
              )}
              <button
                onClick={() => handleBookService()}
                className="btn-primary"
              >
                <Zap className="w-4 h-4 fill-current" />
                <span>Book Specialist</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Details Body */}
      <div className="w-full px-4 sm:px-6 lg:px-10 mt-10 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Bio, Services, Reviews */}
        <div className="lg:col-span-2 space-y-10">
          {/* About */}
          <div className="p-6 sm:p-7 rounded-2xl glass-panel border border-slate-200 dark:border-white/[0.08]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              About & Experience
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line font-normal">
              {electrician.bio || 'Licensed and background-verified trade specialist.'}
            </p>
          </div>

          {/* Services Catalog */}
          <div className="p-6 sm:p-7 rounded-2xl glass-panel border border-slate-200 dark:border-white/[0.08]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-500" />
              Services & Standard Pricing
            </h3>

            <div className="space-y-3">
              {electrician.services && electrician.services.length > 0 ? (
                electrician.services.map((srv) => (
                  <div
                    key={srv.id}
                    className="p-4 sm:p-4.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/[0.12] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">{srv.title}</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl">{srv.description}</p>
                      <div className="flex items-center gap-2.5 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          ~{srv.estimatedDurationMin} mins
                        </span>
                        <span>•</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                          {srv.pricingType}
                        </span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                      <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                        ৳{srv.basePrice}
                      </span>
                      <button
                        onClick={() => handleBookService(srv)}
                        className="btn-secondary !py-1.5 !px-3.5"
                      >
                        Book
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">General service available at base hourly rate.</p>
              )}
            </div>
          </div>

          {/* Portfolio Photos */}
          {electrician.portfolioPhotos && electrician.portfolioPhotos.length > 0 && (
            <div className="p-6 sm:p-7 rounded-2xl glass-panel border border-slate-200 dark:border-white/[0.08]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                Recent Job Photos
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {electrician.portfolioPhotos.map((photo, i) => (
                  <img
                    key={i}
                    src={photo}
                    alt={`Portfolio ${i + 1}`}
                    className="rounded-xl h-36 w-full object-cover border border-slate-200 dark:border-white/[0.08]"
                  />
                ))}
              </div>
            </div>
          )}

          {/* Verified Customer Reviews */}
          <div className="p-6 sm:p-7 rounded-2xl glass-panel border border-slate-200 dark:border-white/[0.08]">
            <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-200/80 dark:border-white/[0.06]">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Verified Reviews
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Submitted only after completed service calls</p>
              </div>
              <div className="flex items-center gap-1.5">
                <StarRating rating={electrician.ratingAverage} showText reviewCount={electrician.reviewCount} />
              </div>
            </div>

            <div className="space-y-3.5">
              {electrician.reviews && electrician.reviews.length > 0 ? (
                electrician.reviews.map((rev) => (
                  <div key={rev.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-white/[0.06]">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          name={rev.customer?.name || 'Homeowner'}
                          avatarUrl={rev.customer?.avatarUrl}
                          className="w-7 h-7 rounded-full text-[10px]"
                        />
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">{rev.customer?.name || 'Homeowner'}</span>
                      </div>
                      <StarRating rating={rev.rating} />
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-normal">{rev.comment}</p>
                    <span className="text-[10px] text-slate-400 mt-2 block font-normal">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>

                    {/* Electrician Reply */}
                    {rev.replyComment && (
                      <div className="mt-2.5 p-3 rounded-lg bg-slate-100 dark:bg-slate-800/80 border-l-2 border-amber-500 text-xs text-slate-700 dark:text-slate-300">
                        <strong className="text-amber-600 dark:text-amber-400 text-[11px] block mb-0.5 font-semibold">Specialist Reply:</strong>
                        <p className="font-normal">{rev.replyComment}</p>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 text-center py-6">No reviews yet for this specialist.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right Sidebar: Availability & Credentials */}
        <div className="space-y-5">
          <div className="p-6 rounded-2xl glass-panel border border-slate-200 dark:border-white/[0.08]">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-3.5 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-500" />
              Weekly Working Hours
            </h3>

            <div className="space-y-2 text-xs">
              {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(
                (dayName, dayIndex) => (
                  <div key={dayName} className="flex justify-between py-1 border-b border-slate-100 dark:border-white/[0.04]">
                    <span className="text-slate-500 dark:text-slate-400">{dayName}</span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">
                      {dayIndex === 0 ? 'Off' : '08:00 AM - 08:00 PM'}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>

          <div className="p-6 rounded-2xl glass-panel border border-slate-200 dark:border-white/[0.08]">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-500" />
              VoltFix Guarantee
            </h3>
            <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>100% background-checked & certified specialist</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>30-day workmanship warranty on all completed jobs</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Direct itemized flat pricing with 0 surprise fees</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Auth Requirement Prompt Modal if not logged in */}
      <AuthRequiredModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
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
