import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { UserAvatar } from '../components/common/UserAvatar';
import { ProfilePhotoModal } from '../components/common/ProfilePhotoModal';
import {
  handleBoundedNumberChange,
  MAX_HOURLY_RATE,
  MAX_SERVICE_AMOUNT,
  MAX_SERVICE_RADIUS_KM,
} from '../utils/numberInput';
import { authService } from '../services/auth.service';
import { electricianService } from '../services/electrician.service';
import { bookingService } from '../services/booking.service';
import { invoiceService } from '../services/invoice.service';
import { Booking, Category, ElectricianProfile, Service } from '../types';
import { TakaIcon } from '../components/common/TakaIcon';
import {
  WeeklyScheduleEditor,
  extractScheduleFromSlots,
  buildAllDaysPayload,
} from '../components/common/WeeklyScheduleEditor';
import {
  User as UserIcon,
  Mail,
  Phone,
  Shield,
  Moon,
  Sun,
  Globe,
  Bell,
  ArrowLeft,
  CheckCircle2,
  Save,
  Key,
  Clock,
  MapPin,
  Edit3,
  Camera,
  Trash2,
  Wrench,
  Plus,
  Calendar,
  Power,
  BarChart3,
  Star,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { user, refreshUser, logout, isCustomer, isElectrician, isAdmin } = useAuth();
  const navigate = useNavigate();
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savedAddresses, setSavedAddresses] = useState<Array<{ id: string; label: string; street: string; city: string; isDefault?: boolean }>>([]);
  const [newAddrLabel, setNewAddrLabel] = useState('');
  const [newAddrStreet, setNewAddrStreet] = useState('');
  const [newAddrCity, setNewAddrCity] = useState('Dhaka');
  const [email] = useState(user?.email || '');
  const [smsNotifications, setSmsNotifications] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const isBn = language === 'bn';

  // Service Provider Rates, Services & Working Schedule state
  const [hourlyRate, setHourlyRate] = useState<number>(200);
  const [serviceRadiusKm, setServiceRadiusKm] = useState<number>(15);
  const [bio, setBio] = useState<string>('');
  const [availDays, setAvailDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [availStart, setAvailStart] = useState<string>('08:00');
  const [availEnd, setAvailEnd] = useState<string>('20:00');
  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [newServiceTitle, setNewServiceTitle] = useState('');
  const [newServiceCategory, setNewServiceCategory] = useState('');
  const [newServiceType, setNewServiceType] = useState<'FIXED' | 'HOURLY' | 'INSPECTION'>('FIXED');
  const [newServicePrice, setNewServicePrice] = useState<number>(350);
  const [addingService, setAddingService] = useState(false);
  const [timeOffStart, setTimeOffStart] = useState('');
  const [timeOffEnd, setTimeOffEnd] = useState('');
  const [timeOffReason, setTimeOffReason] = useState('');
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const [providerProfile, setProviderProfile] = useState<ElectricianProfile | null>(null);
  const [providerEarnings, setProviderEarnings] = useState<any>(null);
  const [providerBookings, setProviderBookings] = useState<Booking[]>([]);
  const [togglingOnline, setTogglingOnline] = useState<boolean>(false);
  const [showStats, setShowStats] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('voltfix_settings_show_stats');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const toggleStats = () => {
    setShowStats((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('voltfix_settings_show_stats', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleToggleOnline = async () => {
    if (!providerProfile) return;
    setTogglingOnline(true);
    try {
      const updated = await electricianService.toggleOnline(!providerProfile.isOnline);
      setProviderProfile((prev) => (prev ? { ...prev, isOnline: updated.isOnline } : null));
    } catch (err) {
      console.error(err);
    } finally {
      setTogglingOnline(false);
    }
  };

  const loadProviderData = async () => {
    try {
      const [p, cats, earn, bks] = await Promise.all([
        electricianService.getMyProfile(),
        electricianService.getCategories().catch(() => []),
        invoiceService.getEarnings().catch(() => null),
        bookingService.getMyBookings().catch(() => []),
      ]);
      if (p) {
        setProviderProfile(p);
        if (p.hourlyRate) setHourlyRate(p.hourlyRate);
        if (p.serviceRadiusKm) setServiceRadiusKm(p.serviceRadiusKm);
        if (p.bio) setBio(p.bio);
        setServices(p.services || []);
        const extracted = extractScheduleFromSlots(p.availabilitySlots);
        setAvailDays(extracted.days);
        setAvailStart(extracted.startTime);
        setAvailEnd(extracted.endTime);
      }
      setCategories(cats);
      if (earn) setProviderEarnings(earn);
      setProviderBookings(Array.isArray(bks) ? bks : []);
      if (cats.length > 0 && !newServiceCategory) {
        setNewServiceCategory(cats[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (user?.id) {
      try {
        const raw = localStorage.getItem(`voltfix_saved_addresses_${user.id}`);
        if (raw) setSavedAddresses(JSON.parse(raw));
      } catch {
        // ignore
      }
    }
    if (isElectrician) {
      loadProviderData();
    }
  }, [isElectrician, user?.id]);

  const persistSavedAddresses = (next: Array<{ id: string; label: string; street: string; city: string; isDefault?: boolean }>) => {
    setSavedAddresses(next);
    if (user?.id) {
      try {
        localStorage.setItem(`voltfix_saved_addresses_${user.id}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  };

  const getDashboardLink = () => {
    if (isAdmin) return '/admin';
    if (isElectrician) return '/electrician/dashboard';
    return '/dashboard';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await authService.updateMe({
        name: name.trim(),
        phone: phone.trim(),
      });
      await refreshUser();
      if (isElectrician) {
        await Promise.all([
          electricianService.updateProfile({
            hourlyRate,
            serviceRadiusKm,
            bio,
          }),
          electricianService.setAvailability(
            buildAllDaysPayload(availDays, availStart, availEnd)
          ),
        ]);
        setProviderProfile((prev) =>
          prev ? { ...prev, hourlyRate, serviceRadiusKm, bio } : prev
        );
      }
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch (err) {
      console.error(err);
    }
  };

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 lg:px-10 transition-colors">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header Breadcrumb & Title */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                to={getDashboardLink()}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t('backToDashboard')}</span>
              </Link>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t('accountSettings')}
            </h1>
          </div>
        </div>

        {savedSuccess && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 flex items-center gap-3 animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            <span className="text-xs font-bold">{isBn ? 'সংরক্ষিত ✓' : 'Saved ✓'}</span>
          </div>
        )}

        {isElectrician && (() => {
          const checks = [
            { label: 'Bio', done: Boolean(bio.trim()) },
            { label: 'Hourly Rate', done: hourlyRate >= 100 },
            { label: 'Service Catalog', done: services.length > 0 },
            { label: 'Profile Photo', done: Boolean(user.avatarUrl) },
          ];
          const doneCount = checks.filter((c) => c.done).length;
          const pct = Math.round((doneCount / checks.length) * 100);
          return (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-amber-500/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  Your profile is {pct}% complete
                  {services.length === 0 ? ' — add services so customers can book you' : ''}
                </span>
                <a href="#rates" className="text-amber-600 dark:text-amber-400 font-semibold hover:underline shrink-0">
                  Manage Services →
                </a>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-amber-500 transition-all" style={{ width: `${pct}%` }} />
              </div>
              {services.length === 0 && (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Your service catalog is empty — customers cannot book you directly.
                </p>
              )}
            </div>
          );
        })()}

        {/* Profile Card */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setPhotoModalOpen(true)}
                className="relative group cursor-pointer shrink-0 rounded-2xl focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                title={isBn ? 'ছবি দেখুন বা পরিবর্তন করুন' : 'View or manage photo'}
              >
                <UserAvatar
                  name={name || user.name}
                  avatarUrl={user.avatarUrl}
                  className="w-14 h-14 rounded-2xl text-lg shadow-sm"
                />
                <div className="absolute inset-0 bg-slate-950/55 rounded-2xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white backdrop-blur-[1px]">
                  <Camera className="w-4 h-4 text-amber-400" />
                </div>
              </button>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {name || user.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                    {user.role}
                  </span>
                  {user.isVerified && (
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      {t('verifiedBadge')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPhotoModalOpen(true)}
                className="btn-secondary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{user.avatarUrl ? (isBn ? 'ছবি পরিবর্তন' : 'Change Photo') : (isBn ? 'ছবি যোগ করুন' : 'Add Photo')}</span>
              </button>
              {user.avatarUrl && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await authService.deleteMyAvatar();
                      await refreshUser();
                    } catch (err) {
                      console.error(err);
                    }
                  }}
                  className="py-1.5 px-3 rounded-xl border border-rose-300 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isBn ? 'ছবি মুছুন' : 'Delete Photo'}</span>
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider text-slate-400">
              {t('profileDetails')}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('fullName')}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="Your Full Name"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('phoneNumber')}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="+880 17XX-XXXXXX"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('emailAddress')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    value={email}
                    disabled
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="btn-primary !text-xs !py-2 !px-4 flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t('saveSettings')}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Provider Availability & Overview Stats (moved from dashboard under Account Settings) */}
        {isElectrician && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Overview Stats Toggle */}
              <button
                type="button"
                onClick={toggleStats}
                aria-expanded={showStats}
                className="px-4 py-3 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs hover:border-amber-500/40 transition-all flex items-center justify-between gap-3 cursor-pointer"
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

              {/* Availability Status & Toggle */}
              <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${providerProfile?.isOnline ? 'bg-emerald-500 ring-4 ring-emerald-500/20' : 'bg-slate-400 dark:bg-slate-500'}`}
                  />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {providerProfile?.isOnline ? t('onlineAcceptingJobs') : t('offlineOnBreak')}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleToggleOnline}
                  disabled={togglingOnline || !providerProfile}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 ${providerProfile?.isOnline
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-xs'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                    }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{providerProfile?.isOnline ? t('goOffline') : t('goOnline')}</span>
                </button>
              </div>
            </div>

            {showStats && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <TakaIcon size="sm" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block leading-tight truncate">
                      {isBn ? 'মোট ব্যালেন্স' : 'Total Balance'}
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                        ৳{providerEarnings ? Number(providerEarnings.totalBalance ?? providerEarnings.totalNet ?? providerEarnings.availableBalance ?? providerEarnings.totalEarnings ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        {(() => {
                          const cnt = providerEarnings ? (providerEarnings.completedPayouts ?? providerEarnings.completedJobs ?? 0) : 0;
                          return `• ${cnt} ${isBn ? 'টি পেআউট' : cnt === 1 ? 'payout' : 'payouts'}`;
                        })()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                    <Star className="w-4 h-4 fill-current" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block leading-tight truncate">
                      {t('customerRating')}
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                        {providerProfile?.reviewCount && providerProfile.reviewCount > 0 ? providerProfile.ratingAverage.toFixed(1) : (isBn ? 'নতুন' : 'New')}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        • {providerProfile?.reviewCount && providerProfile.reviewCount > 0 ? `${providerProfile.reviewCount} ${isBn ? 'রিভিউ' : 'reviews'}` : t('topRatedProvider')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                    <Wrench className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block leading-tight truncate">
                      {t('assignedJobs')}
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                        Total {providerBookings.filter((b) => b.status !== 'PENDING').length}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        · Active {providerBookings.filter((b) => ['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(b.status)).length}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-500/10 text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block leading-tight truncate">
                      {t('hourlyRateLabel')}
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                        ৳{providerProfile?.hourlyRate || hourlyRate || 200}/hr
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        • {providerProfile?.city || 'Dhaka'} ({providerProfile?.serviceRadiusKm || serviceRadiusKm || 15}km)
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Service Provider Rates & Trade Profile Card */}
        {isElectrician && (
          <div id="rates" className="p-6 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-500" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  {isBn ? 'রেট, প্রোফাইল ও কাজের দিন' : 'Rates, Profile & Working Days'}
                </h4>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                {t('navServiceProvider').toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('hourlyRateInput')}
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="number"
                    min={10}
                    max={MAX_HOURLY_RATE}
                    step={5}
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(handleBoundedNumberChange(e, { min: 10, max: MAX_HOURLY_RATE }))}
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="200"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('serviceRadiusKmInput')}
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="number"
                    min={1}
                    max={MAX_SERVICE_RADIUS_KM}
                    value={serviceRadiusKm}
                    onChange={(e) => setServiceRadiusKm(handleBoundedNumberChange(e, { min: 1, max: MAX_SERVICE_RADIUS_KM, allowDecimal: false }))}
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="15"
                    required
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('professionalBio')}
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={t('bioPlaceholder')}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs text-slate-900 dark:text-white resize-none focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="sm:col-span-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <WeeklyScheduleEditor
                  days={availDays}
                  onChangeDays={setAvailDays}
                  startTime={availStart}
                  onChangeStartTime={setAvailStart}
                  endTime={availEnd}
                  onChangeEndTime={setAvailEnd}
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleSave}
                className="btn-primary !text-xs !py-2 !px-4 flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t('saveSettings')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Merged Service Catalog & Time-Off Management (Providers) */}
        {isElectrician && (
          <div className="space-y-6">
            {providerNotice && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  {providerNotice}
                </span>
                <button
                  type="button"
                  onClick={() => setProviderNotice(null)}
                  className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
                >
                  ×
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* My Service Catalog */}
              <div className="p-6 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-500" />
                  <span>{isBn ? 'আমার সার্ভিস ক্যাটালগ' : 'My Service Catalog'} ({services.length})</span>
                </h4>

                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {services.length === 0 ? (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      Your service catalog is empty — customers cannot book you directly.
                    </p>
                  ) : (
                    services.map((srv) => (
                      <div
                        key={srv.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">{srv.title}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {srv.pricingType} • ৳{srv.basePrice}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await electricianService.deleteService(srv.id);
                            setProviderNotice('Service removed from catalog.');
                            loadProviderData();
                          }}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          title="Delete service"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newServiceTitle.trim() || !newServiceCategory) return;
                    setAddingService(true);
                    try {
                      await electricianService.addService({
                        title: newServiceTitle.trim(),
                        categoryId: newServiceCategory,
                        pricingType: newServiceType,
                        basePrice: Number(newServicePrice),
                        estimatedDurationMin: 60,
                      } as any);
                      setNewServiceTitle('');
                      setProviderNotice('Service added to your catalog.');
                      loadProviderData();
                    } finally {
                      setAddingService(false);
                    }
                  }}
                  className="pt-3 border-t border-slate-100 dark:border-white/[0.06] space-y-2.5"
                >
                  <input
                    type="text"
                    required
                    value={newServiceTitle}
                    onChange={(e) => setNewServiceTitle(e.target.value)}
                    placeholder="Service title (e.g. Ceiling Fan Installation)"
                    className="input-base text-xs"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={newServiceCategory}
                      onChange={(e) => setNewServiceCategory(e.target.value)}
                      className="input-base text-xs"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newServiceType}
                      onChange={(e) => setNewServiceType(e.target.value as any)}
                      className="input-base text-xs"
                    >
                      <option value="FIXED">FIXED</option>
                      <option value="HOURLY">HOURLY</option>
                      <option value="INSPECTION">INSPECTION</option>
                    </select>
                    <input
                      type="number"
                      min={10}
                      max={MAX_SERVICE_AMOUNT}
                      required
                      value={newServicePrice}
                      onChange={(e) => setNewServicePrice(handleBoundedNumberChange(e, { min: 10, max: MAX_SERVICE_AMOUNT }))}
                      className="input-base text-xs"
                    />
                  </div>
                  <button type="submit" disabled={addingService} className="btn-primary w-full justify-center !py-2 text-xs cursor-pointer">
                    <Plus className="w-3.5 h-3.5" />
                    <span>{addingService ? 'Adding...' : 'Add Service'}</span>
                  </button>
                </form>
              </div>

              {/* Schedule Time-Off */}
              <div className="p-6 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-sky-500" />
                  <span>{isBn ? 'ছুটি বা অনুপস্থিতির সময়সূচী' : 'Schedule Time-Off'}</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Block dates when you are unavailable so customers only book open days.
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!timeOffStart || !timeOffEnd) return;
                    await electricianService.addTimeOff({
                      startDate: timeOffStart,
                      endDate: timeOffEnd,
                      reason: timeOffReason,
                    });
                    setTimeOffStart('');
                    setTimeOffEnd('');
                    setTimeOffReason('');
                    setProviderNotice('Time-off dates registered.');
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        required
                        value={timeOffStart}
                        onChange={(e) => setTimeOffStart(e.target.value)}
                        className="input-base text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        End Date
                      </label>
                      <input
                        type="date"
                        required
                        value={timeOffEnd}
                        onChange={(e) => setTimeOffEnd(e.target.value)}
                        className="input-base text-xs"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={timeOffReason}
                    onChange={(e) => setTimeOffReason(e.target.value)}
                    placeholder="Reason (optional)"
                    className="input-base text-xs"
                  />
                  <button type="submit" className="btn-secondary w-full justify-center !py-2 text-xs font-bold cursor-pointer">
                    Register Time-Off
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Unified Preferences Card */}
        <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {t('preferences')}
          </h4>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {/* Theme selector */}
            <div className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                  {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{t('theme')}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {theme === 'dark' ? t('darkTheme') : t('lightTheme')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="btn-secondary !text-xs !py-1.5 !px-3 shrink-0"
              >
                {theme === 'dark' ? t('lightTheme') : t('darkTheme')}
              </button>
            </div>

            {/* Language selector */}
            <div className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{t('language')}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {language === 'bn' ? 'বাংলা' : 'English'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${language === 'en'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('bn')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${language === 'bn'
                    ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                  বাং
                </button>
              </div>
            </div>

            {user.role !== 'ADMIN' && (
              <>
                {/* Messages (SMS) */}
                <label className="py-3 flex items-center justify-between gap-3 cursor-pointer">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {language === 'bn' ? 'মেসেজ' : 'Message'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">SMS</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label={t('smsNotifications')}
                    checked={smsNotifications}
                    onChange={(e) => setSmsNotifications(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 border-slate-300 dark:border-slate-600 shrink-0"
                  />
                </label>

                {/* Notifications (Email / Alerts) */}
                <label className="py-3 flex items-center justify-between gap-3 cursor-pointer">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {language === 'bn' ? 'নোটিফিকেশন' : 'Notification'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Email</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label={t('emailNotifications')}
                    checked={emailNotifications}
                    onChange={(e) => setEmailNotifications(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 border-slate-300 dark:border-slate-600 shrink-0"
                  />
                </label>

                {/* Customer Saved Addresses Manager */}
                {isCustomer && (
                  <div className="py-4 space-y-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-500" />
                        <span>{isBn ? 'সংরক্ষিত ঠিকানা (অনুরোধ ফর্মে অটো-ফিল হবে)' : 'Saved Addresses (prefills Request Service)'}</span>
                      </p>
                    </div>
                    {savedAddresses.length > 0 && (
                      <div className="space-y-2">
                        {savedAddresses.map((addr) => (
                          <div key={addr.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-bold text-slate-900 dark:text-white">{addr.label}</span>
                              {addr.isDefault && <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">Default</span>}
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">{addr.street}, {addr.city}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {!addr.isDefault && (
                                <button
                                  type="button"
                                  onClick={() => persistSavedAddresses(savedAddresses.map((a) => ({ ...a, isDefault: a.id === addr.id })))}
                                  className="px-2 py-1 rounded-lg border border-amber-400/50 text-amber-600 text-[10px] font-semibold cursor-pointer"
                                >
                                  Set Default
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => persistSavedAddresses(savedAddresses.filter((a) => a.id !== addr.id))}
                                className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Label (e.g. Home)"
                        value={newAddrLabel}
                        onChange={(e) => setNewAddrLabel(e.target.value)}
                        className="input-base text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Street & Road"
                        value={newAddrStreet}
                        onChange={(e) => setNewAddrStreet(e.target.value)}
                        className="input-base text-xs"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="Area / City"
                          value={newAddrCity}
                          onChange={(e) => setNewAddrCity(e.target.value)}
                          className="input-base text-xs flex-1"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newAddrStreet.trim()) return;
                            const next = [
                              ...savedAddresses.map((a) => savedAddresses.length === 0 ? { ...a, isDefault: false } : a),
                              {
                                id: String(Date.now()),
                                label: newAddrLabel.trim() || 'Home',
                                street: newAddrStreet.trim(),
                                city: newAddrCity.trim() || 'Dhaka',
                                isDefault: savedAddresses.length === 0,
                              },
                            ];
                            persistSavedAddresses(next);
                            setNewAddrLabel('');
                            setNewAddrStreet('');
                          }}
                          className="btn-primary !py-1.5 !px-3 text-xs shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Account Roles & Access */}
                <div className="pt-3 pb-1 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                      <Shield className="w-4 h-4" />
                    </div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {language === 'bn' ? 'অ্যাকাউন্ট ভূমিকা ও অ্যাক্সেস' : 'Account Roles & Access'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      navigate('/login');
                    }}
                    className="btn-secondary !text-xs !py-1.5 !px-3 shrink-0 cursor-pointer"
                  >
                    {language === 'bn' ? 'লগআউট ও অ্যাকাউন্ট পরিবর্তন' : 'Log Out & Switch Account'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <ProfilePhotoModal
        isOpen={photoModalOpen}
        onClose={() => setPhotoModalOpen(false)}
        name={name || user.name}
        avatarUrl={user.avatarUrl}
      />
    </div>
  );
};
