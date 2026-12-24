import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { electricianService } from '../services/electrician.service';
import { ElectricianProfile, Category } from '../types';
import { getLocalizedCategoryName } from '../utils/categoryLabel';
import { ElectricianMap } from '../components/maps/ElectricianMap';
import { ManualLocationButton } from '../components/maps/ManualLocationPicker';
import { StarRating } from '../components/common/StarRating';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { EmptyState } from '../components/common/EmptyState';
import { UserAvatar } from '../components/common/UserAvatar';
import { BookingWizardModal } from '../components/booking/BookingWizardModal';
import { AuthRequiredModal } from '../components/booking/AuthRequiredModal';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { TypewriterSearchInput } from '../components/common/TypewriterSearchInput';
import {
  Search,
  Filter,
  MapPin,
  ShieldCheck,
  Zap,
  SlidersHorizontal,
  ArrowUpDown,
  PhoneCall,
  Check,
  Columns,
  Map,
  ListFilter,
  ArrowRight,
  Navigation,
  ChevronDown,
  X,
} from 'lucide-react';

export const SearchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, language } = useLanguage();

  // Search state
  const [query, setQuery] = useState(searchParams.get('query') || '');
  const [lat, setLat] = useState<number>(parseFloat(searchParams.get('lat') || '23.8103'));
  const [lng, setLng] = useState<number>(parseFloat(searchParams.get('lng') || '90.4125'));
  const [radius, setRadius] = useState<number>(parseInt(searchParams.get('radius') || '25', 10));
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || '');
  const [minRating, setMinRating] = useState<number | undefined>(
    searchParams.get('minRating') ? parseFloat(searchParams.get('minRating')!) : undefined
  );
  const [emergencyOnly, setEmergencyOnly] = useState<boolean>(
    searchParams.get('emergencyOnly') === 'true'
  );
  const [sort, setSort] = useState(searchParams.get('sort') || 'distance_asc');

  // Data state
  const PAGE_SIZE = 25;
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [electricians, setElectricians] = useState<ElectricianProfile[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewMode, setViewMode] = useState<'split' | 'map' | 'list'>('split');

  useEffect(() => {
    electricianService.getCategories().then(setAllCategories).catch(() => { });
  }, []);

  // Booking modal state
  const { user } = useAuth();
  const [bookingElectrician, setBookingElectrician] = useState<ElectricianProfile | null>(null);
  const [authRequiredElectrician, setAuthRequiredElectrician] = useState<ElectricianProfile | null>(null);

  const handleInitiateBooking = (elec: ElectricianProfile) => {
    // If user is already logged in, they don't need to do it again!
    if (!user) {
      setAuthRequiredElectrician(elec);
      return;
    }
    setBookingElectrician(elec);
  };

  // Sync URL params (supports Home search query+categoryId, footer category/emergency links, and navbar resets)
  useEffect(() => {
    const urlCat = searchParams.get('categoryId') || '';
    const urlQuery = searchParams.get('query') || '';
    const urlEmergency = searchParams.get('emergencyOnly') === 'true';
    const urlRadius = searchParams.get('radius');
    const urlLat = searchParams.get('lat');
    const urlLng = searchParams.get('lng');
    const urlMinRating = searchParams.get('minRating');
    const urlSort = searchParams.get('sort') || 'distance_asc';

    setCategoryId(urlCat);
    setQuery(urlQuery);
    setEmergencyOnly(urlEmergency);
    setRadius(urlRadius ? parseInt(urlRadius, 10) || 25 : 25);
    if (urlLat && urlLng) {
      const pLat = parseFloat(urlLat);
      const pLng = parseFloat(urlLng);
      if (!Number.isNaN(pLat) && !Number.isNaN(pLng)) {
        setLat(pLat);
        setLng(pLng);
      }
    }
    setMinRating(urlMinRating ? parseFloat(urlMinRating) : undefined);
    setSort(urlSort);
    setPage(1);
  }, [searchParams]);

  // Fetch search results
  useEffect(() => {
    const isLoadMore = page > 1;
    if (isLoadMore) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    const params: any = {
      lat,
      lng,
      radius,
      sort,
      page,
      limit: PAGE_SIZE,
    };
    if (query) params.query = query;
    if (categoryId) params.categoryId = categoryId;
    if (minRating) params.minRating = minRating;
    if (emergencyOnly) params.emergencyOnly = true;

    electricianService
      .search(params)
      .then((res) => {
        setElectricians((prev) => {
          if (!isLoadMore) return res.electricians;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...res.electricians.filter((p) => !seen.has(p.id))];
        });
        setTotal(res.total);
      })
      .catch((err) => {
        console.error('Search failed:', err);
      })
      .finally(() => {
        setLoading(false);
        setLoadingMore(false);
      });
  }, [lat, lng, radius, categoryId, minRating, emergencyOnly, sort, query, page]);

  const [isDeviceLocationFixed, setIsDeviceLocationFixed] = useState<boolean>(false);
  const [showManualLocation, setShowManualLocation] = useState<boolean>(false);

  const handleMapLocationChange = (newLat: number, newLng: number) => {
    setLat(newLat);
    setLng(newLng);
    setPage(1);
  };

  const handleBookingSuccess = (bookingId: string) => {
    setBookingElectrician(null);
    navigate(`/bookings/${bookingId}?showDispatch=true`);
  };

  const getTradeBadge = (elec: ElectricianProfile) => {
    const primaryCat = elec.services?.[0]?.category;
    const primarySlug = primaryCat?.slug;
    if (primaryCat) {
      const colorMap: Record<string, string> = {
        'plumbing-sanitary': 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
        'ac-refrigeration': 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/20',
        'appliance-repair': 'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/20',
        'carpentry-woodwork': 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
        'painting-wall-care': 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
        'house-cleaning': 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/20',
        'pest-control': 'bg-lime-500/10 text-lime-700 dark:text-lime-400 border-lime-500/20',
        'solar-inverter-setup': 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
        'handyman-repairs': 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
      };
      return {
        label: getLocalizedCategoryName(primaryCat, language),
        color: colorMap[primarySlug || ''] || 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
      };
    }

    const s = (elec.skills || []).join(' ').toLowerCase();
    const bio = (elec.bio || '').toLowerCase();
    const text = s + ' ' + bio;
    if (/\b(plumb\w*|pipe\w*|sanitary)\b/.test(text)) {
      return { label: t('tradePlumbing'), color: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20' };
    }
    if (/\b(ac|jet wash|refrigerat\w*|hvac)\b/.test(text)) {
      return { label: t('tradeAcHvac'), color: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/20' };
    }
    if (/\b(appliance\w*|washing machine|microwave|geyser)\b/.test(text)) {
      return { label: t('tradeAppliance'), color: 'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/20' };
    }
    if (/\b(carpent\w*|door lock\w*|furnitur\w*|wood\w*)\b/.test(text)) {
      return { label: t('tradeCarpenter'), color: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' };
    }
    if (/\b(paint\w*|damp|wall putty|waterproof\w*)\b/.test(text)) {
      return { label: t('tradeWallPaint'), color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' };
    }
    if (/\bclean\w*\b/.test(text)) {
      return { label: t('tradeCleaning'), color: 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/20' };
    }
    return { label: t('tradeElectrical'), color: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' };
  };

  // Render the Electrician List item card
  const renderElectricianCard = (elec: ElectricianProfile) => {
    const trade = getTradeBadge(elec);
    return (
      <div
        key={elec.id}
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 hover:border-amber-500/50 dark:hover:border-amber-400/50 shadow-xs hover:shadow-md transition-all flex flex-col gap-3 group"
      >
        {/* 1. Header: Avatar + Identity + Price */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <UserAvatar
                name={elec.user?.name}
                avatarUrl={elec.user?.avatarUrl}
                className="w-12 h-12 rounded-xl text-sm"
              />
              {elec.isOnline && (
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900"
                  title={t('online')}
                />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors truncate">
                  {elec.user?.name}
                </h3>
                <span title={language === 'bn' ? 'অ্যাডমিন দ্বারা এনআইডি ও দক্ষতা যাচাইকৃত' : 'NID & credential verified by VoltFix admin'}>
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-500 fill-blue-500/20 shrink-0" />
                </span>
                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded border ${trade.color}`}>
                  {trade.label}
                </span>
              </div>

              {/* Rating & Experience */}
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                {elec.reviewCount && elec.reviewCount > 0 ? (
                  <>
                    <span className="flex items-center text-amber-500 font-bold">
                      ★ {Number(elec.ratingAverage || 0).toFixed(1)}
                    </span>
                    <span className="text-slate-400 dark:text-slate-500">({elec.reviewCount})</span>
                  </>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold text-[10px]">
                    {language === 'bn' ? 'নতুন' : 'New'}
                  </span>
                )}
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span>{elec.experienceYears}{t('yearsExp')}</span>
              </div>
            </div>
          </div>

          {/* Price Pill */}
          <div className="text-right shrink-0 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">৳{elec.hourlyRate}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block -mt-0.5">{t('hourlyRate')}</span>
          </div>
        </div>

        {/* Skills Badges */}
        {elec.skills && elec.skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {elec.skills.slice(0, 3).map((sk, i) => (
              <span
                key={i}
                className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium border border-slate-200/50 dark:border-white/[0.06]"
              >
                {sk}
              </span>
            ))}
          </div>
        )}

        {/* 4. Footer: Location/Emergency + Book Direct CTA */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 mt-auto">
          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            <span className="flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{elec.city}</span>
              {typeof elec.distanceKm === 'number' &&
                (elec.distanceKm < 1 ? ' (<1 km)' : ` (~${elec.distanceKm.toFixed(1)} km)`)}
            </span>
            {elec.emergencyAvailable && (
              <span className="text-rose-500 dark:text-rose-400 font-medium flex items-center gap-1 shrink-0 text-[10px] bg-rose-500/10 px-1.5 py-0.5 rounded-md">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                24/7
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/service-providers/${elec.id}`}
              onClick={(e) => e.stopPropagation()}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
            >
              {language === 'bn' ? 'প্রোফাইল দেখুন' : 'View Profile'}
            </Link>
            <button
              onClick={() => handleInitiateBooking(elec)}
              className="btn-primary !py-1.5 !px-3.5"
            >
              {t('bookDirect')}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const handleResetFilters = () => {
    setRadius(25);
    setEmergencyOnly(false);
    setCategoryId('');
    setMinRating(undefined);
    setQuery('');
    setSort('distance_asc');
    setPage(1);
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  };

  const renderResultsHeader = () => (
    <div className="flex items-center justify-between mb-4 gap-2">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {t(total === 1 ? 'foundElectricianSingle' : 'foundElectricians', { count: total, radius })}
      </p>
      {!loading && total > 0 && (
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
          {language === 'bn'
            ? `দেখানো হচ্ছে ${electricians.length} / ${total}`
            : `Showing ${electricians.length} of ${total} specialists`}
        </span>
      )}
    </div>
  );

  const renderEmptyResults = () => (
    <EmptyState
      title={t('noElectriciansFound')}
      description={t('noElectriciansDesc')}
      action={
        <button
          type="button"
          onClick={handleResetFilters}
          className="px-5 py-2.5 rounded-xl bg-volt-600 text-white font-bold text-xs hover:bg-volt-500 shadow-sm cursor-pointer"
        >
          {t('resetFilters')}
        </button>
      }
    />
  );

  const renderLoadMoreButton = () => {
    if (loading || electricians.length === 0 || electricians.length >= total) return null;
    return (
      <div className="pt-2 flex justify-center">
        <button
          type="button"
          disabled={loadingMore}
          onClick={() => setPage((p) => p + 1)}
          className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-400 transition-colors disabled:opacity-50 cursor-pointer"
        >
          {loadingMore
            ? (language === 'bn' ? 'আরও লোড হচ্ছে...' : 'Loading more...')
            : (language === 'bn' ? `আরও দেখুন (${electricians.length}/${total})` : `Load More Specialists (${electricians.length} of ${total})`)}
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      {/* Top Search & Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-16 z-30 px-4 py-3 sm:px-6 lg:px-8 transition-colors">
        <div className="max-w-[1850px] mx-auto space-y-2.5">
          <div className="w-full flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 max-w-xl">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <TypewriterSearchInput
                value={query}
                onChange={(val) => {
                  setQuery(val);
                  setPage(1);
                }}
                language={language}
                fallbackPlaceholder={t('searchPlaceholder')}
                className="w-full h-10 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700/80 pl-10 pr-9 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:bg-white dark:focus:bg-slate-950 transition-all"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setPage(1);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Right Group: Distance, Sort, Emergency, View Mode */}
            <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
              {/* Radius Dropdown */}
              <div className="relative shrink-0">
                <select
                  value={radius}
                  onChange={(e) => {
                    setRadius(parseInt(e.target.value, 10));
                    setPage(1);
                  }}
                  className="h-10 pl-8 pr-7 text-xs font-medium rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer appearance-none transition-all"
                  title="Search radius"
                >
                  {![5, 10, 25, 50, 100].includes(radius) && (
                    <option value={radius}>{radius} km</option>
                  )}
                  <option value="5">5 km</option>
                  <option value="10">10 km</option>
                  <option value="25">25 km</option>
                  <option value="50">50 km</option>
                  <option value="100">100 km</option>
                </select>
                <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Sort Selector */}
              <div className="relative shrink-0">
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    setPage(1);
                  }}
                  className="h-10 pl-8 pr-7 text-xs font-medium rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer appearance-none transition-all"
                >
                  <option value="distance_asc">{t('sortDistance')}</option>
                  <option value="rating_desc">{t('sortRating')}</option>
                  <option value="price_asc">{t('sortPriceAsc')}</option>
                  <option value="price_desc">{t('sortPriceDesc')}</option>
                  <option value="experience_desc">{t('sortExperience')}</option>
                </select>
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Manual Set Location (works in List, Split, and Map views when GPS is blocked) */}
              <ManualLocationButton
                lat={lat}
                lng={lng}
                isOpen={showManualLocation}
                onToggle={() => setShowManualLocation((prev) => !prev)}
                onClose={() => setShowManualLocation(false)}
                onSelectLocation={(newLat, newLng) => {
                  setLat(newLat);
                  setLng(newLng);
                  setIsDeviceLocationFixed(true);
                  setPage(1);
                }}
                buttonClassName={`h-10 px-3 rounded-xl text-xs font-semibold shrink-0 border ${isDeviceLocationFixed
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-amber-500'
                  }`}
                align="right"
              />

              {/* Emergency Toggle */}
              <button
                type="button"
                onClick={() => {
                  setEmergencyOnly(!emergencyOnly);
                  setPage(1);
                }}
                className={`h-10 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shrink-0 cursor-pointer border ${emergencyOnly
                  ? 'bg-rose-500 border-rose-500 text-white shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400'
                  }`}
              >
                <span className={`w-2 h-2 rounded-full ${emergencyOnly ? 'bg-white' : 'bg-rose-500'}`} />
                <span>{t('emergency247')}</span>
              </button>

              {/* View Mode Switcher */}
              <div className="h-10 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${viewMode === 'split'
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  title={t('viewSplit')}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('viewSplit')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${viewMode === 'map'
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  title={t('viewFullMap')}
                >
                  <Map className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('viewFullMap')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`h-8 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${viewMode === 'list'
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  title={t('viewList')}
                >
                  <ListFilter className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('viewList')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Clean Trade Filter Strip (All 17 Categories + All Services) */}
          <div className="flex items-center gap-1 overflow-x-auto pt-1 scrollbar-none">
            {[
              { id: '', slug: '', label: language === 'bn' ? 'সকল সেবা' : 'All Services' },
              ...allCategories.map((c) => ({
                id: c.id,
                slug: c.slug,
                label: getLocalizedCategoryName(c, language),
              })),
            ].map((item) => {
              const isMatch = item.id === '' ? !categoryId : categoryId === item.id || categoryId === item.slug;
              return (
                <button
                  key={item.id || 'all'}
                  type="button"
                  onClick={() => {
                    setCategoryId(item.id);
                    setPage(1);
                    if (item.id === '') {
                      setQuery('');
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-colors cursor-pointer ${isMatch
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 font-medium'
                    }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-[1850px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex-1 w-full">
        {/* VIEW 1: Split View (Map gets dominant width: 60-65%) */}
        {viewMode === 'split' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Electrician Results List */}
            <div className="lg:col-span-5 xl:col-span-4 flex flex-col order-2 lg:order-1">
              {renderResultsHeader()}

              {loading ? (
                <LoadingSpinner label={t('searchingElectricians')} className="my-16" />
              ) : electricians.length === 0 ? (
                renderEmptyResults()
              ) : (
                <div className="space-y-4 lg:max-h-[calc(100vh-210px)] lg:overflow-y-auto lg:pr-1">
                  {electricians.map(renderElectricianCard)}
                  {renderLoadMoreButton()}
                </div>
              )}
            </div>

            {/* Right Column: Big Interactive Map (Responsive mobile height, dominant desktop 60%-67% width) */}
            <div className="lg:col-span-7 xl:col-span-8 h-[340px] sm:h-[450px] lg:h-[calc(100vh-140px)] min-h-[300px] lg:min-h-[600px] relative lg:sticky lg:top-36 order-1 lg:order-2">
              <ElectricianMap
                center={[lat, lng]}
                radiusKm={radius}
                electricians={electricians}
                onLocationChange={handleMapLocationChange}
                isLocationFixed={isDeviceLocationFixed}
                onSetLocationFixed={setIsDeviceLocationFixed}
              />
            </div>
          </div>
        )}

        {/* VIEW 2: Full Map View (100% full width and height with floating electrician quick-cards) */}
        {viewMode === 'map' && (
          <div className="relative w-full h-[calc(100dvh-180px)] sm:h-[calc(100vh-140px)] min-h-[420px] sm:min-h-[680px]">
            <ElectricianMap
              center={[lat, lng]}
              radiusKm={radius}
              electricians={electricians}
              onLocationChange={handleMapLocationChange}
              isLocationFixed={isDeviceLocationFixed}
              onSetLocationFixed={setIsDeviceLocationFixed}
            />

            {/* Floating Bottom Quick-Cards Rail */}
            {electricians.length > 0 && (
              <div className="absolute bottom-6 left-4 right-4 z-20 pointer-events-none">
                <div className="max-w-4xl mx-auto flex items-center gap-3 overflow-x-auto pb-2 px-2 scrollbar-none pointer-events-auto">
                  {electricians.slice(0, 6).map((elec) => (
                    <div
                      key={elec.id}
                      className="shrink-0 w-72 p-3.5 rounded-2xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          name={elec.user?.name}
                          avatarUrl={elec.user?.avatarUrl}
                          className="w-10 h-10 rounded-xl text-xs"
                        />
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{elec.user?.name}</h4>
                          <div className="flex items-center gap-1 text-[11px] text-amber-500">
                            <span>
                              {elec.reviewCount && elec.reviewCount > 0
                                ? `★ ${Number(elec.ratingAverage || 0).toFixed(1)}`
                                : (language === 'bn' ? 'নতুন' : 'New')}
                            </span>
                            <span className="text-slate-400 dark:text-slate-400">• ৳{elec.hourlyRate}{t('hourlyRate')}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleInitiateBooking(elec)}
                        className="px-3 py-1.5 rounded-xl bg-volt-600 text-white font-bold text-[11px] hover:bg-volt-500 shrink-0 shadow-sm"
                      >
                        {t('bookDirect')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* VIEW 3: List Only View */}
        {viewMode === 'list' && (
          <div className="max-w-4xl mx-auto flex flex-col">
            {renderResultsHeader()}

            {loading ? (
              <LoadingSpinner label={t('searchingElectricians')} className="my-16" />
            ) : electricians.length === 0 ? (
              renderEmptyResults()
            ) : (
              <div className="space-y-4">
                {electricians.map(renderElectricianCard)}
                {renderLoadMoreButton()}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Auth Requirement Prompt Modal */}
      <AuthRequiredModal
        isOpen={!!authRequiredElectrician}
        onClose={() => setAuthRequiredElectrician(null)}
        electrician={authRequiredElectrician}
        redirectUrl={authRequiredElectrician ? `/service-providers/${authRequiredElectrician.id}?openBooking=true` : undefined}
        onLoginSuccess={() => {
          const elec = authRequiredElectrician;
          setAuthRequiredElectrician(null);
          if (elec) {
            setBookingElectrician(elec);
          }
        }}
      />

      {/* 4-Step Booking Modal */}
      {bookingElectrician && (
        <BookingWizardModal
          electrician={bookingElectrician}
          isOpen={!!bookingElectrician}
          onClose={() => setBookingElectrician(null)}
          onSuccess={handleBookingSuccess}
        />
      )}
    </div>
  );
};
