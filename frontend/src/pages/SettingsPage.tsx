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
  Lock,
  Sparkles,
  Check,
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
  const [activeNav, setActiveNav] = useState<string>('overview');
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

  const scrollToSection = (id: string) => {
    setActiveNav(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (!user) {
    return null;
  }

  const assignedTotalCount = providerBookings.filter((b) => b.status !== 'PENDING').length;
  const assignedActiveCount = providerBookings.filter((b) =>
    ['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(b.status)
  ).length;
  const totalBalanceAmount = providerEarnings
    ? Number(
        providerEarnings.totalBalance ??
          providerEarnings.totalNet ??
          providerEarnings.availableBalance ??
          providerEarnings.totalEarnings ??
          0
      )
    : 0;
  const payoutCount = providerEarnings
    ? providerEarnings.completedPayouts ?? providerEarnings.completedJobs ?? 0
    : 0;

  const profileCompleteness = (() => {
    const checks = [
      { id: 'rates', label: isBn ? 'পেশাদার বায়ো' : 'Professional Bio', done: Boolean(bio.trim()) },
      { id: 'rates', label: isBn ? 'ঘণ্টা প্রতি রেট' : 'Hourly Rate', done: hourlyRate >= 100 },
      { id: 'catalog', label: isBn ? 'সার্ভিস ক্যাটালগ' : 'Service Catalog', done: services.length > 0 },
      { id: 'profile', label: isBn ? 'প্রোফাইল ছবি' : 'Profile Photo', done: Boolean(user.avatarUrl) },
    ];
    const doneCount = checks.filter((c) => c.done).length;
    return {
      checks,
      pct: Math.round((doneCount / checks.length) * 100),
    };
  })();

  const providerNavItems = [
    { id: 'overview', label: isBn ? 'অবস্থা ও পরিসংখ্যান' : 'Status & Overview', icon: BarChart3 },
    { id: 'profile', label: isBn ? 'ব্যক্তিগত তথ্য' : 'Personal Details', icon: UserIcon },
    { id: 'rates', label: isBn ? 'রেট, বায়ো ও সময়সূচী' : 'Rates, Bio & Hours', icon: Edit3 },
    {
      id: 'catalog',
      label: isBn ? 'সার্ভিস ক্যাটালগ' : 'Service Catalog',
      icon: Wrench,
      badge: services.length,
    },
    { id: 'timeoff', label: isBn ? 'ছুটি ও অনুপস্থিতি' : 'Schedule Time-Off', icon: Calendar },
    { id: 'preferences', label: isBn ? 'পছন্দসমূহ ও নিরাপত্তা' : 'Preferences & Access', icon: Shield },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080C14] text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className={`${isElectrician ? 'max-w-6xl' : 'max-w-4xl'} mx-auto space-y-6`}>
        {/* Header Breadcrumb & Title */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div>
            <Link
              to={getDashboardLink()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 mb-2 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t('backToDashboard')}</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t('accountSettings')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {isElectrician
                ? (isBn
                    ? 'আপনার অনলাইন স্ট্যাটাস, পরিসংখ্যান, কাজের রেট, সার্ভিস ক্যাটালগ ও অ্যাকাউন্ট পরিচালনা করুন'
                    : 'Manage your live availability, performance metrics, rates, service catalog, and account preferences')
                : (isBn
                    ? 'আপনার প্রোফাইল তথ্য, ঠিকানা ও অ্যাকাউন্ট পছন্দসমূহ পরিচালনা করুন'
                    : 'Manage your personal profile, saved details, and account preferences')}
            </p>
          </div>

          {savedSuccess && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center gap-2 shrink-0 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="text-xs font-bold">{isBn ? 'পরিবর্তন সংরক্ষিত হয়েছে ✓' : 'Changes saved ✓'}</span>
            </div>
          )}
        </div>

        {/* Workspace Layout: Two-column Sidebar + Structured Sections for Providers */}
        <div className={isElectrician ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'space-y-6'}>
          {isElectrician && (
            <aside className="lg:col-span-4 xl:col-span-3 space-y-4 lg:sticky lg:top-20">
              {/* Compact Identity Card */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs space-y-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPhotoModalOpen(true)}
                    className="relative group cursor-pointer shrink-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    title={isBn ? 'ছবি দেখুন বা পরিবর্তন করুন' : 'View or manage photo'}
                  >
                    <UserAvatar
                      name={name || user.name}
                      avatarUrl={user.avatarUrl}
                      className="w-12 h-12 rounded-xl text-sm shadow-xs ring-1 ring-slate-200 dark:ring-white/10"
                    />
                    <span className="absolute inset-0 bg-slate-950/55 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white backdrop-blur-[1px]">
                      <Camera className="w-3.5 h-3.5 text-amber-400" />
                    </span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {name || user.name}
                      </h2>
                      {user.isVerified && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {providerProfile?.city || 'Dhaka'} • ৳{providerProfile?.hourlyRate || hourlyRate}/hr
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    {isBn ? 'বর্তমান অবস্থা' : 'Availability'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-bold ${
                      providerProfile?.isOnline
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        providerProfile?.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                    {providerProfile?.isOnline
                      ? (isBn ? 'অনলাইন' : 'Online')
                      : (isBn ? 'অফলাইন' : 'Offline')}
                  </span>
                </div>
              </div>

              {/* Section Navigation Menu */}
              <nav className="p-2 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs space-y-1">
                <p className="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {isBn ? 'সেটিংস বিভাগ' : 'Settings Sections'}
                </p>
                {providerNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToSection(item.id)}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                            isActive
                              ? 'bg-amber-500 dark:bg-slate-900 text-slate-950 dark:text-amber-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Profile Completeness Sidebar Widget */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>{isBn ? 'প্রোফাইল সম্পূর্ণতা' : 'Profile Completeness'}</span>
                  </span>
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      profileCompleteness.pct === 100
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {profileCompleteness.pct}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all rounded-full ${
                      profileCompleteness.pct === 100 ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${profileCompleteness.pct}%` }}
                  />
                </div>
                <div className="space-y-1.5 pt-0.5">
                  {profileCompleteness.checks.map((chk) => (
                    <button
                      key={chk.label}
                      type="button"
                      onClick={() => scrollToSection(chk.id)}
                      className="w-full flex items-center justify-between text-[11px] hover:opacity-80 cursor-pointer"
                    >
                      <span
                        className={
                          chk.done
                            ? 'text-slate-600 dark:text-slate-300 font-medium'
                            : 'text-amber-700 dark:text-amber-400 font-semibold'
                        }
                      >
                        {chk.label}
                      </span>
                      {chk.done ? (
                        <span className="w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                          {isBn ? 'যোগ করুন →' : 'Complete →'}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                {services.length === 0 && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    Your service catalog is empty — customers cannot book you directly.
                  </p>
                )}
              </div>
            </aside>
          )}

          {/* Main Settings Column */}
          <div className={isElectrician ? 'lg:col-span-8 xl:col-span-9 space-y-6' : 'space-y-6'}>
            {/* 1. Unified Availability & Performance Panel (Providers) */}
            {isElectrician && (
              <section
                id="overview"
                className="scroll-mt-24 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs overflow-hidden"
              >
                {/* Unified Header Bar */}
                <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center shrink-0">
                      <BarChart3 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                        {isBn ? 'কাজের অবস্থা ও ওভারভিউ' : 'Availability & Performance Overview'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {isBn
                          ? 'আপনার অনলাইন দৃশ্যমানতা এবং আয়, রেটিং ও কাজের সারসংক্ষেপ'
                          : 'Control your live job visibility and monitor key account metrics'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/90 dark:border-slate-700/80 shadow-2xs">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          providerProfile?.isOnline
                            ? 'bg-emerald-500 ring-4 ring-emerald-500/20'
                            : 'bg-slate-400 dark:bg-slate-500'
                        }`}
                      />
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {providerProfile?.isOnline ? t('onlineAcceptingJobs') : t('offlineOnBreak')}
                      </span>
                      <button
                        type="button"
                        onClick={handleToggleOnline}
                        disabled={togglingOnline || !providerProfile}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                          providerProfile?.isOnline
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        <span>{providerProfile?.isOnline ? t('goOffline') : t('goOnline')}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={toggleStats}
                      aria-expanded={showStats}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/90 dark:border-slate-700/80 hover:border-amber-500/40 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                    >
                      <span>
                        {showStats
                          ? (isBn ? 'পরিসংখ্যান লুকান' : 'Minimize Stats')
                          : (isBn ? 'পরিসংখ্যান দেখুন' : 'Overview Stats')}
                      </span>
                      {showStats ? (
                        <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Unified 4-Column Metric Bar */}
                {showStats && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80">
                    {/* Total Balance */}
                    <div className="p-5 flex items-start gap-3.5 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] transition-colors">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                        <TakaIcon size="sm" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                          {isBn ? 'মোট ব্যালেন্স' : 'Total Balance'}
                        </span>
                        <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1 leading-tight">
                          ৳{totalBalanceAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {payoutCount} {isBn ? 'টি পেআউট' : payoutCount === 1 ? 'payout' : 'payouts'}
                        </p>
                      </div>
                    </div>

                    {/* Customer Rating */}
                    <div className="p-5 flex items-start gap-3.5 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] transition-colors">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 mt-0.5">
                        <Star className="w-4 h-4 fill-current" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                          {t('customerRating')}
                        </span>
                        <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1 leading-tight">
                          {providerProfile?.reviewCount && providerProfile.reviewCount > 0
                            ? providerProfile.ratingAverage.toFixed(1)
                            : (isBn ? 'নতুন' : 'New')}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {providerProfile?.reviewCount && providerProfile.reviewCount > 0
                            ? `${providerProfile.reviewCount} ${isBn ? 'রিভিউ' : 'reviews'}`
                            : t('topRatedProvider')}
                        </p>
                      </div>
                    </div>

                    {/* Assigned Jobs */}
                    <div className="p-5 flex items-start gap-3.5 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] transition-colors">
                      <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/15 text-blue-500 flex items-center justify-center shrink-0 mt-0.5">
                        <Wrench className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                          {t('assignedJobs')}
                        </span>
                        <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1 leading-tight">
                          {isBn ? `মোট ${assignedTotalCount}` : `Total ${assignedTotalCount}`}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {isBn ? `চলমান ${assignedActiveCount} টি` : `Active ${assignedActiveCount}`}
                        </p>
                      </div>
                    </div>

                    {/* Hourly Rate */}
                    <div className="p-5 flex items-start gap-3.5 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] transition-colors">
                      <div className="w-9 h-9 rounded-xl bg-slate-500/10 border border-slate-500/15 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                          {t('hourlyRateLabel')}
                        </span>
                        <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1 leading-tight">
                          ৳{providerProfile?.hourlyRate || hourlyRate || 200}/hr
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {providerProfile?.city || 'Dhaka'} ({providerProfile?.serviceRadiusKm || serviceRadiusKm || 15}km)
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 2. Personal Information Card */}
            <section
              id="profile"
              className="scroll-mt-24 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs overflow-hidden"
            >
              <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/15 text-blue-500 flex items-center justify-center shrink-0">
                    <UserIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {t('profileDetails')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn
                        ? 'আপনার নাম, প্রোফাইল ছবি ও যোগাযোগের নম্বর আপডেট করুন'
                        : 'Update your display name, profile photo, and contact details'}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                  {user.role}
                </span>
              </div>

              <form onSubmit={handleSave}>
                <div className="p-6 space-y-6">
                  {/* Profile Photo Row */}
                  <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <button
                        type="button"
                        onClick={() => setPhotoModalOpen(true)}
                        className="relative group cursor-pointer shrink-0 rounded-2xl focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                        title={isBn ? 'ছবি দেখুন বা পরিবর্তন করুন' : 'View or manage photo'}
                      >
                        <UserAvatar
                          name={name || user.name}
                          avatarUrl={user.avatarUrl}
                          className="w-16 h-16 rounded-2xl text-lg shadow-xs ring-1 ring-slate-200 dark:ring-white/10"
                        />
                        <div className="absolute inset-0 bg-slate-950/55 rounded-2xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white backdrop-blur-[1px]">
                          <Camera className="w-4 h-4 text-amber-400" />
                        </div>
                      </button>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {name || user.name}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {user.email}
                        </p>
                        {user.isVerified && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                            <CheckCircle2 className="w-3 h-3" />
                            {t('verifiedBadge')}
                          </span>
                        )}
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

                  {/* Account Identity Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        {t('fullName')}
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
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
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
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
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="email"
                          value={email}
                          disabled
                          className="w-full pl-9 pr-24 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                        />
                        <span className="absolute right-3 top-2 inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                          <Lock className="w-3 h-3" />
                          <span>{isBn ? 'যাচাইকৃত' : 'Primary'}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-6 py-3.5 bg-slate-50/60 dark:bg-slate-900/30 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-end">
                  <button
                    type="submit"
                    className="btn-primary !text-xs !py-2 !px-4 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{t('saveSettings')}</span>
                  </button>
                </div>
              </form>
            </section>

            {/* 3. Service Provider Rates, Trade Bio & Working Schedule */}
            {isElectrician && (
              <section
                id="rates"
                className="scroll-mt-24 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs overflow-hidden"
              >
                <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center shrink-0">
                      <Edit3 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {isBn ? 'রেট, প্রোফাইল ও কাজের দিন' : 'Rates, Trade Bio & Working Days'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isBn
                          ? 'আপনার প্রতি ঘণ্টার ফি, সার্ভিস এলাকা এবং সাপ্তাহিক সময়সূচী নির্ধারণ করুন'
                          : 'Set your base hourly callout rate, coverage radius, and weekly availability'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                    {t('navServiceProvider').toUpperCase()}
                  </span>
                </div>

                <div className="p-6 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        {t('hourlyRateInput')}
                      </label>
                      <div className="relative flex items-center">
                        <span className="absolute left-3 text-xs font-bold text-amber-600 dark:text-amber-400 pointer-events-none">
                          ৳
                        </span>
                        <input
                          type="number"
                          min={10}
                          max={MAX_HOURLY_RATE}
                          step={5}
                          value={hourlyRate}
                          onChange={(e) => setHourlyRate(handleBoundedNumberChange(e, { min: 10, max: MAX_HOURLY_RATE }))}
                          className="w-full pl-8 pr-12 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                          placeholder="200"
                          required
                        />
                        <span className="absolute right-3 text-[11px] font-semibold text-slate-400 pointer-events-none">
                          /hr
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        {t('serviceRadiusKmInput')}
                      </label>
                      <div className="relative flex items-center">
                        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                        <input
                          type="number"
                          min={1}
                          max={MAX_SERVICE_RADIUS_KM}
                          value={serviceRadiusKm}
                          onChange={(e) => setServiceRadiusKm(handleBoundedNumberChange(e, { min: 1, max: MAX_SERVICE_RADIUS_KM, allowDecimal: false }))}
                          className="w-full pl-9 pr-12 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                          placeholder="15"
                          required
                        />
                        <span className="absolute right-3 text-[11px] font-semibold text-slate-400 pointer-events-none">
                          km
                        </span>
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
                        className="w-full rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white resize-none focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/80">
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

                <div className="px-6 py-3.5 bg-slate-50/60 dark:bg-slate-900/30 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="btn-primary !text-xs !py-2 !px-4 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{t('saveSettings')}</span>
                  </button>
                </div>
              </section>
            )}

            {/* 4. Service Catalog & Time-Off Management (Providers) */}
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

                {/* My Service Catalog */}
                <section
                  id="catalog"
                  className="scroll-mt-24 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs overflow-hidden"
                >
                  <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center shrink-0">
                        <Wrench className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {isBn ? 'আমার সার্ভিস ক্যাটালগ' : 'My Service Catalog'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {isBn
                            ? 'সরাসরি বুকিংয়ের জন্য আপনার নির্ধারিত সার্ভিস ও মূল্য তালিকা'
                            : 'Fixed or hourly services displayed on your profile for direct customer booking'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
                      {services.length} {isBn ? 'টি সার্ভিস' : services.length === 1 ? 'service' : 'services'}
                    </span>
                  </div>

                  <div className="p-6 space-y-5">
                    {services.length === 0 ? (
                      <div className="p-4 rounded-xl bg-rose-500/5 border border-rose-500/25 text-xs font-medium text-rose-600 dark:text-rose-400">
                        Your service catalog is empty — customers cannot book you directly.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
                        {services.map((srv) => (
                          <div
                            key={srv.id}
                            className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between gap-3 hover:border-amber-500/35 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {srv.title}
                              </p>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  {srv.pricingType}
                                </span>
                                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                  ৳{Number(srv.basePrice).toLocaleString('en-US')}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await electricianService.deleteService(srv.id);
                                setProviderNotice('Service removed from catalog.');
                                loadProviderData();
                              }}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-colors shrink-0"
                              title="Delete service"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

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
                      className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/80 space-y-3"
                    >
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {isBn ? 'নতুন সার্ভিস যোগ করুন' : 'Add New Service'}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <input
                          type="text"
                          required
                          value={newServiceTitle}
                          onChange={(e) => setNewServiceTitle(e.target.value)}
                          placeholder="Service title (e.g. Ceiling Fan Installation)"
                          className="sm:col-span-5 input-base text-xs"
                        />
                        <select
                          value={newServiceCategory}
                          onChange={(e) => setNewServiceCategory(e.target.value)}
                          className="sm:col-span-3 input-base text-xs"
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
                          className="sm:col-span-2 input-base text-xs"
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
                          className="sm:col-span-2 input-base text-xs"
                          placeholder="৳350"
                        />
                      </div>
                      <div className="flex justify-end">
                        <button type="submit" disabled={addingService} className="btn-primary !py-2 !px-4 text-xs cursor-pointer">
                          <Plus className="w-3.5 h-3.5" />
                          <span>{addingService ? 'Adding...' : 'Add Service'}</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </section>

                {/* Schedule Time-Off */}
                <section
                  id="timeoff"
                  className="scroll-mt-24 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs overflow-hidden"
                >
                  <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {isBn ? 'ছুটি বা অনুপস্থিতির সময়সূচী' : 'Schedule Time-Off'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Block dates when you are unavailable so customers only book open days.
                      </p>
                    </div>
                  </div>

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
                    className="p-6 space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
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
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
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
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                          Reason (optional)
                        </label>
                        <input
                          type="text"
                          value={timeOffReason}
                          onChange={(e) => setTimeOffReason(e.target.value)}
                          placeholder="e.g. Family trip or personal leave"
                          className="input-base text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button type="submit" className="btn-secondary !py-2 !px-4 text-xs font-bold cursor-pointer">
                        Register Time-Off
                      </button>
                    </div>
                  </form>
                </section>
              </div>
            )}

            {/* 5. Unified Preferences & Account Access Card */}
            <section
              id="preferences"
              className="scroll-mt-24 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs overflow-hidden"
            >
              <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-500/10 border border-slate-500/15 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {t('preferences')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isBn
                      ? 'থিম, ভাষা, নোটিফিকেশন চ্যানেল ও অ্যাকাউন্ট সেশন সেটিংস'
                      : 'Appearance, language, alert channels, and session access'}
                  </p>
                </div>
              </div>

              <div className="px-6 py-2 divide-y divide-slate-100 dark:divide-slate-800/80">
                {/* Theme selector */}
                <div className="py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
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
                    className="btn-secondary !text-xs !py-1.5 !px-3 shrink-0 cursor-pointer"
                  >
                    {theme === 'dark' ? t('lightTheme') : t('darkTheme')}
                  </button>
                </div>

                {/* Language selector */}
                <div className="py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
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
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${language === 'en'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                        }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => setLanguage('bn')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${language === 'bn'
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
                    <label className="py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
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
                    <label className="py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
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
                      <div className="py-4 space-y-3">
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
                    <div className="py-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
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
            </section>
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
