import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { UserAvatar } from '../components/common/UserAvatar';
import { ProfilePhotoModal } from '../components/common/ProfilePhotoModal';
import { authService } from '../services/auth.service';
import { electricianService } from '../services/electrician.service';
import { Category, Service } from '../types';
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
  LogOut,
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
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { user, logout, refreshUser, isCustomer, isElectrician, isAdmin } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '+880 1711-223344');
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

  const loadProviderData = async () => {
    try {
      const [p, cats] = await Promise.all([
        electricianService.getMyProfile(),
        electricianService.getCategories().catch(() => []),
      ]);
      if (p) {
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
      if (cats.length > 0 && !newServiceCategory) {
        setNewServiceCategory(cats[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (isElectrician) {
      loadProviderData();
    }
  }, [isElectrician]);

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
      }
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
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

          <div className="flex items-center gap-2">
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-500/20 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('navLogout')}</span>
            </button>
          </div>
        </div>

        {savedSuccess && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 flex items-center gap-3 animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            <p className="text-xs font-semibold">{t('settingsSavedSuccess')}</p>
          </div>
        )}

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
                    step={5}
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(Number(e.target.value))}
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
                    max={100}
                    value={serviceRadiusKm}
                    onChange={(e) => setServiceRadiusKm(Number(e.target.value))}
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
                    <p className="text-xs text-slate-500 dark:text-slate-400">No services added yet.</p>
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
                  <div className="grid grid-cols-3 gap-2">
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
                      min="10"
                      required
                      value={newServicePrice}
                      onChange={(e) => setNewServicePrice(Number(e.target.value))}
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

        {/* Preferences Card */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {t('preferences')}
          </h4>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {/* Theme selector */}
            <div className="py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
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
                className="btn-secondary !text-xs !py-1.5 !px-3"
              >
                {theme === 'dark' ? t('lightTheme') : t('darkTheme')}
              </button>
            </div>

            {/* Language selector */}
            <div className="py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{t('language')}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {language === 'bn' ? 'বাংলা' : 'English'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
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
          </div>
        </div>

        {/* Notifications, Dispatch Alerts & Account Access */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {t('notificationsTitle')}
          </h4>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <label className="flex items-center justify-between py-3 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors">
              <div className="flex items-center gap-3">
                <Bell className="w-4 h-4 text-amber-500 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {t('smsNotifications')}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {language === 'bn' ? 'টেকনিশিয়ান রওনা হলে বা কোটেশন আসলে এসএমএস পান' : 'Receive real-time SMS when a technician is on the way or quotes arrive'}
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={smsNotifications}
                onChange={(e) => setSmsNotifications(e.target.checked)}
                className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 border-slate-300 dark:border-slate-600"
              />
            </label>

            <label className="flex items-center justify-between py-3 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors">
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {t('emailNotifications')}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {language === 'bn' ? 'পিডিএফ পেমেন্ট রসিদ এবং কাজের সারাংশ' : 'Automated PDF payment receipts and job completion summaries'}
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={emailNotifications}
                onChange={(e) => setEmailNotifications(e.target.checked)}
                className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 border-slate-300 dark:border-slate-600"
              />
            </label>

            <div className="pt-4 pb-1 px-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Account Roles & Access</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Need to access VoltFix as another role or specialist account?
                  </p>
                </div>
              </div>
              <Link
                to="/login"
                className="btn-secondary !text-xs !py-1.5 !px-3 shrink-0"
              >
                Switch Account Role
              </Link>
            </div>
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
