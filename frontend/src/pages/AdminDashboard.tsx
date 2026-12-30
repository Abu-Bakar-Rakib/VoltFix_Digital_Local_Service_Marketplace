import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminService, SystemSettingsData } from '../services/admin.service';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { User, ElectricianProfile } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { TakaIcon } from '../components/common/TakaIcon';
import { UserAvatar } from '../components/common/UserAvatar';
import { AdminBusinessAnalytics, AnalyticsFilterSelection } from '../components/admin/AdminBusinessAnalytics';
import { formatBdDate, formatBdDateTime, formatNotificationDate } from '../utils/dateTime';
import {
  ShieldAlert,
  Users,
  CheckCircle2,
  XCircle,
  FileText,
  TrendingUp,
  Search,
  AlertTriangle,
  Clock,
  History,
  Camera,
  ExternalLink,
  ShieldCheck,
  Check,
  X,
  ChevronDown,
  Layers,
  Plus,
  Calendar,
  Smartphone,
  Settings,
} from 'lucide-react';

type AdminTab = 'overview' | 'bookings' | 'commissions' | 'withdrawals' | 'verifications' | 'users' | 'disputes' | 'categories' | 'logs' | 'settings';

export const AdminDashboard: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { t, language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const isBn = language === 'bn';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarSuccess, setAvatarSuccess] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [showAvatarPreview, setShowAvatarPreview] = useState(false);

  const initialTab = (() => {
    const p = searchParams.get('tab');
    const valid: AdminTab[] = ['overview', 'bookings', 'commissions', 'withdrawals', 'verifications', 'users', 'disputes', 'categories', 'logs', 'settings'];
    return p && valid.includes(p as AdminTab) ? (p as AdminTab) : 'overview';
  })();
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };
  const [analytics, setAnalytics] = useState<any>(null);
  const [commissionsData, setCommissionsData] = useState<any>(null);
  const [adminBookings, setAdminBookings] = useState<any[]>([]);
  const [availableProviders, setAvailableProviders] = useState<Array<{ id: string; name: string; city: string; hourlyRate: number; isOnline: boolean }>>([]);
  const [bookingStatusFilter, setBookingStatusFilter] = useState<string>('ALL');
  const [bookingAreaFilter, setBookingAreaFilter] = useState<string>('');
  const [bookingDateFilter, setBookingDateFilter] = useState<string>('');
  const [bookingSearchQuery, setBookingSearchQuery] = useState<string>('');
  const [reassignTargetMap, setReassignTargetMap] = useState<Record<string, string>>({});
  const [bookingActionId, setBookingActionId] = useState<string | null>(null);
  const [adminWithdrawals, setAdminWithdrawals] = useState<any[]>([]);
  const [reviewingWithdrawalId, setReviewingWithdrawalId] = useState<string | null>(null);
  const [withdrawalModal, setWithdrawalModal] = useState<{ item: any; mode: 'APPROVE' | 'REJECT' } | null>(null);
  const [withdrawalModalInput, setWithdrawalModalInput] = useState<string>('');
  const [withdrawalModalError, setWithdrawalModalError] = useState<string | null>(null);
  const [payingCommissionId, setPayingCommissionId] = useState<string | null>(null);
  const [analyticsFilter, setAnalyticsFilter] = useState<AnalyticsFilterSelection>({ view: 'all' });
  const [refreshingAnalytics, setRefreshingAnalytics] = useState(false);
  const [verifications, setVerifications] = useState<ElectricianProfile[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [savingCat, setSavingCat] = useState(false);
  const DEFAULT_SYSTEM_SETTINGS: SystemSettingsData = {
    commissionPercentage: 10,
    minOnlineWithdraw: 0,
    dailyMaxOnlineWithdraw: 5000,
    blockMultiplePendingWithdrawals: true,
    commissionDueLimit: 500,
    dueGraceHours: 168,
  };
  const [systemSettingsForm, setSystemSettingsForm] = useState<SystemSettingsData>(DEFAULT_SYSTEM_SETTINGS);
  const systemSettingsInitializedRef = useRef(false);
  const [savingSystemSettings, setSavingSystemSettings] = useState(false);
  const [systemSettingsNotice, setSystemSettingsNotice] = useState<string | null>(null);
  const [systemSettingsError, setSystemSettingsError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'CUSTOMER' | 'SERVICE_PROVIDER' | 'ADMIN'>('ALL');
  const [roleMenuPos, setRoleMenuPos] = useState<{ top: number; left: number } | null>(null);
  const roleBtnRef = useRef<HTMLButtonElement | null>(null);
  const roleMenuRef = useRef<HTMLDivElement | null>(null);

  // Verification modal state
  const [selectedProfile, setSelectedProfile] = useState<ElectricianProfile | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [processingAction, setProcessingAction] = useState(false);

  const getNidNumber = (profile?: ElectricianProfile | null) => {
    const govDoc = profile?.documents?.find((d) => d.documentType === 'GOVERNMENT_ID');
    return govDoc?.documentNumber || 'Not provided';
  };

  const getTradeLicenseNumber = (profile?: ElectricianProfile | null) => {
    const licenseDoc = profile?.documents?.find((d) => d.documentType === 'TRADE_LICENSE');
    return licenseDoc?.documentNumber || 'Not provided';
  };

  const fetchAnalyticsScoped = async (filter: AnalyticsFilterSelection) => {
    setAnalyticsFilter(filter);
    setRefreshingAnalytics(true);
    try {
      const stats = await adminService.getAnalytics(filter);
      setAnalytics(stats);
    } catch (err) {
      console.error('Failed to refresh scoped analytics', err);
    } finally {
      setRefreshingAnalytics(false);
    }
  };

  const fetchAdminData = async (showSpinner = false, filterOverride?: AnalyticsFilterSelection) => {
    if (showSpinner) setLoading(true);
    try {
      const activeFilterToUse = filterOverride || analyticsFilter;
      const [stats, queue, userList, disputeList, catList, logs, commRes, bookingsRes, wdRes, sysSettingsRes] = await Promise.all([
        adminService.getAnalytics(activeFilterToUse),
        adminService.getVerificationQueue(),
        adminService.getUsers({ limit: 50 }),
        adminService.getDisputes(),
        adminService.getCategories().catch(() => []),
        adminService.getAuditLogs(1, 40),
        adminService.getCommissions().catch(() => null),
        adminService.getBookings().catch(() => ({ bookings: [], availableProviders: [] })),
        adminService.getWithdrawals().catch(() => ({ threshold: 0, withdrawals: [] })),
        adminService.getSystemSettings().catch(() => null),
      ]);
      setAnalytics(stats);
      setVerifications(queue);
      setUsers(userList.users);
      setDisputes(disputeList);
      setCategories(catList);
      setAuditLogs(logs.logs);
      if (commRes) setCommissionsData(commRes);
      if (bookingsRes) {
        setAdminBookings(bookingsRes.bookings || []);
        setAvailableProviders(bookingsRes.availableProviders || []);
      }
      if (wdRes) {
        setAdminWithdrawals(wdRes.withdrawals || []);
      }
      if (sysSettingsRes && !systemSettingsInitializedRef.current) {
        setSystemSettingsForm(sysSettingsRes);
        systemSettingsInitializedRef.current = true;
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData(true);
    const interval = setInterval(() => fetchAdminData(false), 15000);
    const onFocus = () => fetchAdminData(false);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    if (!roleMenuPos) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (roleBtnRef.current?.contains(target) || roleMenuRef.current?.contains(target)) {
        return;
      }
      setRoleMenuPos(null);
    };
    const handleClose = () => setRoleMenuPos(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRoleMenuPos(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('resize', handleClose);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('resize', handleClose);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [roleMenuPos]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const valid: AdminTab[] = ['overview', 'bookings', 'commissions', 'withdrawals', 'verifications', 'users', 'disputes', 'categories', 'logs', 'settings'];
    if (tabParam && valid.includes(tabParam as AdminTab)) {
      setActiveTab(tabParam as AdminTab);
    }
  }, [searchParams]);

  const handleReviewVerification = async (status: 'APPROVED' | 'REJECTED') => {
    if (!selectedProfile) return;
    setProcessingAction(true);
    try {
      await adminService.reviewVerification(
        selectedProfile.id,
        status,
        status === 'REJECTED' ? rejectionReason : undefined
      );
      setSelectedProfile(null);
      setRejectionReason('');
      fetchAdminData();
    } catch (err) {
      console.error(err);
    } finally {
      setProcessingAction(false);
    }
  };

  const handleToggleUserStatus = async (userId: string, currentStatus: boolean) => {
    try {
      await adminService.toggleUserStatus(userId, !currentStatus);
      fetchAdminData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleResolveDispute = async (disputeId: string, status: 'RESOLVED' | 'REJECTED') => {
    const resolution = window.prompt('Enter resolution notes:');
    if (!resolution) return;
    try {
      await adminService.resolveDispute(disputeId, resolution, status);
      fetchAdminData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleAvatarFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setAvatarSuccess(null);
    setAvatarError(null);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      await adminService.updateAvatar(formData);
      await refreshUser();
      setAvatarSuccess('Console avatar updated successfully.');
      setTimeout(() => setAvatarSuccess(null), 4000);
    } catch (err: any) {
      setAvatarError(err.response?.data?.error?.message || 'Failed to upload photo.');
      setTimeout(() => setAvatarError(null), 5000);
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const normalizeUserRole = (r?: string) => (r === 'ELECTRICIAN' ? 'SERVICE_PROVIDER' : (r || 'CUSTOMER'));

  const ROLE_OPTIONS: Array<{ value: 'CUSTOMER' | 'SERVICE_PROVIDER' | 'ADMIN'; en: string; bn: string }> = [
    { value: 'CUSTOMER', en: 'Customer', bn: 'গ্রাহক' },
    { value: 'SERVICE_PROVIDER', en: 'Service Provider', bn: 'সার্ভিস প্রোভাইডার' },
    { value: 'ADMIN', en: 'Admin', bn: 'অ্যাডমিন' },
  ];

  const roleCounts = users.reduce<Record<'CUSTOMER' | 'SERVICE_PROVIDER' | 'ADMIN', number>>(
    (acc, u) => {
      const nr = normalizeUserRole(u.role);
      if (nr === 'CUSTOMER' || nr === 'SERVICE_PROVIDER' || nr === 'ADMIN') {
        acc[nr] += 1;
      }
      return acc;
    },
    { CUSTOMER: 0, SERVICE_PROVIDER: 0, ADMIN: 0 }
  );

  const activeRoleOption = ROLE_OPTIONS.find((opt) => opt.value === roleFilter);
  const roleButtonLabel = activeRoleOption
    ? isBn
      ? activeRoleOption.bn
      : activeRoleOption.en
    : 'Role';

  const toggleRoleMenu = () => {
    if (roleMenuPos) {
      setRoleMenuPos(null);
      return;
    }
    const rect = roleBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    setRoleMenuPos({
      top: rect.bottom + 6,
      left: rect.left,
    });
  };

  const filteredUsers = users.filter((u) => {
    const normRole = normalizeUserRole(u.role);
    if (roleFilter !== 'ALL' && normRole !== roleFilter) return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      normRole.toLowerCase().includes(q) ||
      normRole.replace(/_/g, ' ').toLowerCase().includes(q) ||
      (u.phone && u.phone.includes(q))
    );
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 transition-colors">
        <LoadingSpinner label="Initializing VoltFix operations console..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pt-2 pb-8 px-4 sm:px-6 lg:px-8 transition-colors">
      {/* Hidden File Input for Avatar Upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleAvatarFileSelect}
        accept="image/*"
        className="hidden"
        hidden
      />

      <div className="max-w-7xl mx-auto space-y-4">
        {/* Modern Clean Admin Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="relative group cursor-pointer shrink-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              onClick={() => setShowAvatarPreview(true)}
              title={isBn ? 'ছবি বড় করে দেখুন' : 'Click to view photo'}
            >
              <UserAvatar
                name={user?.name || 'Administrator'}
                avatarUrl={user?.avatarUrl}
                className="w-10 h-10 rounded-xl text-xs shadow-xs ring-1 ring-slate-200 dark:ring-white/10"
              />
              <div className="absolute inset-0 bg-slate-950/55 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white backdrop-blur-[1px]">
                <Search className="w-3.5 h-3.5 text-amber-400" />
              </div>
            </button>

            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {t('adminDashboardTitle')}
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Online
              </span>
            </div>
          </div>
        </div>

        {/* Notifications / Alerts */}
        {avatarSuccess && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs flex items-center justify-between">
            <span className="flex items-center gap-2 font-medium">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              {avatarSuccess}
            </span>
            <button onClick={() => setAvatarSuccess(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {avatarError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 text-xs flex items-center justify-between">
            <span className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              {avatarError}
            </span>
            <button onClick={() => setAvatarError(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Two-Column Console Layout: Vertical Left Modules + Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Vertical Modules Sidebar */}
          <aside className="lg:col-span-3 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs p-3 space-y-4">
            <div>
              <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {isBn ? 'অ্যাডমিন মডিউল' : 'Admin Modules'}
              </p>
              <nav className="space-y-1">
                {[
                  {
                    id: 'overview',
                    label: isBn ? 'ওভারভিউ ও আয়' : 'Overview',
                    icon: TrendingUp,
                    count: undefined,
                    alert: false,
                  },
                  {
                    id: 'bookings',
                    label: isBn ? 'সকল বুকিং' : 'All Bookings',
                    icon: Calendar,
                    count: adminBookings.length,
                    alert: adminBookings.some((b) => b.status === 'PENDING'),
                  },
                  {
                    id: 'commissions',
                    label: isBn ? 'কমিশন লেজার' : 'Commission Ledger',
                    icon: FileText,
                    count: commissionsData?.summary?.totalCount,
                    alert: (commissionsData?.summary?.commissionDueCash ?? 0) > 0,
                  },
                  {
                    id: 'withdrawals',
                    label: isBn ? 'উইথড্রয়াল' : 'Withdrawals',
                    icon: Smartphone,
                    count: adminWithdrawals.filter((w) => w.status === 'PENDING').length,
                    alert: adminWithdrawals.some((w) => w.status === 'PENDING'),
                  },
                  {
                    id: 'verifications',
                    label: t('tabVerifications'),
                    icon: ShieldCheck,
                    count: verifications.length,
                    alert: verifications.length > 0,
                  },
                  {
                    id: 'users',
                    label: t('tabUserDirectory'),
                    icon: Users,
                    count: users.length,
                    alert: false,
                  },
                  {
                    id: 'disputes',
                    label: t('tabDisputes'),
                    icon: ShieldAlert,
                    count: disputes.length,
                    alert: disputes.some((d) => d.status === 'OPEN'),
                  },
                  {
                    id: 'categories',
                    label: isBn ? 'ক্যাটাগরি' : 'Categories',
                    icon: Layers,
                    count: categories.length,
                    alert: false,
                  },
                  {
                    id: 'logs',
                    label: t('tabAuditLogs'),
                    icon: History,
                    count: undefined,
                    alert: false,
                  },
                ].map((mod) => {
                  const Icon = mod.icon;
                  const isActive = activeTab === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => selectTab(mod.id as AdminTab)}
                      className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${isActive
                        ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{mod.label}</span>
                      </span>
                      {mod.count !== undefined && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold leading-none shrink-0 ${isActive
                            ? 'bg-amber-500 text-slate-950 dark:bg-slate-950/20 dark:text-slate-950'
                            : 'bg-amber-500 text-slate-950'
                            }`}
                        >
                          {mod.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.08]">
              <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {isBn ? 'টুলস ও সেটিংস' : 'Tools & Portal'}
              </p>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-all flex items-center gap-2.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{isBn ? 'ছবি আপলোড করুন' : 'Upload Avatar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab('settings')}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${activeTab === 'settings'
                    ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Settings className="w-4 h-4 shrink-0" />
                    <span className="truncate">{isBn ? 'সিস্টেম সেটিংস' : 'System Settings'}</span>
                  </span>
                </button>
                <a
                  href={`http://${window.location.hostname}:8000/admin/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/20 transition-all flex items-center justify-between gap-2"
                >
                  <span>{isBn ? 'জ্যাঙ্গো অ্যাডমিন পোর্টাল' : 'Django Admin Portal'}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            </div>
          </aside>

          {/* Right Main Workspace */}
          <div className="lg:col-span-9 space-y-5 min-w-0">
            {/* Overview Module (Revenue, Earnings, Bookings & Users) */}
            {activeTab === 'overview' && analytics && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Metric 1: Total Revenue */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Total Revenue</span>
                      <TrendingUp className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                        ৳{(analytics.totalRevenue ?? analytics.gmv ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">Platform volume to date</div>
                    </div>
                  </div>

                  {/* Metric 2: Platform Earnings */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Platform Commission</span>
                      <TakaIcon size="sm" className="text-amber-500" />
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                        ৳{(analytics.platformEarnings ?? analytics.platformRevenue ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">10% commission from completed jobs</div>
                    </div>
                  </div>

                  {/* Metric 3: Total Bookings */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Total Bookings</span>
                      <CheckCircle2 className="w-4 h-4 text-blue-500" />
                    </div>
                    <div className="mt-3">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                          {analytics.totalBookings || 0}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          {analytics.completedBookings || 0} completed
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">Dispatched customer jobs</div>
                    </div>
                  </div>

                  {/* Metric 4: Registered Users */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Registered Users</span>
                      <Users className="w-4 h-4 text-purple-500" />
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                        {analytics.totalUsers || 0}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {analytics.totalCustomers || 0} customers • {analytics.totalServiceProviders ?? analytics.totalElectricians ?? 0} providers
                      </div>
                    </div>
                  </div>
                </div>

                <AdminBusinessAnalytics
                  analytics={analytics}
                  isBn={isBn}
                  isRefreshing={refreshingAnalytics}
                  onJumpTab={(tab) => selectTab(tab)}
                  onFilterChange={fetchAnalyticsScoped}
                />
              </div>
            )}

            {/* TAB: ALL BOOKINGS */}
            {activeTab === 'bookings' && (() => {
              const filteredBookings = adminBookings.filter((b) => {
                if (bookingStatusFilter !== 'ALL' && b.status !== bookingStatusFilter) return false;
                if (bookingAreaFilter.trim()) {
                  const needle = bookingAreaFilter.trim().toLowerCase();
                  const hay = `${b.addressCity || ''} ${b.addressStreet || ''}`.toLowerCase();
                  if (!hay.includes(needle)) return false;
                }
                if (bookingDateFilter.trim()) {
                  const isoDate = String(b.scheduledAt || '').slice(0, 10);
                  if (isoDate !== bookingDateFilter.trim()) return false;
                }
                if (bookingSearchQuery.trim()) {
                  const q = bookingSearchQuery.trim().toLowerCase();
                  const hay = `${b.bookingNumber || ''} ${b.customer?.name || ''} ${b.electrician?.user?.name || ''} ${b.problemDescription || ''} ${b.addressCity || ''}`.toLowerCase();
                  if (!hay.includes(q)) return false;
                }
                return true;
              });

              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08]">
                    <input
                      type="text"
                      value={bookingSearchQuery}
                      onChange={(e) => setBookingSearchQuery(e.target.value)}
                      placeholder={isBn ? 'বুকিং #, গ্রাহক বা প্রোভাইডার খুঁজুন' : 'Search #, customer, provider...'}
                      className="input-base text-xs"
                    />
                    <select
                      value={bookingStatusFilter}
                      onChange={(e) => setBookingStatusFilter(e.target.value)}
                      className="input-base text-xs"
                    >
                      <option value="ALL">{isBn ? 'সকল অবস্থা' : 'All Statuses'}</option>
                      <option value="PENDING">PENDING</option>
                      <option value="ACCEPTED">ACCEPTED</option>
                      <option value="ON_THE_WAY">ON_THE_WAY</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                    <input
                      type="text"
                      value={bookingAreaFilter}
                      onChange={(e) => setBookingAreaFilter(e.target.value)}
                      placeholder={isBn ? 'এলাকা (যেমন: Mirpur)' : 'Filter by area...'}
                      className="input-base text-xs"
                    />
                    <input
                      type="date"
                      value={bookingDateFilter}
                      onChange={(e) => setBookingDateFilter(e.target.value)}
                      className="input-base text-xs"
                    />
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                    {filteredBookings.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        {isBn ? 'কোনো বুকিং পাওয়া যায়নি।' : 'No matching bookings found.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                        {filteredBookings.map((b) => {
                          const canControl = !['COMPLETED', 'CANCELLED'].includes(b.status);
                          const selectedProId = reassignTargetMap[b.id] ?? (b.electricianId || '');
                          return (
                            <div key={b.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-slate-900 dark:text-white">#{b.bookingNumber}</span>
                                  <StatusBadge status={b.status} />
                                  {b.isEmergency && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 text-[10px] font-bold">
                                      24/7
                                    </span>
                                  )}
                                  {b.invoice?.totalAmount ? (
                                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                      ৳{Math.round(Number(b.invoice.totalAmount)).toLocaleString('en-US')} ({b.invoice.status})
                                    </span>
                                  ) : b.estimatedPrice ? (
                                    <span className="font-mono text-slate-500">Est. ৳{Math.round(Number(b.estimatedPrice))}</span>
                                  ) : null}
                                </div>
                                <p className="text-slate-600 dark:text-slate-300">
                                  <span className="font-semibold">{b.customer?.name || 'Customer'}</span>
                                  {' → '}
                                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                                    {b.electrician?.user?.name || (isBn ? 'অনির্ধারিত' : 'Unassigned')}
                                  </span>
                                  {' · '}
                                  <span>{b.addressCity || 'Dhaka'}</span>
                                  {' · '}
                                  <span>{formatBdDateTime(b.scheduledAt)}</span>
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-2xl">
                                  {b.problemDescription}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {canControl && (
                                  <>
                                    <select
                                      value={selectedProId}
                                      onChange={(e) => setReassignTargetMap((prev) => ({ ...prev, [b.id]: e.target.value }))}
                                      className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-800 dark:text-slate-200"
                                    >
                                      <option value="">{isBn ? 'প্রোভাইডার বাছুন' : 'Assign provider...'}</option>
                                      {availableProviders.map((pro) => (
                                        <option key={pro.id} value={pro.id}>
                                          {pro.name} ({pro.city})
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      disabled={!selectedProId || selectedProId === b.electricianId || bookingActionId === `reassign-${b.id}`}
                                      onClick={async () => {
                                        setBookingActionId(`reassign-${b.id}`);
                                        try {
                                          await adminService.reassignBooking(b.id, selectedProId);
                                          await fetchAdminData(false);
                                        } finally {
                                          setBookingActionId(null);
                                        }
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      {isBn ? 'পুনর্নির্ধারণ' : 'Reassign'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={bookingActionId === `cancel-${b.id}`}
                                      onClick={async () => {
                                        const reason = window.prompt(
                                          isBn ? 'বাতিল করার কারণ লিখুন:' : 'Enter admin cancellation reason:'
                                        );
                                        if (!reason || !reason.trim()) return;
                                        setBookingActionId(`cancel-${b.id}`);
                                        try {
                                          await adminService.cancelBooking(b.id, reason.trim());
                                          await fetchAdminData(false);
                                        } finally {
                                          setBookingActionId(null);
                                        }
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-[11px] font-bold cursor-pointer"
                                    >
                                      {isBn ? 'বাতিল' : 'Cancel'}
                                    </button>
                                  </>
                                )}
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

            {/* TAB 1: Verification Queue */}
            {activeTab === 'verifications' && (
              <div className="space-y-4">
                {verifications.length === 0 ? (
                  <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-sm">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Review queue is empty</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      All registered service providers and technicians are fully verified or approved.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {verifications.map((p) => (
                      <div
                        key={p.id}
                        className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20 transition-all shadow-sm space-y-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              name={p.user?.name}
                              avatarUrl={p.user?.avatarUrl}
                              className="w-12 h-12 rounded-xl text-sm"
                            />
                            <div>
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{p.user?.name}</h3>
                              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                {p.user?.email}
                              </div>
                              {p.user?.phone && (
                                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                  {p.user.phone}
                                </div>
                              )}
                            </div>
                          </div>
                          <StatusBadge status={p.verificationStatus} />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-white/[0.04] text-xs">
                          <div>
                            <div className="text-[10px] text-slate-400 uppercase font-mono">NID Number</div>
                            <div className="font-bold text-amber-600 dark:text-amber-400 mt-0.5 font-mono truncate" title={getNidNumber(p)}>
                              {getNidNumber(p)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 uppercase font-mono">Location</div>
                            <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{p.city}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 uppercase font-mono">Experience</div>
                            <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 font-mono">{p.experienceYears} Years</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 uppercase font-mono">Base Rate</div>
                            <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 font-mono">৳{p.hourlyRate}/hr</div>
                          </div>
                        </div>

                        {p.skills && p.skills.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {p.skills.map((s, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-white/[0.06]"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between">
                          <span className="text-[11px] font-mono text-slate-400">
                            Profile ID: #{p.id.slice(0, 8)}
                          </span>
                          <button
                            onClick={() => setSelectedProfile(p)}
                            className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors inline-flex items-center gap-1.5 shadow-sm"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Inspect & Review</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: User Access Directory */}
            {activeTab === 'users' && (() => {
              const getDirectoryStatus = (u: User) => {
                if (!u.isActive) {
                  return {
                    label: 'SUSPENDED',
                    badgeCls: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20',
                  };
                }
                if (u.role === 'SERVICE_PROVIDER' && u.isOnline === false) {
                  return {
                    label: 'INACTIVE',
                    badgeCls: 'bg-slate-200/80 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 border border-slate-300/70 dark:border-white/10',
                  };
                }
                return {
                  label: 'ACTIVE',
                  badgeCls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20',
                };
              };
              return (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3">
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="relative w-full sm:w-72">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Search user, email or phone..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-sm overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-mono text-[11px] uppercase tracking-wider">
                        <tr>
                          <th className="py-3 px-4">User</th>
                          <th className="py-3 px-4">
                            <button
                              ref={roleBtnRef}
                              type="button"
                              onClick={toggleRoleMenu}
                              aria-haspopup="listbox"
                              aria-expanded={Boolean(roleMenuPos)}
                              aria-label={isBn ? 'রোল ফিল্টার' : 'Filter by role'}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 -mx-2 -my-1 font-mono text-[11px] uppercase tracking-wider transition-colors cursor-pointer ${roleFilter !== 'ALL'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                              <span>{roleButtonLabel}</span>
                              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${roleMenuPos ? 'rotate-180' : ''}`} />
                            </button>
                            {roleMenuPos && (
                              <div
                                ref={roleMenuRef}
                                role="listbox"
                                aria-label={isBn ? 'রোল নির্বাচন করুন' : 'Select role'}
                                style={{ top: roleMenuPos.top, left: roleMenuPos.left }}
                                className="fixed z-50 min-w-[205px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-xl py-1 font-sans normal-case tracking-normal"
                              >
                                {ROLE_OPTIONS.map((opt) => {
                                  const isSelected = roleFilter === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      role="option"
                                      aria-selected={isSelected}
                                      onClick={() => {
                                        setRoleFilter((prev) => (prev === opt.value ? 'ALL' : opt.value));
                                        setRoleMenuPos(null);
                                      }}
                                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-4 transition-colors cursor-pointer ${isSelected
                                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold'
                                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 font-medium'
                                        }`}
                                    >
                                      <span>{isBn ? opt.bn : opt.en}</span>
                                      <span className="inline-flex items-center gap-1.5 shrink-0">
                                        {isSelected && (
                                          <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                        )}
                                        <span
                                          className={`min-w-[24px] px-1.5 py-0.5 rounded-full text-center text-[11px] font-semibold tabular-nums ${isSelected
                                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                            }`}
                                        >
                                          {roleCounts[opt.value]}
                                        </span>
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </th>
                          <th className="py-3 px-4">Access Status</th>
                          <th className="py-3 px-4">Registration Date</th>
                          <th className="py-3 px-4 text-right">Access Controls</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                        {filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-slate-400">
                              <span>
                                {searchQuery
                                  ? `No users matching "${searchQuery}"`
                                  : 'No users found for the selected role'}
                              </span>
                              {(roleFilter !== 'ALL' || searchQuery) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRoleFilter('ALL');
                                    setSearchQuery('');
                                  }}
                                  className="ml-2 text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                                >
                                  {isBn ? 'ফিল্টার রিসেট করুন' : 'Reset filter'}
                                </button>
                              )}
                            </td>
                          </tr>
                        ) : (
                          filteredUsers.map((u) => (
                            <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/20 transition-colors">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3">
                                  <UserAvatar
                                    name={u.name}
                                    avatarUrl={u.avatarUrl}
                                    className="w-8 h-8 rounded-full text-xs"
                                  />
                                  <div>
                                    <div className="font-semibold text-slate-900 dark:text-white">{u.name}</div>
                                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{u.email}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${u.role === 'ADMIN'
                                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
                                    : u.role === 'SERVICE_PROVIDER'
                                      ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10'
                                    }`}
                                >
                                  {u.role === 'SERVICE_PROVIDER' ? 'SERVICE PROVIDER' : u.role}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                {(() => {
                                  const st = getDirectoryStatus(u);
                                  return (
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold inline-flex items-center gap-1.5 ${st.badgeCls}`}
                                    >
                                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                      {st.label}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400">
                                {formatBdDate(u.createdAt)}
                              </td>
                              <td className="py-3 px-4 text-right">
                                {u.role !== 'ADMIN' && (
                                  <button
                                    onClick={() => handleToggleUserStatus(u.id, u.isActive)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${u.isActive
                                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 border border-rose-500/20'
                                      : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/20'
                                      }`}
                                  >
                                    {u.isActive ? 'Suspend Access' : 'Reactivate'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {/* TAB 3: Disputes Desk */}
            {activeTab === 'disputes' && (
              <div className="space-y-4">
                {disputes.length === 0 ? (
                  <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-sm">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Zero open disputes</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      All customer bookings are proceeding without formal grievances.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {disputes.map((d) => (
                      <div
                        key={d.id}
                        className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-sm space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                            <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                              Dispute Case #{d.id.slice(0, 8)} • Order #{d.booking?.bookingNumber || 'N/A'}
                            </span>
                          </div>
                          <StatusBadge status={d.status} />
                        </div>

                        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-800 dark:text-rose-300">
                          <strong className="block text-[11px] font-mono uppercase tracking-wider mb-1">
                            Complainant Claim:
                          </strong>
                          {d.reason}
                        </div>

                        {Array.isArray(d.evidencePhotos) && d.evidencePhotos.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {d.evidencePhotos.map((url: string, idx: number) => (
                              <a
                                key={`${url}-${idx}`}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
                              >
                                Proof #{idx + 1}
                              </a>
                            ))}
                          </div>
                        )}

                        {d.resolution && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-slate-300">
                            <strong className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">
                              Resolution Recorded:
                            </strong>
                            {d.resolution}
                          </div>
                        )}

                        {d.status === 'OPEN' && (
                          <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                            <button
                              onClick={() => handleResolveDispute(d.id, 'REJECTED')}
                              className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 transition-colors"
                            >
                              Dismiss Claim
                            </button>
                            <button
                              onClick={() => handleResolveDispute(d.id, 'RESOLVED')}
                              className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors shadow-sm"
                            >
                              Resolve & Authorize Refund
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: Security Audit Trail */}
            {activeTab === 'logs' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-sm p-3 max-h-[500px] overflow-y-auto space-y-2 font-mono">
                  {auditLogs.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400">No audit events recorded yet.</div>
                  ) : (
                    auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/60 dark:border-white/[0.04] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                              {log.action}
                            </span>
                            <span className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">
                              Target: {log.entityType} ({log.entityId ? log.entityId.slice(0, 8) : 'N/A'})
                            </span>
                          </div>
                          {log.details && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {typeof log.details === 'string' ? log.details : JSON.stringify(log.details)}
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatBdDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB: CATEGORIES MANAGEMENT */}
            {activeTab === 'categories' && (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newCatName.trim()) return;
                    setSavingCat(true);
                    try {
                      await adminService.createCategory({ name: newCatName.trim(), description: newCatDesc.trim() });
                      setNewCatName('');
                      setNewCatDesc('');
                      fetchAdminData(false);
                    } finally {
                      setSavingCat(false);
                    }
                  }}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row gap-2.5"
                >
                  <input
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder={isBn ? 'ক্যাটাগরির নাম (যেমন: Solar Panel Repair)' : 'Category name (e.g. Solar Panel Repair)'}
                    className="flex-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder={isBn ? 'সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)' : 'Short description (optional)'}
                    className="flex-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <button type="submit" disabled={savingCat} className="btn-primary !py-2 !px-4 text-xs shrink-0">
                    <Plus className="w-3.5 h-3.5" />
                    <span>{savingCat ? 'Adding...' : 'Add Category'}</span>
                  </button>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{cat.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          /{cat.slug} {cat.description ? `• ${cat.description}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminService.toggleCategory(cat.id, !cat.isActive);
                          fetchAdminData(false);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer shrink-0 ${cat.isActive
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                          }`}
                      >
                        {cat.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB: WITHDRAWALS */}
            {activeTab === 'withdrawals' && (() => {
              const pendingWithdrawals = adminWithdrawals.filter((w) => w.status === 'PENDING');
              return (
                <div className="space-y-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isBn
                      ? `অপেক্ষমাণ: ${pendingWithdrawals.length} · মোট রেকর্ড: ${adminWithdrawals.length}`
                      : `Pending Approval: ${pendingWithdrawals.length} · Total Requests: ${adminWithdrawals.length}`}
                  </p>

                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                    {adminWithdrawals.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        {isBn ? 'কোনো উইথড্রয়াল রিকোয়েস্ট পাওয়া যায়নি।' : 'No withdrawal requests found yet.'}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-white/[0.08] text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              <th className="py-3 px-4">{isBn ? 'প্রোভাইডার' : 'Provider'}</th>
                              <th className="py-3 px-4 text-right">{isBn ? 'পরিমাণ' : 'Amount'}</th>
                              <th className="py-3 px-4">{isBn ? 'মাধ্যম' : 'Method'}</th>
                              <th className="py-3 px-4">{isBn ? 'নম্বর' : 'Number'}</th>
                              <th className="py-3 px-4">{isBn ? 'তারিখ' : 'Date'}</th>
                              <th className="py-3 px-4">{isBn ? 'স্ট্যাটাস' : 'Status'}</th>
                              <th className="py-3 px-4 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05] text-xs">
                            {adminWithdrawals.map((w) => (
                              <tr key={w.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-slate-900 dark:text-white">{w.providerName || 'Provider'}</div>
                                  <div className="text-[11px] font-mono text-slate-400">#{w.referenceCode}</div>
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                                  ৳{Number(w.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  {Number(w.nettedDueAmount || 0) > 0 && (
                                    <div className="text-[10px] font-normal text-blue-600 dark:text-blue-400">
                                      +{isBn ? 'ডিউ' : 'Due'}: ৳{Number(w.nettedDueAmount).toLocaleString('en-US')}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-medium">
                                  {w.methodLabel || w.method}
                                </td>
                                <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                                  {w.accountNumber || w.maskedAccount}
                                </td>
                                <td className="py-3 px-4 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {formatNotificationDate(w.createdAt, language)}
                                </td>
                                <td className="py-3 px-4">
                                  <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${w.status === 'PENDING'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : w.status === 'FAILED'
                                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    }`}>
                                    {w.status === 'PENDING'
                                      ? (isBn ? 'অনুমোদন বাকি' : 'PENDING')
                                      : w.status === 'FAILED'
                                        ? (isBn ? 'বাতিল' : 'REJECTED')
                                        : (isBn ? 'সম্পন্ন' : 'PAID')}
                                  </span>
                                  {w.payoutTransactionId && (
                                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                                      TrxID: {w.payoutTransactionId}
                                    </div>
                                  )}
                                  {w.status === 'FAILED' && w.reviewNote && (
                                    <div className="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5">
                                      {w.reviewNote}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right">
                                  {w.status === 'PENDING' ? (
                                    <div className="inline-flex items-center gap-1.5 justify-end">
                                      <button
                                        type="button"
                                        disabled={reviewingWithdrawalId === w.id}
                                        onClick={() => {
                                          setWithdrawalModal({ item: w, mode: 'APPROVE' });
                                          setWithdrawalModalInput('');
                                          setWithdrawalModalError(null);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                                      >
                                        {isBn ? 'অনুমোদন' : 'Approve'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={reviewingWithdrawalId === w.id}
                                        onClick={() => {
                                          setWithdrawalModal({ item: w, mode: 'REJECT' });
                                          setWithdrawalModalInput('');
                                          setWithdrawalModalError(null);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 text-[11px] font-bold cursor-pointer"
                                      >
                                        {isBn ? 'প্রত্যাখ্যান' : 'Reject'}
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* TAB: COMMISSION LEDGER */}
            {activeTab === 'commissions' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-500/30">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'মোট সংগৃহীত কমিশন (অনলাইন + নগদ পরিশোধিত)' : 'Total Commission Collected (Online + Cash Paid)'}
                    </p>
                    <p className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                      ৳{Number(commissionsData?.summary?.totalCommissionEarned ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {isBn
                        ? `অনলাইন ৳${Math.round(Number(commissionsData?.onlineCommission ?? commissionsData?.summary?.deductedCommission ?? 0)).toLocaleString('en-US')} + নগদ পরিশোধিত ৳${Math.round(Number(commissionsData?.summary?.paidCommission ?? 0)).toLocaleString('en-US')}`
                        : `Online ৳${Math.round(Number(commissionsData?.onlineCommission ?? commissionsData?.summary?.deductedCommission ?? 0)).toLocaleString('en-US')} + Cash Paid ৳${Math.round(Number(commissionsData?.summary?.paidCommission ?? 0)).toLocaleString('en-US')}`}
                    </p>
                  </div>
                  <div className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border ${(commissionsData?.summary?.commissionDueCash ?? 0) > 0 ? 'border-rose-500/40' : 'border-slate-200/80 dark:border-white/[0.08]'}`}>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'নগদ কমিশন বকেয়া' : 'Cash Commission Due'}
                    </p>
                    <p className={`text-2xl font-bold font-mono mt-1 tabular-nums ${(commissionsData?.summary?.commissionDueCash ?? 0) > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-200'}`}>
                      ৳{Number(commissionsData?.summary?.commissionDueCash ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isBn
                        ? `অপরিশোধিত নগদ বকেয়া · স্থগিত: ${commissionsData?.summary?.suspendedProvidersCount ?? 0}`
                        : `Unpaid cash due · Suspended: ${commissionsData?.summary?.suspendedProvidersCount ?? 0}`}
                    </p>
                  </div>
                </div>

                {/* Pending Cash Confirmations (customer paid cash, awaiting provider receipt) */}
                {(commissionsData?.pendingCashPayments || []).length > 0 && (
                  <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-500/[0.06] border border-amber-500/35 overflow-hidden">
                    <div className="px-4 py-3 border-b border-amber-500/20 flex items-center justify-between">
                      <h3 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        {isBn
                          ? `অপেক্ষমাণ নগদ পেমেন্ট (${commissionsData.pendingCashPayments.length})`
                          : `Pending Cash Confirmations (${commissionsData.pendingCashPayments.length})`}
                      </h3>
                      <span className="text-[11px] text-amber-700 dark:text-amber-300">
                        {isBn ? 'প্রোভাইডার নগদ প্রাপ্তি নিশ্চিত করার অপেক্ষায়' : 'Awaiting provider cash acknowledgement'}
                      </span>
                    </div>
                    <div className="divide-y divide-amber-500/15">
                      {commissionsData.pendingCashPayments.map((cp: any) => (
                        <div key={cp.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">#{cp.bookingNumber}</span>
                            <span className="text-slate-600 dark:text-slate-300 ml-2">
                              {cp.customerName} → {cp.providerName}
                            </span>
                            <span className="text-[11px] text-amber-700 dark:text-amber-300 ml-2">
                              ({cp.waitingMinutes}m waiting)
                            </span>
                          </div>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            ৳{Number(cp.amount || 0).toLocaleString('en-US')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {isBn ? 'কাজ অনুযায়ী কমিশন রেকর্ড' : 'Per-Job Commission Records'}
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {(() => {
                        const n = (commissionsData?.records || []).length;
                        return `${n} ${isBn ? 'টি রেকর্ড' : n === 1 ? 'record' : 'records'}`;
                      })()}
                    </span>
                  </div>
                  {(!commissionsData?.records || commissionsData.records.length === 0) ? (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'এখনো কোনো কমিশন রেকর্ড পাওয়া যায়নি।' : 'No commission records found yet.'}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.08]">
                          <tr>
                            <th className="py-2.5 px-3 font-semibold">{isBn ? 'কাজ #' : 'Job ID'}</th>
                            <th className="py-2.5 px-3 font-semibold">{isBn ? 'প্রোভাইডার' : 'Provider'}</th>
                            <th className="py-2.5 px-3 font-semibold">{isBn ? 'গ্রাহক' : 'Customer'}</th>
                            <th className="py-2.5 px-3 font-semibold text-right">{isBn ? 'কোট / মোট' : 'Quote / Gross'}</th>
                            <th className="py-2.5 px-3 font-semibold text-center">{isBn ? 'হার' : 'Rate'}</th>
                            <th className="py-2.5 px-3 font-semibold text-right">{isBn ? 'কমিশন' : 'Commission'}</th>
                            <th className="py-2.5 px-3 font-semibold">{isBn ? 'মাধ্যম' : 'Method'}</th>
                            <th className="py-2.5 px-3 font-semibold">{isBn ? 'তারিখ ও সময়' : 'Date/Time'}</th>
                            <th className="py-2.5 px-3 font-semibold">{isBn ? 'অবস্থা' : 'Status'}</th>
                            <th className="py-2.5 px-3 font-semibold text-right">{isBn ? 'কার্যক্রম' : 'Action'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {commissionsData.records.map((rec: any) => {
                            const isPaidRec = Boolean(rec.isPaid || rec.displayStatus === 'PAID');
                            const statusCls =
                              rec.status === 'DEDUCTED' || isPaidRec
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                : rec.status === 'DUE'
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                  : rec.status === 'WAIVED'
                                    ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25'
                                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25';
                            const methodUpper = String(rec.paymentMethod || '').toUpperCase();
                            const methodChannel =
                              methodUpper === 'COD' || methodUpper === 'CASH'
                                ? (isBn ? 'নগদ' : 'Cash')
                                : (isBn ? 'অনলাইন' : 'Online');
                            const statusText = rec.status === 'DEDUCTED'
                              ? (isBn ? 'কর্তনকৃত' : 'Deducted')
                              : isPaidRec
                                ? (isBn ? 'পরিশোধিত' : 'Paid')
                                : rec.status === 'DUE'
                                  ? (isBn ? 'বকেয়া' : 'Due')
                                  : rec.status === 'WAIVED'
                                    ? (isBn ? 'মওকুফ' : 'Waived')
                                    : (isBn ? 'রিভার্সড' : 'Reversed');
                            return (
                              <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                  #{rec.bookingNumber || String(rec.bookingId).slice(0, 8)}
                                  {rec.isLegacy && (
                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-sans font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                      {isBn ? 'পূর্ববর্তী ফি মডেল' : 'Legacy fee model'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200">{rec.providerName}</td>
                                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{rec.customerName}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                                  ৳{Math.round(Number(rec.grossAmount || 0)).toLocaleString('en-US')}
                                  {Number(rec.partsCost || 0) > 0 && (
                                    <div className="text-[10px] font-sans text-slate-400 font-normal">
                                      {`${isBn ? 'শ্রম' : 'Labor'} ৳${Math.round(Number(rec.laborCost || 0)).toLocaleString('en-US')} + ${isBn ? 'পার্টস' : 'Parts'} ৳${Math.round(Number(rec.partsCost || 0)).toLocaleString('en-US')}`}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-center text-slate-500">
                                  {Math.round(Number(rec.commissionRate || 0.1) * 100)}%
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                                  {rec.status === 'REVERSED' ? (
                                    <span className="line-through text-slate-400">৳{Math.round(Number(rec.commissionAmount || 0)).toLocaleString('en-US')}</span>
                                  ) : (
                                    <span>
                                      {rec.status === 'DEDUCTED' || isPaidRec ? '+' : ''}৳{Math.round(Number(rec.commissionAmount || 0)).toLocaleString('en-US')}
                                    </span>
                                  )}
                                  {rec.status === 'DUE' && Number(rec.paidAmount || 0) > 0 && (
                                    <span className="block text-[10px] font-normal text-slate-400">
                                      {isBn ? 'বকেয়া' : 'Due'} ৳{Math.round(Number(rec.remainingDue ?? 0)).toLocaleString('en-US')}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  <span className="font-medium">{methodChannel}</span>
                                  <span className="text-[10px] text-slate-400 ml-1">({methodUpper || '—'})</span>
                                </td>
                                <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {formatNotificationDate(rec.createdAt, language)}
                                  {isPaidRec && rec.paidAt && (
                                    <span className="block text-[10px] text-emerald-600 dark:text-emerald-400">
                                      {isBn ? 'পরিশোধিত:' : 'Paid:'} {formatNotificationDate(rec.paidAt, language)}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusCls}`}>
                                    {statusText}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {rec.status === 'DUE' ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={payingCommissionId === rec.id}
                                        onClick={async () => {
                                          setPayingCommissionId(rec.id);
                                          try {
                                            await adminService.markCommissionPaid(rec.id);
                                            await fetchAdminData(false);
                                          } finally {
                                            setPayingCommissionId(null);
                                          }
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                      >
                                        {payingCommissionId === rec.id
                                          ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...')
                                          : (isBn ? 'পরিশোধিত' : 'Mark Paid')}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={payingCommissionId === `waive-row-${rec.id}`}
                                        onClick={async () => {
                                          const reason = window.prompt(
                                            isBn ? 'এই কমিশন মওকুফ করার প্রয়োজনীয় অডিট কারণ লিখুন:' : 'Enter required audit reason to waive this commission row:'
                                          );
                                          if (!reason || !reason.trim()) return;
                                          setPayingCommissionId(`waive-row-${rec.id}`);
                                          try {
                                            await adminService.waiveCommission(rec.id, reason.trim());
                                            await fetchAdminData(false);
                                          } finally {
                                            setPayingCommissionId(null);
                                          }
                                        }}
                                        className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                      >
                                        {isBn ? 'মওকুফ' : 'Waive'}
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">{rec.paymentRef || methodUpper || '—'}</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: SYSTEM SETTINGS */}
            {activeTab === 'settings' && (
              <div className="space-y-4">
                {systemSettingsNotice && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {systemSettingsNotice}
                  </div>
                )}
                {systemSettingsError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {systemSettingsError}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSystemSettingsNotice(null);
                    setSystemSettingsError(null);
                    const {
                      commissionPercentage,
                      minOnlineWithdraw,
                      dailyMaxOnlineWithdraw,
                      commissionDueLimit,
                      dueGraceHours,
                    } = systemSettingsForm;
                    if (commissionPercentage < 0 || commissionPercentage > 100) {
                      setSystemSettingsError(isBn ? 'কমিশন শতাংশ ০ থেকে ১০০-এর মধ্যে হতে হবে।' : 'Commission percentage must be between 0 and 100.');
                      return;
                    }
                    if (minOnlineWithdraw < 0 || dailyMaxOnlineWithdraw < 0 || commissionDueLimit < 0 || dueGraceHours < 0) {
                      setSystemSettingsError(isBn ? 'কোনো মান ঋণাত্মক হতে পারবে না।' : 'Numeric rule values cannot be negative.');
                      return;
                    }
                    if (dailyMaxOnlineWithdraw > 0 && minOnlineWithdraw > dailyMaxOnlineWithdraw) {
                      setSystemSettingsError(isBn ? 'সর্বনিম্ন উইথড্র দৈনিক সর্বোচ্চের চেয়ে বেশি হতে পারবে না।' : 'Minimum online withdraw cannot exceed daily maximum.');
                      return;
                    }
                    setSavingSystemSettings(true);
                    try {
                      const updated = await adminService.updateSystemSettings(systemSettingsForm);
                      setSystemSettingsForm(updated);
                      systemSettingsInitializedRef.current = true;
                      setSystemSettingsNotice(
                        isBn ? 'সিস্টেম সেটিংস সফলভাবে সংরক্ষণ করা হয়েছে।' : 'System settings saved successfully.'
                      );
                      await fetchAdminData(false);
                    } catch (err: any) {
                      setSystemSettingsError(
                        err?.response?.data?.error?.message ||
                        (isBn ? 'সেটিংস সংরক্ষণ করা যায়নি।' : 'Failed to save system settings.')
                      );
                    } finally {
                      setSavingSystemSettings(false);
                    }
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* 1. Commission Rate */}
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] space-y-2">
                      <label htmlFor="sys-commission-pct" className="block text-xs font-bold text-slate-900 dark:text-white">
                        {isBn ? '১. প্ল্যাটফর্ম কমিশন (%)' : '1. Commission Percentage (%)'}
                      </label>
                      <input
                        id="sys-commission-pct"
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        value={systemSettingsForm.commissionPercentage}
                        onChange={(e) => {
                          setSystemSettingsForm((prev) => ({ ...prev, commissionPercentage: Number(e.target.value) }));
                          setSystemSettingsNotice(null);
                          setSystemSettingsError(null);
                        }}
                        className="input-base w-full font-mono text-xs"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isBn ? 'ডিফল্ট ১০% (যন্ত্রাংশের খরচে ০%)' : 'Default 10% on labor/service (0% on parts)'}
                      </p>
                    </div>

                    {/* 4. Commission Due Limit & Grace Hours */}
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                      <div>
                        <label htmlFor="sys-due-limit" className="block text-xs font-bold text-slate-900 dark:text-white mb-1">
                          {isBn ? '৪. কমিশন ডিউ সীমা (৳)' : '4. Commission Due Limit (৳)'}
                        </label>
                        <input
                          id="sys-due-limit"
                          type="number"
                          min={0}
                          step="any"
                          value={systemSettingsForm.commissionDueLimit}
                          onChange={(e) => {
                            setSystemSettingsForm((prev) => ({ ...prev, commissionDueLimit: Number(e.target.value) }));
                            setSystemSettingsNotice(null);
                            setSystemSettingsError(null);
                          }}
                          className="input-base w-full font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="sys-grace-hours" className="block text-xs font-bold text-slate-900 dark:text-white mb-1">
                          {isBn ? 'গ্রেস সময়সীমা (ঘণ্টা)' : 'Due Grace Hours'}
                        </label>
                        <input
                          id="sys-grace-hours"
                          type="number"
                          min={0}
                          step="any"
                          value={systemSettingsForm.dueGraceHours}
                          onChange={(e) => {
                            setSystemSettingsForm((prev) => ({ ...prev, dueGraceHours: Number(e.target.value) }));
                            setSystemSettingsNotice(null);
                            setSystemSettingsError(null);
                          }}
                          className="input-base w-full font-mono text-xs"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          {isBn ? 'ডিফল্ট ৳৫০০ ও ১৬৮ ঘণ্টা (৭ দিন)' : 'Default ৳500 due limit and 168 grace hours (7 days)'}
                        </p>
                      </div>
                    </div>

                    {/* 2. Online Withdraw Min & Daily Max */}
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                      <div>
                        <label htmlFor="sys-min-withdraw" className="block text-xs font-bold text-slate-900 dark:text-white mb-1">
                          {isBn ? '২. অনলাইন উইথড্র সর্বনিম্ন (৳)' : '2. Online Withdraw Minimum (৳)'}
                        </label>
                        <input
                          id="sys-min-withdraw"
                          type="number"
                          min={0}
                          step="any"
                          value={systemSettingsForm.minOnlineWithdraw}
                          onChange={(e) => {
                            setSystemSettingsForm((prev) => ({ ...prev, minOnlineWithdraw: Number(e.target.value) }));
                            setSystemSettingsNotice(null);
                            setSystemSettingsError(null);
                          }}
                          className="input-base w-full font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="sys-daily-max-withdraw" className="block text-xs font-bold text-slate-900 dark:text-white mb-1">
                          {isBn ? 'দৈনিক সর্বোচ্চ অনলাইন উইথড্র (৳)' : 'Daily Maximum Online Withdraw (৳)'}
                        </label>
                        <input
                          id="sys-daily-max-withdraw"
                          type="number"
                          min={0}
                          step="any"
                          value={systemSettingsForm.dailyMaxOnlineWithdraw}
                          onChange={(e) => {
                            setSystemSettingsForm((prev) => ({ ...prev, dailyMaxOnlineWithdraw: Number(e.target.value) }));
                            setSystemSettingsNotice(null);
                            setSystemSettingsError(null);
                          }}
                          className="input-base w-full font-mono text-xs"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          {isBn ? 'ডিফল্ট সর্বনিম্ন ৳০, দৈনিক সর্বোচ্চ ৳৫,০০০ (Pending + Paid)' : 'Default minimum ৳0, daily max ৳5,000 (pending + paid combined)'}
                        </p>
                      </div>
                    </div>

                    {/* 3. Block New Request While Pending Toggle */}
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] flex flex-col justify-between gap-3">
                      <span className="block text-xs font-bold text-slate-900 dark:text-white">
                        {isBn ? '৩. পেন্ডিং উইথড্র লক' : '3. Block New Request While Pending'}
                      </span>

                      <label className="inline-flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/[0.08] cursor-pointer">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {systemSettingsForm.blockMultiplePendingWithdrawals
                            ? (isBn ? 'চালু (ON — ১টি পেন্ডিং হলে ব্লক)' : 'ON — Block while 1 pending')
                            : (isBn ? 'বন্ধ (OFF — একাধিক পেন্ডিং অনুমোদিত)' : 'OFF — Allow multiple pending')}
                        </span>
                        <input
                          id="sys-block-pending"
                          type="checkbox"
                          checked={Boolean(systemSettingsForm.blockMultiplePendingWithdrawals)}
                          onChange={(e) => {
                            setSystemSettingsForm((prev) => ({ ...prev, blockMultiplePendingWithdrawals: e.target.checked }));
                            setSystemSettingsNotice(null);
                            setSystemSettingsError(null);
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      disabled={savingSystemSettings}
                      onClick={() => {
                        setSystemSettingsForm(DEFAULT_SYSTEM_SETTINGS);
                        setSystemSettingsNotice(null);
                        setSystemSettingsError(null);
                      }}
                      className="btn-secondary !py-2 !px-4 text-xs cursor-pointer"
                    >
                      {isBn ? 'ডিফল্ট রিসেট' : 'Reset to Defaults'}
                    </button>

                    <button
                      type="submit"
                      disabled={savingSystemSettings}
                      className="btn-primary !py-2.5 !px-6 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingSystemSettings
                        ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving Settings...')
                        : (isBn ? 'সেটিংস সংরক্ষণ করুন' : 'Save Settings')}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* Verification Inspection Drawer / Modal */}
        {selectedProfile && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-4">
            <div className="relative my-auto w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-2xl p-6 space-y-4 animate-in fade-in text-slate-900 dark:text-slate-100">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/[0.08]">
                <div>
                  <h3 className="text-sm font-bold font-mono uppercase text-slate-900 dark:text-white">
                    Specialist Credential Inspection
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Applicant: {selectedProfile.user?.name}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedProfile(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Verified Documents Checklist */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-2.5 text-xs">
                <span className="text-[11px] font-mono uppercase text-slate-500 font-bold block">
                  Mandatory Governance Verification Artifacts
                </span>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-200/80 dark:border-white/[0.06]">
                  <span className="font-medium text-slate-700 dark:text-slate-300">National ID (NID) Number</span>
                  <span className="text-amber-600 dark:text-amber-400 font-mono font-bold select-all">
                    {getNidNumber(selectedProfile)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-200/80 dark:border-white/[0.06]">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Trade License / Certification (Electrical, Plumbing, HVAC, Carpentry)</span>
                  <span className="text-slate-800 dark:text-slate-200 font-mono font-semibold">
                    {getTradeLicenseNumber(selectedProfile)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Operational Territory</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{selectedProfile.city}</span>
                </div>

                {Array.isArray(selectedProfile.documents) && selectedProfile.documents.some((d) => Boolean(d.documentUrl)) && (
                  <div className="pt-2 border-t border-slate-200/80 dark:border-white/[0.06] space-y-2">
                    <span className="text-[10px] font-mono uppercase text-slate-500 font-bold block">
                      Uploaded KYC Photos & Documents
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {selectedProfile.documents
                        .filter((d) => Boolean(d.documentUrl))
                        .map((doc) => (
                          <a
                            key={doc.id}
                            href={doc.documentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:border-amber-500 transition-colors flex flex-col items-center gap-1 text-center"
                          >
                            <img
                              src={doc.documentUrl}
                              alt={doc.adminNotes || doc.documentType}
                              className="w-full h-16 object-cover rounded-lg"
                            />
                            <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 truncate w-full">
                              {doc.adminNotes || doc.documentType}
                            </span>
                          </a>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
                  Rejection Reason (if denying admission)
                </label>
                <input
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Expired electrical license certificate or blurry NID scan"
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setSelectedProfile(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={processingAction}
                  onClick={() => handleReviewVerification('REJECTED')}
                  className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-500 transition-colors"
                >
                  Deny Application
                </button>
                <button
                  type="button"
                  disabled={processingAction}
                  onClick={() => handleReviewVerification('APPROVED')}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400 transition-colors shadow-sm"
                >
                  Approve Specialist
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal to preview admin avatar */}
        {showAvatarPreview && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setShowAvatarPreview(false)}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 border border-slate-200 dark:border-white/10 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {user?.name || 'Administrator'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {user?.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAvatarPreview(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex justify-center">
                <UserAvatar
                  name={user?.name || 'Administrator'}
                  avatarUrl={user?.avatarUrl}
                  className="w-64 h-64 sm:w-72 sm:h-72 rounded-2xl text-4xl shadow-md ring-1 ring-slate-200 dark:ring-white/10"
                />
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowAvatarPreview(false);
                    fileInputRef.current?.click();
                  }}
                  className="btn-secondary w-full !py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isBn ? 'নতুন ছবি আপলোড' : 'Upload Photo'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal for approving (with TrxID) or rejecting (with reason) a provider withdrawal */}
        {withdrawalModal && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="withdrawal-review-modal-title"
            onClick={() => {
              if (!reviewingWithdrawalId) setWithdrawalModal(null);
            }}
          >
            <form
              className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-5 sm:p-6 border border-slate-200 dark:border-white/10 shadow-2xl space-y-4 text-slate-900 dark:text-slate-100"
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                const target = withdrawalModal.item;
                const cleanInput = withdrawalModalInput.trim();
                if (withdrawalModal.mode === 'APPROVE' && !cleanInput) {
                  setWithdrawalModalError(
                    isBn ? 'অনুমোদনের জন্য Payout TrxID লিখুন।' : 'Please enter the Payout TrxID to approve.'
                  );
                  return;
                }
                if (withdrawalModal.mode === 'REJECT' && !cleanInput) {
                  setWithdrawalModalError(
                    isBn ? 'বাতিলের কারণ লিখুন।' : 'Please enter a rejection reason.'
                  );
                  return;
                }
                setReviewingWithdrawalId(target.id);
                setWithdrawalModalError(null);
                try {
                  if (withdrawalModal.mode === 'APPROVE') {
                    await adminService.reviewWithdrawal(target.id, 'APPROVE', undefined, cleanInput);
                  } else {
                    await adminService.reviewWithdrawal(target.id, 'REJECT', cleanInput);
                  }
                  setWithdrawalModal(null);
                  setWithdrawalModalInput('');
                  await fetchAdminData(false);
                } catch (err: any) {
                  setWithdrawalModalError(
                    err?.response?.data?.error?.message ||
                    (isBn ? 'রিকোয়েস্ট প্রসেস করা যায়নি। আবার চেষ্টা করুন।' : 'Could not update withdrawal request. Please try again.')
                  );
                } finally {
                  setReviewingWithdrawalId(null);
                }
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 id="withdrawal-review-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                    {withdrawalModal.mode === 'APPROVE'
                      ? (isBn ? 'উইথড্র অনুমোদন ও TrxID দিন' : 'Approve Withdrawal & Enter TrxID')
                      : (isBn ? 'উইথড্র রিকোয়েস্ট বাতিল করুন' : 'Reject Withdrawal Request')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    #{withdrawalModal.item.referenceCode} · {withdrawalModal.item.providerName} · ৳{Number(withdrawalModal.item.amount || 0).toLocaleString('en-US')} ({withdrawalModal.item.methodLabel || withdrawalModal.item.method} {withdrawalModal.item.accountNumber || withdrawalModal.item.maskedAccount})
                  </p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(reviewingWithdrawalId)}
                  onClick={() => setWithdrawalModal(null)}
                  aria-label="Close"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {withdrawalModalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {withdrawalModalError}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="withdrawal-review-input" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {withdrawalModal.mode === 'APPROVE'
                    ? (isBn ? 'Payout TrxID (বিকাশ / নগদ / রকেট)' : 'Payout TrxID (bKash / Nagad / Rocket)')
                    : (isBn ? 'বাতিলের কারণ' : 'Rejection Reason')}
                </label>
                {withdrawalModal.mode === 'APPROVE' ? (
                  <input
                    id="withdrawal-review-input"
                    type="text"
                    autoFocus
                    value={withdrawalModalInput}
                    onChange={(e) => {
                      setWithdrawalModalInput(e.target.value);
                      if (withdrawalModalError) setWithdrawalModalError(null);
                    }}
                    placeholder={isBn ? 'যেমন: BKX98451234' : 'e.g. BKX98451234'}
                    className="input-base w-full font-mono text-xs"
                  />
                ) : (
                  <textarea
                    id="withdrawal-review-input"
                    rows={3}
                    autoFocus
                    value={withdrawalModalInput}
                    onChange={(e) => {
                      setWithdrawalModalInput(e.target.value);
                      if (withdrawalModalError) setWithdrawalModalError(null);
                    }}
                    placeholder={isBn ? 'বাতিলের কারণ লিখুন (যেমন: ভুল নম্বর)...' : 'Enter reason (e.g. invalid mobile banking number)...'}
                    className="input-base w-full text-xs"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={Boolean(reviewingWithdrawalId)}
                  onClick={() => setWithdrawalModal(null)}
                  className="btn-secondary !py-2 !px-4 text-xs cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={Boolean(reviewingWithdrawalId)}
                  className={`!py-2 !px-4 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50 ${withdrawalModal.mode === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                    }`}
                >
                  {reviewingWithdrawalId
                    ? (isBn ? 'প্রক্রিয়াধীন...' : 'Submitting...')
                    : withdrawalModal.mode === 'APPROVE'
                      ? (isBn ? 'অনুমোদন ও পরিশোধ নিশ্চিত করুন' : 'Confirm Approve & Pay')
                      : (isBn ? 'প্রত্যাখ্যান নিশ্চিত করুন' : 'Confirm Reject')}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
