import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import { useChat } from '../../contexts/ChatContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';
import { UserAvatar } from './UserAvatar';
import {
  formatNotificationDate,
  formatNotificationExactTooltip,
  groupNotificationsByDay,
} from '../../utils/dateTime';
import { bookingService } from '../../services/booking.service';
import { Booking } from '../../types';
import {
  Zap,
  Search,
  Bell,
  MessageCircle,
  Shield,
  User as UserIcon,
  LogOut,
  Menu,
  X,
  PhoneCall,
  CheckCircle2,
  UserPlus,
  ChevronDown,
  Settings,
  LayoutDashboard,
  History,
  Siren,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, logout, isCustomer, isElectrician, isAdmin } = useAuth();
  const { notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useSocket();
  const { totalUnread, unreadByBooking, openChat } = useChat();
  const { t, language } = useLanguage();

  const getRoleLabel = (role?: string) => {
    if (role === 'SERVICE_PROVIDER') return t('navServiceProvider');
    if (role === 'ADMIN') return language === 'bn' ? 'অ্যাডমিন' : 'Admin';
    return language === 'bn' ? 'গ্রাহক' : 'Customer';
  };
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [chatDropdownOpen, setChatDropdownOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [conversations, setConversations] = useState<Booking[]>([]);
  const [authDropdownOpen, setAuthDropdownOpen] = useState(false);
  const authDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user && !isAdmin && chatDropdownOpen) {
      bookingService
        .getMyBookings()
        .then((list) =>
          setConversations(
            list.filter((b) => b.status !== 'PENDING' && (isElectrician ? Boolean(b.customer) : Boolean(b.electrician)))
          )
        )
        .catch(() => {});
    }
  }, [user, isAdmin, isElectrician, chatDropdownOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (authDropdownRef.current && !authDropdownRef.current.contains(e.target as Node)) {
        setAuthDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const chatDropdownRef = useRef<HTMLDivElement>(null);
  const notifDropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isSearchEmergency = location.pathname === '/search' && location.search.includes('emergencyOnly=true');
  const isSearchRegular = location.pathname === '/search' && !isSearchEmergency;

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(target)) {
        setProfileDropdownOpen(false);
      }
      if (chatDropdownRef.current && !chatDropdownRef.current.contains(target)) {
        setChatDropdownOpen(false);
      }
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(target)) {
        setNotifDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileDropdownOpen(false);
        setChatDropdownOpen(false);
        setNotifDropdownOpen(false);
      }
    };
    if (profileDropdownOpen || chatDropdownOpen || notifDropdownOpen) {
      document.addEventListener('mousedown', handlePointerDown);
      document.addEventListener('touchstart', handlePointerDown);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileDropdownOpen, chatDropdownOpen, notifDropdownOpen]);

  useEffect(() => {
    setProfileDropdownOpen(false);
    setChatDropdownOpen(false);
    setNotifDropdownOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const getDashboardLink = () => {
    if (isAdmin) return '/admin';
    if (isElectrician) return '/service-provider/dashboard';
    return '/dashboard';
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 transition-colors">
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Minimal Logo */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-400/10 border border-amber-500/25 flex items-center justify-center text-amber-500 transition-all group-hover:scale-105 group-hover:bg-amber-500 group-hover:text-slate-950">
              <Zap className="w-4 h-4 fill-current" />
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-bold font-heading tracking-tight text-slate-900 dark:text-white leading-none">
                Volt<span className="text-amber-500 dark:text-amber-400">Fix</span>
              </span>
              <span className="text-[9px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase mt-0.5">
                {isAdmin
                  ? t('navAdminConsole')
                  : isElectrician
                    ? t('navServiceProvider')
                    : t('tagline')}
              </span>
            </div>
          </Link>

          {/* Role-Tailored Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {isAdmin || isElectrician || isCustomer ? null : (
              <>
                <Link
                  to="/search"
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${isSearchRegular
                    ? 'bg-slate-100 dark:bg-white/[0.08] text-slate-950 dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.05]'
                    }`}
                >
                  <Search className="w-3.5 h-3.5 stroke-[1.75] text-slate-400 dark:text-slate-500" />
                  <span>{t('navFind')}</span>
                </Link>

                <Link
                  to="/search?emergencyOnly=true"
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors ${isSearchEmergency
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/5'
                    }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                  <span>{t('navEmergency')}</span>
                </Link>

                {!user && (
                  <Link
                    to="/register?role=SERVICE_PROVIDER"
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.05] transition-colors"
                  >
                    {t('navJoinElectrician')}
                  </Link>
                )}
              </>
            )}
          </nav>

          {/* Right Action Icons, Theme, Language & Auth */}
          <div className="hidden md:flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher />

            {user ? (
              <>
                {!isAdmin && (
                  <>
                    {/* Real-time Messenger Chat Icon */}
                    <div className="relative" ref={chatDropdownRef}>
                      <button
                        onClick={() => {
                          setChatDropdownOpen(!chatDropdownOpen);
                          setNotifDropdownOpen(false);
                          setProfileDropdownOpen(false);
                        }}
                        className="p-2 rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative"
                        aria-label="Messages"
                        title="Messages"
                      >
                        <MessageCircle className="w-5 h-5" />
                        {totalUnread > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center animate-pulse shadow-sm">
                            {totalUnread > 9 ? '9+' : totalUnread}
                          </span>
                        )}
                      </button>

                      {/* Messages Quick Dropdown */}
                      {chatDropdownOpen && (
                        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-slate-900 shadow-2xl p-4 border border-slate-200 dark:border-slate-700/60 z-50 animate-in fade-in zoom-in-95">
                          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white">{t('messagesTitle')}</h4>
                              {totalUnread > 0 && (
                                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 font-bold">
                                  {totalUnread} {t('newBadge')}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="max-h-72 overflow-y-auto mt-2">
                            {conversations.length > 0 ? (
                              <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                {conversations.map((b) => {
                                  const unread = unreadByBooking[b.id] || 0;
                                  const counterpart = isElectrician ? b.customer : b.electrician?.user;
                                  const cpName = counterpart?.name || (isElectrician ? 'Customer' : 'Specialist');
                                  const msgPreview = b.lastMessage?.content || b.problemDescription;
                                  const msgTime = b.lastMessage?.createdAt || b.updatedAt || b.createdAt;
                                  return (
                                    <button
                                      key={b.id}
                                      onClick={() => {
                                        openChat(b.id, cpName, counterpart?.avatarUrl);
                                        setChatDropdownOpen(false);
                                      }}
                                      className="w-full text-left py-2.5 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <UserAvatar
                                          name={cpName}
                                          avatarUrl={counterpart?.avatarUrl}
                                          className="w-8 h-8 rounded-full text-xs shrink-0"
                                        />
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                                            {cpName}
                                          </p>
                                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[175px]">
                                            {msgPreview}
                                          </p>
                                        </div>
                                      </div>
                                      <div className="text-right shrink-0 flex flex-col items-end gap-1">
                                        <span
                                          className="text-[10px] text-slate-400"
                                          title={formatNotificationExactTooltip(msgTime, language)}
                                        >
                                          {formatNotificationDate(msgTime, language)}
                                        </span>
                                        {unread > 0 && (
                                          <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                                            {unread} {t('newBadge')}
                                          </span>
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="py-6 text-center text-slate-400">
                                <MessageCircle className="w-7 h-7 mx-auto mb-1.5 text-slate-300 dark:text-slate-600" />
                                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t('noUnreadMessages')}</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">{t('conversationsAppearHere')}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Real-time Notifications Bell */}
                    <div className="relative" ref={notifDropdownRef}>
                      <button
                        onClick={() => {
                          setNotifDropdownOpen(!notifDropdownOpen);
                          setChatDropdownOpen(false);
                          setProfileDropdownOpen(false);
                        }}
                        className="p-2 rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative"
                        aria-label="Notifications"
                      >
                        <Bell className="w-5 h-5" />
                        {unreadCount > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center shadow-sm">
                            {unreadCount > 9 ? '9+' : unreadCount}
                          </span>
                        )}
                      </button>

                      {/* Notifications Dropdown */}
                      {notifDropdownOpen && (
                        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-slate-900 shadow-2xl p-4 border border-slate-200 dark:border-slate-700/60 z-50 animate-in fade-in zoom-in-95">
                          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white">{t('notifications')}</h4>
                              {unreadCount > 0 && (
                                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                                  {unreadCount} {t('newBadge')}
                                </span>
                              )}
                            </div>
                            {unreadCount > 0 && (
                              <button
                                onClick={markAllNotificationsRead}
                                className="text-xs text-slate-500 dark:text-slate-400 hover:text-amber-500 transition-colors"
                              >
                                {t('markAllRead')}
                              </button>
                            )}
                          </div>

                          <div className="max-h-80 overflow-y-auto mt-2 pr-0.5 space-y-2">
                            {notifications.length === 0 ? (
                              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">{t('noNotifications')}</p>
                            ) : (
                              groupNotificationsByDay(notifications.slice(0, 25), language).map((group) => (
                                <div key={group.key} className="space-y-1">
                                  <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm py-1 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/70">
                                    {group.label}
                                  </div>
                                  <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                    {group.items.map((n) => (
                                      <div
                                        key={n.id}
                                        title={formatNotificationExactTooltip(n.createdAt, language)}
                                        onClick={() => {
                                          markNotificationRead(n.id);
                                          setNotifDropdownOpen(false);
                                          if (n.type === 'OPEN_REQUEST' && isElectrician) {
                                            navigate('/service-provider/dashboard?tab=bids');
                                          } else if (n.type === 'QUOTE' && !isElectrician) {
                                            navigate('/dashboard?tab=open-requests');
                                          } else if (
                                            isElectrician &&
                                            (n.entityType === 'SERVICE_PROVIDER_PROFILE' ||
                                              n.entityType === 'ElectricianProfile' ||
                                              n.entityType === 'ELECTRICIAN_PROFILE' ||
                                              n.entityType === 'CommissionLedger')
                                          ) {
                                            navigate('/service-provider/dashboard?tab=earnings');
                                          } else if (n.entityType === 'BOOKING' && n.entityId) {
                                            navigate(`/bookings/${n.entityId}`);
                                          }
                                        }}
                                        className={`py-2.5 px-2 rounded-lg cursor-pointer transition-colors ${n.isRead ? 'hover:bg-slate-100 dark:hover:bg-slate-800/40 text-slate-500 dark:text-slate-400' : 'bg-slate-100/70 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                                          }`}
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <p className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</p>
                                          {!n.isRead && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1 shrink-0" />}
                                        </div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                                        <span className="text-[10px] text-slate-400 dark:text-slate-400 mt-1 block">
                                          {formatNotificationDate(n.createdAt, language)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                  </>
                )}

                {/* Customer / User Profile Dropdown (Replaces Switch Role) */}
                <div className="relative" ref={profileDropdownRef}>
                  <button
                    onClick={() => {
                      setProfileDropdownOpen(!profileDropdownOpen);
                      setNotifDropdownOpen(false);
                      setChatDropdownOpen(false);
                    }}
                    className="flex items-center gap-2 py-1 px-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200/60 dark:border-slate-800 transition-all text-left group"
                    aria-expanded={profileDropdownOpen}
                    aria-label="User profile menu"
                  >
                    <UserAvatar
                      name={user.name}
                      avatarUrl={user.avatarUrl}
                      className="w-7 h-7 rounded-lg text-xs"
                    />
                    <div className="flex flex-col text-left">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors max-w-[120px] truncate leading-tight">
                        {user.name || getRoleLabel(user.role)}
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 leading-tight">
                        {getRoleLabel(user.role)}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${profileDropdownOpen ? 'rotate-180 text-amber-500' : ''
                        }`}
                    />
                  </button>

                  {/* Profile Menu Dropdown */}
                  {profileDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-slate-900 shadow-2xl p-2 border border-slate-200 dark:border-slate-700/60 z-50 animate-in fade-in zoom-in-95">
                      {/* Customer Info Header */}
                      <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            name={user.name}
                            avatarUrl={user.avatarUrl}
                            className="w-9 h-9 rounded-xl text-xs"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {user.name || getRoleLabel(user.role)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {user.email}
                            </p>
                          </div>
                        </div>
                        <div className="mt-2 flex items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                            {getRoleLabel(user.role)}
                          </span>
                          {user.isVerified && (
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" />
                              {t('verifiedBadge')}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Dropdown Options: Dashboard & Settings */}
                      <div className="py-1.5 space-y-0.5">
                        <Link
                          to={getDashboardLink()}
                          onClick={() => setProfileDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                        >
                          <LayoutDashboard className="w-4 h-4 text-amber-500" />
                          <span>{t('navDashboard')}</span>
                        </Link>
                        {user?.role !== 'ADMIN' && (
                          <Link
                            to={user?.role === 'CUSTOMER' ? '/dashboard?tab=previous-activity' : '/previous-activity'}
                            onClick={() => setProfileDropdownOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                          >
                            <History className="w-4 h-4 text-amber-500" />
                            <span>{t('prevActivityTitle')}</span>
                          </Link>
                        )}
                        <Link
                          to="/settings"
                          onClick={() => setProfileDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                        >
                          <Settings className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                          <span>{t('accountSettings')}</span>
                        </Link>
                      </div>

                      {/* Dropdown Option: Logout */}
                      <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                        <button
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            handleLogout();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-colors text-left"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>{t('navLogout')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div ref={authDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAuthDropdownOpen((v) => !v)}
                  className="btn-primary !py-1.5 !px-3.5 !text-xs flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'অ্যাকাউন্ট' : 'Account'}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${authDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
                {authDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1 z-50">
                    <Link
                      to="/login"
                      onClick={() => setAuthDropdownOpen(false)}
                      className="block px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      {t('navLogin')}
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setAuthDropdownOpen(false)}
                      className="block px-3.5 py-2 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      {t('navSignup')}
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Menu Button + Chat, Language & Theme Switcher */}
          <div className="flex md:hidden items-center gap-1.5">
            {user && !isAdmin && (
              <button
                onClick={() => {
                  const firstUnread = Object.keys(unreadByBooking)[0];
                  if (firstUnread) {
                    openChat(firstUnread, 'Specialist');
                  } else {
                    setMobileMenuOpen(!mobileMenuOpen);
                  }
                }}
                className="p-2 rounded-xl text-slate-600 dark:text-slate-300 relative"
                aria-label="Messages"
              >
                <MessageCircle className="w-5 h-5" />
                {totalUnread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-blue-600 text-white text-[9px] font-black flex items-center justify-center animate-pulse">
                    {totalUnread > 9 ? '9+' : totalUnread}
                  </span>
                )}
              </button>
            )}
            {!user && (
              <>
                <ThemeToggle />
                <LanguageSwitcher compact />
              </>
            )}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl px-4 pt-3 pb-6 space-y-3">
          {!isElectrician && !isAdmin && !isCustomer && (
            <>
              <Link
                to="/search"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200 py-2"
              >
                <Search className="w-4 h-4 text-volt-500 dark:text-volt-400" />
                {t('navFind')}
              </Link>
              <Link
                to="/search?emergencyOnly=true"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 text-sm font-medium text-rose-500 dark:text-rose-400 py-2"
              >
                <PhoneCall className="w-4 h-4" />
                {t('navEmergency')}
              </Link>
            </>
          )}

          {user ? (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-3 px-2 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <UserAvatar name={user.name} avatarUrl={user.avatarUrl} className="w-8 h-8 rounded-lg text-xs" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {user.name || getRoleLabel(user.role)}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </p>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                  {getRoleLabel(user.role)}
                </span>
              </div>
              <Link
                to={getDashboardLink()}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-amber-500 py-2 px-2 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <LayoutDashboard className="w-4 h-4 text-amber-500" />
                  <span>{t('navDashboard')}</span>
                </div>
                <Shield className="w-4 h-4 text-slate-400" />
              </Link>
              {user?.role !== 'ADMIN' && (
                <Link
                  to={user?.role === 'CUSTOMER' ? '/dashboard?tab=previous-activity' : '/previous-activity'}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-amber-500 py-2 px-2 transition-colors"
                >
                  <History className="w-4 h-4 text-amber-500" />
                  <span>{t('prevActivityTitle')}</span>
                </Link>
              )}
              <Link
                to="/settings"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-amber-500 py-2 px-2 transition-colors"
              >
                <Settings className="w-4 h-4 text-slate-400" />
                <span>{t('accountSettings')}</span>
              </Link>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleLogout();
                }}
                className="flex items-center gap-2 text-sm font-medium text-rose-500 dark:text-rose-400 py-2 px-2 w-full text-left transition-colors"
              >
                <LogOut className="w-4 h-4" />
                {t('navLogout')}
              </button>
            </div>
          ) : (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center text-sm font-bold py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {t('navLogin')}
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn-primary !py-2 !text-center justify-center flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{t('navSignup')}</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
