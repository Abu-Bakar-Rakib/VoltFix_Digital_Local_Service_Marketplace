import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminService } from '../services/admin.service';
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
  Filter,
  Layers,
  Download,
  Plus,
  RefreshCw,
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { t, language } = useLanguage();
  const [searchParams] = useSearchParams();
  const isBn = language === 'bn';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarSuccess, setAvatarSuccess] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [showAvatarPreview, setShowAvatarPreview] = useState(false);

  const [activeTab, setActiveTab] = useState<'overview' | 'commissions' | 'verifications' | 'users' | 'disputes' | 'categories' | 'logs'>('overview');
  const [analytics, setAnalytics] = useState<any>(null);
  const [commissionsData, setCommissionsData] = useState<any>(null);
  const [settlingCommissionId, setSettlingCommissionId] = useState<string | null>(null);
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
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');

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

  const downloadCsv = (filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]) => {
    const escape = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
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
      const [stats, queue, userList, disputeList, catList, logs, commRes] = await Promise.all([
        adminService.getAnalytics(activeFilterToUse),
        adminService.getVerificationQueue(),
        adminService.getUsers({ limit: 50 }),
        adminService.getDisputes(),
        adminService.getCategories().catch(() => []),
        adminService.getAuditLogs(1, 40),
        adminService.getCommissions().catch(() => null),
      ]);
      setAnalytics(stats);
      setVerifications(queue);
      setUsers(userList.users);
      setDisputes(disputeList);
      setCategories(catList);
      setAuditLogs(logs.logs);
      if (commRes) setCommissionsData(commRes);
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
    const tabParam = searchParams.get('tab');
    if (
      tabParam === 'overview' ||
      tabParam === 'commissions' ||
      tabParam === 'verifications' ||
      tabParam === 'users' ||
      tabParam === 'disputes' ||
      tabParam === 'categories' ||
      tabParam === 'logs'
    ) {
      setActiveTab(tabParam);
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

  const filteredUsers = users.filter((u) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pt-3 pb-8 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Hidden File Input for Avatar Upload */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleAvatarFileSelect}
          accept="image/*"
          className="hidden"
        />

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
                    id: 'commissions',
                    label: isBn ? 'কমিশন লেজার' : 'Commission Ledger',
                    icon: FileText,
                    count: commissionsData?.summary?.totalCount,
                    alert: (commissionsData?.summary?.commissionDueCash ?? 0) > 0,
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
                      onClick={() => setActiveTab(mod.id as any)}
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
                          className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold leading-none shrink-0 ${mod.alert
                            ? 'bg-amber-500 text-slate-950'
                            : isActive
                              ? 'bg-white/20 text-white dark:bg-slate-950/15 dark:text-slate-950'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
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
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        {isBn ? 'প্ল্যাটফর্ম ওভারভিউ ও আয়' : 'Platform Overview'}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isBn ? 'লাইভ আয়, কমিশন, বুকিং এবং ব্যবহারকারীর পরিসংখ্যান।' : 'Live revenue, commission, booking volume, and user metrics.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fetchAdminData(false)}
                        className="btn-secondary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        title={isBn ? 'ডেটা রিফ্রেশ করুন' : 'Refresh live analytics'}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsv(
                            'voltfix-overview.csv',
                            ['Metric', 'Value'],
                            [
                              ['Total Revenue (BDT)', analytics.totalRevenue ?? analytics.gmv ?? 0],
                              ['Platform Earnings (BDT)', analytics.platformEarnings ?? analytics.platformRevenue ?? 0],
                              ['Total Bookings', analytics.totalBookings || 0],
                              ['Completed Bookings', analytics.completedBookings || 0],
                              ['Registered Users', analytics.totalUsers || 0],
                            ]
                          )
                        }
                        className="btn-secondary !py-1.5 !px-3 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                      </button>
                    </div>
                  </div>
                </div>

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
                        {analytics.totalCustomers || 0} customers • {analytics.totalElectricians || 0} pros
                      </div>
                    </div>
                  </div>
                </div>

                <AdminBusinessAnalytics
                  analytics={analytics}
                  isBn={isBn}
                  isRefreshing={refreshingAnalytics}
                  onJumpTab={(tab) => setActiveTab(tab)}
                  onFilterChange={fetchAnalyticsScoped}
                />
              </div>
            )}

            {activeTab === 'users' && (
              <div className="flex items-center justify-end gap-2">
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
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'voltfix-users.csv',
                      ['Name', 'Email', 'Phone', 'Role', 'Active', 'Created At'],
                      filteredUsers.map((u) => [u.name, u.email, u.phone || '', u.role, u.isActive, u.createdAt || ''])
                    )
                  }
                  className="btn-secondary !py-2 !px-3 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export</span>
                </button>
              </div>
            )}

            {/* TAB 1: Verification Queue */}
            {activeTab === 'verifications' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Specialist Verification Queue
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Specialists awaiting identity and trade license verification.
                    </p>
                  </div>
                </div>

                {verifications.length === 0 ? (
                  <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-sm">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Review queue is empty</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      All registered trade specialists and technicians are fully verified or approved.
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
            {activeTab === 'users' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      User Directory
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      View and manage registered customers, certified trade specialists, and admin accounts.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] shadow-sm overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-mono text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-3 px-4">User</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Access Status</th>
                        <th className="py-3 px-4">Registration Date</th>
                        <th className="py-3 px-4 text-right">Access Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400">
                            No users matching "{searchQuery}"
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
                                  : u.role === 'ELECTRICIAN'
                                    ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10'
                                  }`}
                              >
                                {u.role}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold inline-flex items-center gap-1.5 ${u.isActive
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20'
                                  }`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                {u.isActive ? 'ACTIVE' : 'SUSPENDED'}
                              </span>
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
            )}

            {/* TAB 3: Disputes Settlement Desk */}
            {activeTab === 'disputes' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Dispute Desk
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Customer grievances, dispute mediation, and refund requests.
                    </p>
                  </div>
                </div>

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
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Audit Logs
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Chronological record of administrative decisions, logins, and status transitions.
                    </p>
                  </div>
                </div>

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
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {isBn ? 'সার্ভিস ক্যাটাগরি ম্যানেজমেন্ট' : 'Service Category Management'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isBn ? 'নতুন সার্ভিস ক্যাটাগরি যোগ করুন বা সক্রিয়/নিষ্ক্রিয় করুন।' : 'Add new household & office service categories or toggle availability.'}
                  </p>
                </div>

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

            {/* TAB: COMMISSION LEDGER */}
            {activeTab === 'commissions' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {isBn ? 'অ্যাডমিন কমিশন লেজার (১০%)' : 'Admin Commission Ledger (10%)'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {isBn
                        ? 'প্রতিটি সম্পন্ন কাজের ১০% প্ল্যাটফর্ম কমিশন ও নগদ পেমেন্ট বকেয়া হিসাব।'
                        : 'Per-job 10% platform commission records, cash due settlements, and reversals.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchAdminData(false)}
                    className="btn-secondary !py-1.5 !px-3 text-xs flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-sky-500/30">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'কমিশন সংগৃহীত (অনলাইন)' : 'Commission Collected (Online)'}
                    </p>
                    <p className="text-2xl font-bold font-mono text-sky-600 dark:text-sky-400 mt-1 tabular-nums">
                      ৳{Number(commissionsData?.onlineCommission ?? commissionsData?.summary?.deductedCommission ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {isBn ? 'অনলাইন পেমেন্ট থেকে ১০% সরাসরি আদায়' : '10% deducted from online jobs (paid)'}
                    </p>
                  </div>
                  <div className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border ${(commissionsData?.summary?.commissionDueCash ?? 0) > 0 ? 'border-rose-500/40' : 'border-slate-200/80 dark:border-white/[0.08]'}`}>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'কমিশন বাকি / ডিউ (নগদ)' : 'Commission Due Outstanding (Cash)'}
                    </p>
                    <p className={`text-2xl font-bold font-mono mt-1 tabular-nums ${(commissionsData?.summary?.commissionDueCash ?? 0) > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-200'}`}>
                      ৳{Number(commissionsData?.summary?.commissionDueCash ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isBn
                        ? `স্থগিত: ${commissionsData?.summary?.suspendedProvidersCount ?? 0} · মওকুফ: ৳${Math.round(Number(commissionsData?.summary?.commissionWaived ?? 0)).toLocaleString('en-US')}`
                        : `Cash due only · Suspended: ${commissionsData?.summary?.suspendedProvidersCount ?? 0} · Settled: ৳${Math.round(Number(commissionsData?.summary?.settledCommission ?? 0)).toLocaleString('en-US')}`}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-500/30">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'মোট আদায়কৃত কমিশন (অনলাইন + সেটেল্ড)' : 'Total Collected (Online + Settled)'}
                    </p>
                    <p className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                      ৳{Number(commissionsData?.summary?.totalCommissionEarned ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Online ৳{Math.round(Number(commissionsData?.summary?.deductedCommission ?? 0)).toLocaleString('en-US')} + Cash Settled ৳{Math.round(Number(commissionsData?.summary?.settledCommission ?? 0)).toLocaleString('en-US')}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/30">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'এই মাসের কমিশন' : 'Commission This Month'}
                    </p>
                    <p className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                      ৳{Number(commissionsData?.summary?.commissionThisMonth ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Collected this month (Asia/Dhaka)
                    </p>
                  </div>
                </div>

                {/* Suspended & Commission-Due Providers List */}
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {isBn ? 'প্রোভাইডার বকেয়া ও স্থগিত অ্যাকাউন্ট' : 'Provider Commission Due & Suspended Accounts'}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isBn
                          ? `স্বয়ংক্রিয় স্থগিতাদেশ সীমা: ৳${Math.round(Number(commissionsData?.commissionDueSuspendLimit ?? 500)).toLocaleString('en-US')}। প্রতিটি ম্যানুয়াল সেটেল ও মওকুফ অডিট লগে সংরক্ষিত হয়।`
                          : `Auto-suspend limit: ৳${Math.round(Number(commissionsData?.commissionDueSuspendLimit ?? 500)).toLocaleString('en-US')}. Manual settlements and waivers are recorded in Audit Logs.`}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {(commissionsData?.suspendedProviders || []).length} {isBn ? 'জন স্থগিত' : 'suspended'}
                    </span>
                  </div>
                  {(!commissionsData?.providerDueSummary || commissionsData.providerDueSummary.length === 0) ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? 'কোনো প্রোভাইডারের বকেয়া বা স্থগিতাদেশ নেই।' : 'No providers currently have unpaid commission due or suspension.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                      {commissionsData.providerDueSummary.map((p: any) => (
                        <div key={p.profileId} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900 dark:text-white">{p.providerName}</span>
                              {p.isSuspended ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                                  {isBn ? 'স্থগিত (Suspended)' : 'Suspended'}
                                </span>
                              ) : p.dueAmount >= Number(commissionsData?.commissionDueWarnLimit ?? 400) ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  {isBn ? 'সতর্কতা ৳৪০০+' : 'Warning Limit'}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  Active (Due)
                                </span>
                              )}
                              <span className="text-[11px] text-slate-400">{p.city || 'Dhaka'}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {p.providerEmail}{p.providerPhone ? ` · ${p.providerPhone}` : ''}
                            </p>
                            {p.isSuspended && p.suspendedAt && (
                              <p className="text-[11px] text-rose-600 dark:text-rose-400">
                                Suspended: {formatNotificationDate(p.suspendedAt, language)}
                                {p.suspendedReason ? ` · ${p.suspendedReason}` : ''}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="text-sm font-bold font-mono text-rose-600 dark:text-rose-400 mr-1">
                              Due ৳{Math.round(Number(p.dueAmount || 0)).toLocaleString('en-US')}
                            </span>
                            {Number(p.dueAmount || 0) > 0 && (
                              <>
                                <button
                                  type="button"
                                  disabled={settlingCommissionId === `prov-${p.profileId}`}
                                  onClick={async () => {
                                    const reason = window.prompt('Audit note for manual settlement (optional):') ?? '';
                                    setSettlingCommissionId(`prov-${p.profileId}`);
                                    try {
                                      await adminService.settleProviderDue(p.profileId, reason || 'Admin manual full settlement');
                                      await fetchAdminData(false);
                                    } finally {
                                      setSettlingCommissionId(null);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {settlingCommissionId === `prov-${p.profileId}` ? 'Settling...' : (isBn ? 'সম্পূর্ণ সেটেল' : 'Settle All')}
                                </button>
                                <button
                                  type="button"
                                  disabled={settlingCommissionId === `waive-${p.profileId}`}
                                  onClick={async () => {
                                    const reason = window.prompt('Enter required audit reason to waive this due balance:');
                                    if (!reason || !reason.trim()) return;
                                    setSettlingCommissionId(`waive-${p.profileId}`);
                                    try {
                                      await adminService.waiveProviderDue(p.profileId, reason.trim());
                                      await fetchAdminData(false);
                                    } finally {
                                      setSettlingCommissionId(null);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {isBn ? 'মওকুফ' : 'Waive'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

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
                      No commission records found yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.08]">
                          <tr>
                            <th className="py-2.5 px-3 font-semibold">Job ID</th>
                            <th className="py-2.5 px-3 font-semibold">Provider</th>
                            <th className="py-2.5 px-3 font-semibold">Customer</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Quote / Gross</th>
                            <th className="py-2.5 px-3 font-semibold text-center">Rate</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Commission</th>
                            <th className="py-2.5 px-3 font-semibold">Method</th>
                            <th className="py-2.5 px-3 font-semibold">Date/Time</th>
                            <th className="py-2.5 px-3 font-semibold">Status</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {commissionsData.records.map((rec: any) => {
                            const statusCls =
                              rec.status === 'DEDUCTED' || rec.status === 'SETTLED'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                : rec.status === 'DUE'
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                  : rec.status === 'WAIVED'
                                    ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25'
                                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25';
                            const methodUpper = String(rec.paymentMethod || '').toUpperCase();
                            const methodChannel = methodUpper === 'COD' || methodUpper === 'CASH' ? 'Cash' : 'Online';
                            const statusText = rec.status === 'DEDUCTED'
                              ? 'Deducted'
                              : rec.status === 'SETTLED'
                                ? 'Settled'
                                : rec.status === 'DUE'
                                  ? 'Due'
                                  : rec.status === 'WAIVED'
                                    ? 'Waived'
                                    : 'Reversed';
                            return (
                              <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                  #{rec.bookingNumber || String(rec.bookingId).slice(0, 8)}
                                  {rec.isLegacy && (
                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-sans font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                      Legacy fee model
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200">{rec.providerName}</td>
                                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{rec.customerName}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                                  ৳{Math.round(Number(rec.grossAmount || 0)).toLocaleString('en-US')}
                                </td>
                                <td className="py-2.5 px-3 text-center text-slate-500">
                                  {Math.round(Number(rec.commissionRate || 0.1) * 100)}%
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                                  {rec.status === 'REVERSED' ? (
                                    <span className="line-through text-slate-400">৳{Math.round(Number(rec.commissionAmount || 0)).toLocaleString('en-US')}</span>
                                  ) : (
                                    <span>
                                      {rec.status === 'DEDUCTED' || rec.status === 'SETTLED' ? '+' : ''}৳{Math.round(Number(rec.commissionAmount || 0)).toLocaleString('en-US')}
                                    </span>
                                  )}
                                  {rec.status === 'DUE' && Number(rec.settledAmount || 0) > 0 && (
                                    <span className="block text-[10px] font-normal text-slate-400">
                                      Due ৳{Math.round(Number(rec.remainingDue ?? 0)).toLocaleString('en-US')}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  <span className="font-medium">{methodChannel}</span>
                                  <span className="text-[10px] text-slate-400 ml-1">({methodUpper || '—'})</span>
                                </td>
                                <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {formatNotificationDate(rec.createdAt, language)}
                                  {rec.status === 'SETTLED' && rec.settledAt && (
                                    <span className="block text-[10px] text-emerald-600 dark:text-emerald-400">
                                      Settled: {formatNotificationDate(rec.settledAt, language)}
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
                                        disabled={settlingCommissionId === rec.id}
                                        onClick={async () => {
                                          setSettlingCommissionId(rec.id);
                                          try {
                                            await adminService.settleCommission(rec.id);
                                            await fetchAdminData(false);
                                          } finally {
                                            setSettlingCommissionId(null);
                                          }
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                      >
                                        {settlingCommissionId === rec.id ? 'Settling...' : 'Mark Settled'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={settlingCommissionId === `waive-row-${rec.id}`}
                                        onClick={async () => {
                                          const reason = window.prompt('Enter required audit reason to waive this commission row:');
                                          if (!reason || !reason.trim()) return;
                                          setSettlingCommissionId(`waive-row-${rec.id}`);
                                          try {
                                            await adminService.waiveCommission(rec.id, reason.trim());
                                            await fetchAdminData(false);
                                          } finally {
                                            setSettlingCommissionId(null);
                                          }
                                        }}
                                        className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                      >
                                        Waive
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">{rec.settlementRef || methodUpper || '—'}</span>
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
      </div>
    </div>
  );
};
