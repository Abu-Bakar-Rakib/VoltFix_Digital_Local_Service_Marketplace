import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, useMap, useMapEvents, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import { Booking } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatBdDateTime, getBdStartOfToday } from '../../utils/dateTime';
import { findProviderQuote } from '../../utils/bookingUtils';
import { calculateDistanceKm } from '../../utils/distance';
import {
  MapPin,
  Wrench,
  Clock,
  Navigation,
  ArrowRight,
  Send,
  CheckCircle2,
  XCircle,
  Maximize2,
  Minimize2,
  User,
  Search,
  LocateFixed,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const createProviderBaseIcon = () => {
  return L.divIcon({
    className: 'custom-pro-base-icon',
    html: `
      <div style="position: relative; width: 40px; height: 40px;">
        <div style="
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: #111827;
          border: 2.5px solid #f59e0b;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #f59e0b;
        ">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
          </svg>
        </div>
      </div>
    `,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -20],
  });
};

const createCustomerJobIcon = (job: Booking, isSelected: boolean) => {
  const isEmergency = job.isEmergency;
  const isOpenRequest = job.type === 'OPEN_REQUEST';

  let borderColor = '#10b981';
  let strokeColor = '#10b981';
  if (isEmergency) {
    borderColor = '#e11d48';
    strokeColor = '#e11d48';
  } else if (isOpenRequest) {
    borderColor = '#6366f1';
    strokeColor = '#818cf8';
  }

  const ring = isSelected ? 'outline: 3px solid rgba(245, 158, 11, 0.65);' : '';
  const scale = isSelected ? 'transform: scale(1.12);' : '';

  return L.divIcon({
    className: 'custom-customer-job-icon',
    html: `
      <div style="position: relative; width: 34px; height: 34px; ${scale} transition: transform 150ms ease;">
        <div style="
          width: 34px;
          height: 34px;
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          background: #111827;
          border: 2.5px solid ${borderColor};
          ${ring}
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.32);
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <div style="transform: rotate(45deg); display: flex; align-items: center; justify-content: center;">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
          </div>
        </div>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -34],
  });
};

const MapResizer: React.FC<{ isFullscreen: boolean }> = ({ isFullscreen }) => {
  const map = useMap();
  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [map, isFullscreen]);
  return null;
};

const MapPanController: React.FC<{ targetCoords: [number, number] | null }> = ({ targetCoords }) => {
  const map = useMap();
  const targetLat = targetCoords?.[0];
  const targetLng = targetCoords?.[1];
  useEffect(() => {
    if (typeof targetLat === 'number' && typeof targetLng === 'number' && !isNaN(targetLat) && !isNaN(targetLng)) {
      map.flyTo([targetLat, targetLng], map.getZoom(), { duration: 0.5 });
    }
  }, [targetLat, targetLng, map]);
  return null;
};

const MapInstanceCapture: React.FC<{ mapRef: React.MutableRefObject<L.Map | null> }> = ({ mapRef }) => {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
  }, [map, mapRef]);
  return null;
};

const BaseMapClickHandler: React.FC<{ enabled: boolean; onPick: (lat: number, lng: number) => void }> = ({
  enabled,
  onPick,
}) => {
  useMapEvents({
    click(e) {
      if (enabled) {
        onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    },
  });
  return null;
};

export interface CustomerWorkMapProps {
  providerLocation: [number, number];
  providerCity?: string;
  providerRadiusKm?: number;
  bookings: Booking[];
  openRequests: Booking[];
  selectedJobId?: string | null;
  onSelectJob?: (job: Booking) => void;
  onSubmitQuote?: (job: Booking) => void;
  onAcceptBooking?: (bookingId: string) => void;
  onRejectBooking?: (job: Booking) => void;
  onUpdateLocation?: (lat: number, lng: number) => Promise<void> | void;
  onChangeRadius?: (radiusKm: number) => Promise<void> | void;
  className?: string;
  height?: string;
}

const formatAddress = (job: Booking, isBn: boolean) => {
  if (!job.addressStreet || job.addressStreet.startsWith('[Protected')) {
    return `${job.addressCity || 'Dhaka'} (${isBn ? 'নিশ্চিত হলে ঠিকানা দেখাবে' : 'Area pin until accepted'})`;
  }
  return `${job.addressStreet}, ${job.addressCity}`;
};

export interface CustomerWorkMapStateProps {
  providerLocation: [number, number];
  providerRadiusKm?: number;
  bookings: Booking[];
  openRequests: Booking[];
  selectedJobId?: string | null;
  onUpdateLocation?: (lat: number, lng: number) => Promise<void> | void;
}

export function useCustomerWorkMap({
  providerLocation,
  providerRadiusKm = 15,
  bookings,
  openRequests,
  selectedJobId,
  onUpdateLocation,
}: CustomerWorkMapStateProps) {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [filterType, setFilterType] = useState<'ALL' | 'DIRECT' | 'OPEN_REQUEST' | 'EMERGENCY'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [withinRadiusOnly, setWithinRadiusOnly] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [liveLocation, setLiveLocation] = useState<[number, number]>(providerLocation);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [activeCoords, setActiveCoords] = useState<[number, number] | null>(null);
  const [isSettingLocation, setIsSettingLocation] = useState(false);
  const [showManualPicker, setShowManualPicker] = useState(false);

  useEffect(() => {
    setLiveLocation(providerLocation);
  }, [providerLocation[0], providerLocation[1]]);

  const validJobs = useMemo(() => {
    const startOfToday = getBdStartOfToday();

    const seen = new Set<string>();
    const all = [...bookings, ...openRequests].filter((job) => {
      if (seen.has(job.id)) return false;
      seen.add(job.id);
      return true;
    });

    return all
      .filter((job) => {
        if (job.status === 'COMPLETED' || job.status === 'CANCELLED') {
          return false;
        }
        if (job.status === 'PENDING' && job.scheduledAt) {
          const scheduled = new Date(job.scheduledAt);
          if (!isNaN(scheduled.getTime()) && scheduled < startOfToday) {
            return false;
          }
        }
        const lat = job.addressLat;
        const lng = job.addressLng;
        return typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng) && lat !== 0;
      })
      .map((job) => ({
        job,
        distanceKm: calculateDistanceKm(liveLocation[0], liveLocation[1], job.addressLat, job.addressLng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [bookings, openRequests, liveLocation]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return validJobs.filter(({ job, distanceKm }) => {
      if (withinRadiusOnly && distanceKm > providerRadiusKm) return false;
      if (filterType === 'DIRECT' && job.type !== 'DIRECT') return false;
      if (filterType === 'OPEN_REQUEST' && job.type !== 'OPEN_REQUEST') return false;
      if (filterType === 'EMERGENCY' && !job.isEmergency) return false;
      if (q) {
        const customerName = (job.customer?.name || '').toLowerCase();
        const desc = (job.problemDescription || '').toLowerCase();
        const city = (job.addressCity || '').toLowerCase();
        const street = job.addressStreet?.startsWith('[Protected') ? '' : (job.addressStreet || '').toLowerCase();
        if (!customerName.includes(q) && !desc.includes(q) && !city.includes(q) && !street.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [validJobs, filterType, searchQuery, withinRadiusOnly, providerRadiusKm]);

  useEffect(() => {
    if (selectedJobId) {
      const match = validJobs.find(({ job }) => job.id === selectedJobId);
      if (match) {
        setActiveCoords([match.job.addressLat, match.job.addressLng]);
      }
    }
  }, [selectedJobId, validJobs]);

  const selectedEntry = useMemo(
    () => validJobs.find(({ job }) => job.id === selectedJobId) || null,
    [validJobs, selectedJobId]
  );

  const emergencyCount = useMemo(() => validJobs.filter(({ job }) => job.isEmergency).length, [validJobs]);
  const directCount = useMemo(() => validJobs.filter(({ job }) => job.type === 'DIRECT').length, [validJobs]);
  const openCount = useMemo(() => validJobs.filter(({ job }) => job.type === 'OPEN_REQUEST').length, [validJobs]);

  const handleSetManualLocation = async (nextLat: number, nextLng: number, areaLabel?: string) => {
    setLiveLocation([nextLat, nextLng]);
    setActiveCoords([nextLat, nextLng]);
    setIsSettingLocation(false);
    setShowManualPicker(false);
    try {
      if (onUpdateLocation) {
        await onUpdateLocation(nextLat, nextLng);
      }
      setLocationNotice(
        areaLabel
          ? isBn
            ? `অবস্থান সেট করা হয়েছে: ${areaLabel}`
            : `Location set to ${areaLabel}`
          : isBn
            ? 'আপনার অবস্থান ম্যাপে সেট করা হয়েছে'
            : 'Manual location updated on map'
      );
    } catch {
      setLocationNotice(isBn ? 'অবস্থান আপডেট হয়েছে (শুধু ম্যাপ)' : 'Updated map base location');
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setIsSettingLocation(true);
      setLocationNotice(
        isBn
          ? 'জিপিএস চালু নেই — মাউস দিয়ে জুম করে পিন ঠিক অবস্থানে এনে Set চাপুন'
          : 'GPS unavailable — zoom & move the map to place the pin, then click Set'
      );
      return;
    }
    setLocating(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setIsSettingLocation(false);
        setLiveLocation([nextLat, nextLng]);
        setActiveCoords([nextLat, nextLng]);
        try {
          if (onUpdateLocation) {
            await onUpdateLocation(nextLat, nextLng);
          }
          setLocationNotice(
            isBn ? 'আপনার বর্তমান জিপিএস অবস্থান সেট করা হয়েছে' : 'Updated to your current GPS location'
          );
        } catch {
          setLocationNotice(isBn ? 'অবস্থান আপডেট হয়েছে (শুধু ম্যাপ)' : 'Centered map on your current GPS location');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setIsSettingLocation(true);
        setLocationNotice(
          isBn
            ? 'লোকেশন অনুমতি মেলেনি — মাউস দিয়ে জুম করে পিন ঠিক অবস্থানে এনে Set চাপুন'
            : 'Location permission not granted — zoom & move map to place the pin, then click Set'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return {
    filterType,
    setFilterType,
    searchQuery,
    setSearchQuery,
    withinRadiusOnly,
    setWithinRadiusOnly,
    isFullscreen,
    setIsFullscreen,
    liveLocation,
    locating,
    locationNotice,
    setLocationNotice,
    activeCoords,
    setActiveCoords,
    isSettingLocation,
    setIsSettingLocation,
    showManualPicker,
    setShowManualPicker,
    validJobs,
    filteredJobs,
    selectedEntry,
    emergencyCount,
    directCount,
    openCount,
    handleUseMyLocation,
    handleSetManualLocation,
  };
}

export type CustomerWorkMapState = ReturnType<typeof useCustomerWorkMap>;

interface QuoteActionButtonProps {
  job: Booking;
  providerId?: string;
  onSubmitQuote?: (job: Booking) => void;
  isBn: boolean;
  compact?: boolean;
}

const QuoteActionButton: React.FC<QuoteActionButtonProps> = ({
  job,
  providerId,
  onSubmitQuote,
  isBn,
  compact = true,
}) => {
  if (job.type !== 'OPEN_REQUEST' || !onSubmitQuote) return null;
  const myQuote = findProviderQuote(job, providerId);
  const sizeClass = compact ? 'h-7 px-2.5' : 'flex-1 h-8 px-2.5';

  if (myQuote) {
    return (
      <span
        className={`${sizeClass} rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1 select-none`}
      >
        <CheckCircle2 className="w-3 h-3 stroke-[1.75] shrink-0" />
        <span>
          {isBn
            ? `পাঠানো হয়েছে (৳${myQuote.estimatedPrice})`
            : `Already sent (৳${myQuote.estimatedPrice})`}
        </span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSubmitQuote(job)}
      className={`${sizeClass} rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer`}
    >
      <Send className="w-3 h-3 stroke-[1.5]" />
      <span>{isBn ? 'কোট পাঠান' : 'Send quote'}</span>
    </button>
  );
};

interface CustomerJobOptionsPanelProps {
  state: CustomerWorkMapState;
  providerId?: string;
  providerRadiusKm?: number;
  selectedJobId?: string | null;
  onSelectJob?: (job: Booking) => void;
  onSubmitQuote?: (job: Booking) => void;
  onAcceptBooking?: (bookingId: string) => void;
  onRejectBooking?: (job: Booking) => void;
  onChangeRadius?: (radiusKm: number) => Promise<void> | void;
  className?: string;
}

export const CustomerJobOptionsPanel: React.FC<CustomerJobOptionsPanelProps> = ({
  state,
  providerId,
  providerRadiusKm = 15,
  selectedJobId,
  onSelectJob,
  onSubmitQuote,
  onAcceptBooking,
  onRejectBooking,
  onChangeRadius,
  className = '',
}) => {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const [savingRadius, setSavingRadius] = useState(false);
  const {
    filterType,
    setFilterType,
    searchQuery,
    setSearchQuery,
    withinRadiusOnly,
    setWithinRadiusOnly,
    setActiveCoords,
    validJobs,
    filteredJobs,
    emergencyCount,
    directCount,
    openCount,
  } = state;

  return (
    <div className={`rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-white/[0.08] shadow-xs p-3.5 flex flex-col gap-3 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-bold text-slate-900 dark:text-white">
            {isBn ? 'নিকটস্থ কাজ' : 'Nearby Jobs'}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {validJobs.length === 0
              ? isBn
                ? 'এই মুহূর্তে কোনো কাজ নেই'
                : '0 active jobs'
              : isBn
                ? `${filteredJobs.length}টি কাজ • ${providerRadiusKm} কিমি`
                : `${filteredJobs.length} active • ${providerRadiusKm} km`}
          </p>
        </div>
      </div>

      {onChangeRadius && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {isBn ? 'দূরত্ব' : 'Distance'}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {[5, 10, 15, 25, 50].map((km) => {
              const active = Math.round(providerRadiusKm) === km;
              return (
                <button
                  key={km}
                  type="button"
                  disabled={savingRadius}
                  onClick={async () => {
                    setSavingRadius(true);
                    try {
                      await onChangeRadius(km);
                      setWithinRadiusOnly(true);
                    } finally {
                      setSavingRadius(false);
                    }
                  }}
                  className={`h-8 sm:h-6 px-2.5 sm:px-2 rounded-md text-[11px] font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-60 ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/[0.1]'
                  }`}
                >
                  {km} km
                </button>
              );
            })}
          </div>
        </div>
      )}

      {validJobs.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
          {isBn
            ? 'আশেপাশে নতুন গ্রাহক বা কাজ এলে এখানে দেখা যাবে।'
            : 'Nearby customers and open jobs will show up here.'}
        </p>
      ) : (
        <>
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 stroke-[1.5] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isBn ? 'এলাকা বা কাজ খুঁজুন' : 'Search area or job'}
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          {/* Simple Filter Row */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {[
                { id: 'ALL', label: isBn ? `সব (${validJobs.length})` : `All (${validJobs.length})` },
                { id: 'DIRECT', label: isBn ? `নির্ধারিত (${directCount})` : `Assigned (${directCount})` },
                { id: 'OPEN_REQUEST', label: isBn ? `বিড (${openCount})` : `Bids (${openCount})` },
                ...(emergencyCount > 0
                  ? [{ id: 'EMERGENCY', label: isBn ? `জরুরি (${emergencyCount})` : `Urgent (${emergencyCount})` }]
                  : []),
              ].map((f) => {
                const active = filterType === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterType(f.id as any)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer tabular-nums ${active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
                      }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setWithinRadiusOnly((prev) => !prev)}
              className={`h-7 px-2 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer tabular-nums ${withinRadiusOnly
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                : 'bg-transparent border-slate-200 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
            >
              {isBn ? `≤ ${providerRadiusKm} কিমি` : `≤ ${providerRadiusKm} km`}
            </button>
          </div>

          {/* Scrollable Customer Cards List */}
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {filteredJobs.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {isBn ? 'কোনো মিল পাওয়া যায়নি' : 'No matching jobs found'}
              </p>
            ) : (
              filteredJobs.map(({ job, distanceKm }) => {
                const isSelected = selectedJobId === job.id;
                const statusDotColor = job.isEmergency
                  ? 'bg-rose-500'
                  : job.type === 'OPEN_REQUEST'
                    ? 'bg-indigo-500'
                    : 'bg-emerald-500';
                const statusLabel = job.isEmergency
                  ? isBn
                    ? 'জরুরি'
                    : 'Urgent'
                  : job.type === 'OPEN_REQUEST'
                    ? isBn
                      ? 'উন্মুক্ত বিড'
                      : 'Open bid'
                    : isBn
                      ? 'নির্ধারিত'
                      : 'Assigned';

                return (
                  <div
                    key={job.id}
                    onClick={() => {
                      if (onSelectJob) onSelectJob(job);
                      setActiveCoords([job.addressLat, job.addressLng]);
                    }}
                    className={`p-3 rounded-xl border cursor-pointer transition-colors space-y-2 ${isSelected
                      ? 'bg-slate-100/90 dark:bg-white/[0.07] border-amber-500/70'
                      : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/70 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/[0.14]'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotColor}`} />
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {job.customer?.name || (isBn ? 'গ্রাহক' : 'Customer')}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          {statusLabel}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-medium text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                        {distanceKm.toFixed(1)} km
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                      {job.problemDescription}
                    </p>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 stroke-[1.5] shrink-0" />
                        <span className="truncate">{formatAddress(job, isBn)}</span>
                      </span>
                      <span className="font-mono tabular-nums shrink-0">#{job.bookingNumber}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                      <QuoteActionButton
                        job={job}
                        providerId={providerId}
                        onSubmitQuote={onSubmitQuote}
                        isBn={isBn}
                        compact
                      />

                      {job.type === 'DIRECT' && job.status === 'PENDING' && onAcceptBooking && (
                        <button
                          type="button"
                          onClick={() => onAcceptBooking(job.id)}
                          className="h-7 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3 stroke-[1.5]" />
                          <span>{isBn ? 'গ্রহণ করুন' : 'Accept'}</span>
                        </button>
                      )}

                      {job.type === 'DIRECT' && job.status === 'PENDING' && onRejectBooking && (
                        <button
                          type="button"
                          onClick={() => onRejectBooking(job)}
                          className="h-7 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3 h-3 stroke-[1.5]" />
                          <span>{isBn ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                        </button>
                      )}

                      {job.type === 'DIRECT' && (
                        <Link
                          to={`/bookings/${job.id}`}
                          className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-medium flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                        >
                          <span>{isBn ? 'পরিচালনা' : 'Manage'}</span>
                          <ArrowRight className="w-3 h-3 stroke-[1.5]" />
                        </Link>
                      )}

                      <a
                        href={
                          job.addressStreet && !job.addressStreet.startsWith('[Protected')
                            ? `https://maps.google.com/?q=${encodeURIComponent(`${job.addressStreet} ${job.addressCity}`)}`
                            : `https://maps.google.com/?q=${job.addressLat},${job.addressLng}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-medium flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors ml-auto"
                      >
                        <Navigation className="w-3 h-3 stroke-[1.5]" />
                        <span>{isBn ? 'দিকনির্দেশনা' : 'Directions'}</span>
                      </a>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
};

interface CustomerWorkMapCanvasProps {
  state: CustomerWorkMapState;
  providerId?: string;
  providerCity?: string;
  providerRadiusKm?: number;
  selectedJobId?: string | null;
  onSelectJob?: (job: Booking) => void;
  onSubmitQuote?: (job: Booking) => void;
  onAcceptBooking?: (bookingId: string) => void;
  onRejectBooking?: (job: Booking) => void;
  height?: string;
  className?: string;
}

export const CustomerWorkMapCanvas: React.FC<CustomerWorkMapCanvasProps> = ({
  state,
  providerId,
  providerCity = 'Dhaka',
  providerRadiusKm = 15,
  selectedJobId,
  onSelectJob,
  onSubmitQuote,
  onAcceptBooking,
  onRejectBooking,
  height = '580px',
  className = '',
}) => {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const mapInstanceRef = useRef<L.Map | null>(null);
  const {
    isFullscreen,
    setIsFullscreen,
    liveLocation,
    locating,
    locationNotice,
    setLocationNotice,
    activeCoords,
    setActiveCoords,
    filteredJobs,
    selectedEntry,
    isSettingLocation,
    setIsSettingLocation,
    handleUseMyLocation,
    handleSetManualLocation,
  } = state;

  const handleConfirmCenterPin = () => {
    const center = mapInstanceRef.current?.getCenter();
    if (center) {
      handleSetManualLocation(Number(center.lat.toFixed(6)), Number(center.lng.toFixed(6)));
    } else {
      setIsSettingLocation(false);
    }
  };

  return (
    <div
      className={`${
        isFullscreen
          ? 'fixed inset-2 sm:inset-4 z-50 h-[calc(100dvh-1rem)] sm:h-[calc(100dvh-2rem)] rounded-2xl shadow-2xl'
          : `relative isolate rounded-2xl ${height === '580px' ? 'h-[360px] sm:h-[460px] lg:h-[580px]' : ''}`
      } overflow-hidden border border-slate-200/80 dark:border-white/[0.08] bg-slate-900 ${className}`}
      style={!isFullscreen && height !== '580px' ? { height } : undefined}
    >
      {/* Top Overlay Controls Bar (wrapping prevents overlap on narrow screens) */}
      <div className="absolute top-3 left-3 right-3 z-[400] flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        {isSettingLocation ? (
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 text-white border border-amber-500/60 text-[11px] sm:text-xs font-medium shadow-lg flex flex-wrap items-center gap-2 pointer-events-auto max-w-full">
            <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="leading-snug">
              {isBn
                ? 'মাউস দিয়ে জুম করে পিন ঠিক অবস্থানে এনে Set চাপুন'
                : 'Zoom & move map to place pin, then set'}
            </span>
            <div className="flex items-center gap-1 ml-auto">
              <button
                type="button"
                onClick={handleConfirmCenterPin}
                className="px-3 py-1 sm:px-2.5 sm:py-0.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer shrink-0 transition-colors"
              >
                {isBn ? 'সেট করুন' : 'Set'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSettingLocation(false);
                  setLocationNotice(null);
                }}
                className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer shrink-0"
                aria-label="Cancel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : locationNotice ? (
          <div className="px-2.5 py-1.5 rounded-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-700 dark:text-slate-200 shadow-sm flex items-center gap-2 pointer-events-auto max-w-xs sm:max-w-sm">
            <span className="truncate">{locationNotice}</span>
            <button
              type="button"
              onClick={() => setLocationNotice(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-white shrink-0 cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <span />
        )}

        {/* Top-Right Controls: GPS + Fullscreen */}
        <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 pointer-events-auto ml-auto">
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locating}
            className="h-8 px-2.5 sm:px-3 rounded-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-amber-500 text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 shadow-xs"
            title={isBn ? 'আপনার বর্তমান জিপিএস অবস্থান ব্যবহার করুন' : 'Use actual GPS location'}
          >
            <LocateFixed className={`w-3.5 h-3.5 text-amber-500 ${locating ? 'animate-spin' : ''}`} />
            <span>{locating ? (isBn ? 'খুঁজছে...' : 'Locating...') : isBn ? 'জিপিএস' : 'GPS'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="h-8 w-8 rounded-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-amber-500 flex items-center justify-center cursor-pointer transition-colors shadow-xs"
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen map'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 stroke-[1.5]" /> : <Maximize2 className="w-3.5 h-3.5 stroke-[1.5]" />}
          </button>
        </div>
      </div>

      {/* Fixed Center Pin Overlay (when GPS permission wasn't granted) */}
      {isSettingLocation && (
        <div className="absolute inset-0 z-[390] pointer-events-none flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white shadow-md" />
            <div className="absolute bottom-1 flex flex-col items-center drop-shadow-md">
              <div className="w-9 h-9 rounded-full bg-slate-900 border-2 border-amber-500 flex items-center justify-center text-amber-400 shadow-lg">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="w-0.5 h-2.5 bg-amber-500" />
            </div>
          </div>
        </div>
      )}

      <MapContainer
        center={liveLocation}
        zoom={12}
        zoomControl={false}
        className="w-full h-full z-0"
        scrollWheelZoom={true}
      >
        <ZoomControl position="bottomright" />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapResizer isFullscreen={isFullscreen} />
        <MapInstanceCapture mapRef={mapInstanceRef} />
        <MapPanController targetCoords={activeCoords} />
        <BaseMapClickHandler enabled={isSettingLocation} onPick={(newLat, newLng) => setActiveCoords([newLat, newLng])} />

        {/* Service Provider Base / Live GPS (Draggable for manual relocation) */}
        <Marker
          position={liveLocation}
          icon={createProviderBaseIcon()}
          draggable={true}
          eventHandlers={{
            dragend: (e) => {
              const pos = e.target.getLatLng();
              handleSetManualLocation(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
            },
          }}
        >
          <Popup className="custom-leaflet-popup">
            <div className="p-2 text-slate-900 dark:text-white space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <Wrench className="w-3.5 h-3.5 stroke-[1.5]" />
                <span>{isBn ? 'আপনার সার্ভিস অবস্থান' : 'Your service location'}</span>
              </div>
              <p className="text-xs font-medium">{providerCity}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {isBn ? `±${providerRadiusKm} কিমি কভারেজ` : `±${providerRadiusKm} km coverage radius`}
              </p>
            </div>
          </Popup>
        </Marker>

        <Circle
          center={liveLocation}
          radius={providerRadiusKm * 1000}
          pathOptions={{
            color: '#f59e0b',
            fillColor: '#f59e0b',
            fillOpacity: 0.04,
            weight: 1.5,
            dashArray: '6, 6',
          }}
        />

        {/* Connector line to selected customer */}
        {selectedEntry && (
          <Polyline
            positions={[liveLocation, [selectedEntry.job.addressLat, selectedEntry.job.addressLng]]}
            pathOptions={{ color: '#f59e0b', weight: 2, dashArray: '5, 6', opacity: 0.85 }}
          />
        )}

        {/* Customer Job Markers */}
        {filteredJobs.map(({ job, distanceKm }) => {
          const lat = job.addressLat;
          const lng = job.addressLng;
          const isSelected = selectedJobId === job.id;

          return (
            <Marker
              key={job.id}
              position={[lat, lng]}
              icon={createCustomerJobIcon(job, isSelected)}
              eventHandlers={{
                click: () => {
                  if (onSelectJob) onSelectJob(job);
                  setActiveCoords([lat, lng]);
                },
              }}
            >
              <Popup className="custom-leaflet-popup min-w-[210px] sm:min-w-[260px] max-w-[80vw]">
                <div className="p-3 text-slate-900 dark:text-white space-y-2.5">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                    <span className="text-xs font-mono font-medium text-amber-600 dark:text-amber-400">
                      #{job.bookingNumber}
                    </span>
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {job.isEmergency
                        ? isBn
                          ? 'জরুরি'
                          : 'Urgent'
                        : job.type === 'OPEN_REQUEST'
                          ? isBn
                            ? 'উন্মুক্ত বিড'
                            : 'Open bid'
                          : isBn
                            ? 'নির্ধারিত অর্ডার'
                            : 'Assigned order'}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {job.problemDescription}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3 stroke-[1.5] shrink-0" />
                      <span>
                        {formatBdDateTime(job.scheduledAt)}
                      </span>
                    </p>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                        <User className="w-3.5 h-3.5 stroke-[1.5] text-slate-400" />
                        {job.customer?.name || (isBn ? 'গ্রাহকের ঠিকানা' : 'Customer site')}
                      </span>
                      <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                        {distanceKm.toFixed(1)} km
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 stroke-[1.5] text-amber-500 shrink-0 mt-0.5" />
                      <span className="break-words">{formatAddress(job, isBn)}</span>
                    </p>

                    {job.customerPhone && !job.customerPhone.startsWith('[Protected') && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isBn ? 'ফোন:' : 'Phone:'}{' '}
                        <a href={`tel:${job.customerPhone}`} className="text-amber-600 dark:text-amber-400 font-medium hover:underline">
                          {job.customerPhone}
                        </a>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={
                        job.addressStreet && !job.addressStreet.startsWith('[Protected')
                          ? `https://maps.google.com/?q=${encodeURIComponent(`${job.addressStreet} ${job.addressCity}`)}`
                          : `https://maps.google.com/?q=${lat},${lng}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
                    >
                      <Navigation className="w-3 h-3 stroke-[1.5]" />
                      <span>{isBn ? 'দিকনির্দেশনা' : 'Directions'}</span>
                    </a>

                    <QuoteActionButton
                      job={job}
                      providerId={providerId}
                      onSubmitQuote={onSubmitQuote}
                      isBn={isBn}
                      compact={false}
                    />

                    {job.type === 'DIRECT' && job.status === 'PENDING' && onAcceptBooking && (
                      <button
                        type="button"
                        onClick={() => onAcceptBooking(job.id)}
                        className="flex-1 h-8 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-3 h-3 stroke-[1.5]" />
                        <span>{isBn ? 'গ্রহণ করুন' : 'Accept'}</span>
                      </button>
                    )}

                    {job.type === 'DIRECT' && job.status === 'PENDING' && onRejectBooking && (
                      <button
                        type="button"
                        onClick={() => onRejectBooking(job)}
                        className="flex-1 h-8 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <XCircle className="w-3 h-3 stroke-[1.5]" />
                        <span>{isBn ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                      </button>
                    )}

                    {job.type === 'DIRECT' && (
                      <Link
                        to={`/bookings/${job.id}`}
                        className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
                      >
                        <span>{isBn ? 'পরিচালনা' : 'Manage'}</span>
                        <ArrowRight className="w-3 h-3 stroke-[1.5]" />
                      </Link>
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Bottom Quiet Legend */}
      <div className="absolute bottom-3 left-3 z-[400] pointer-events-none">
        <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-slate-300 pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span>{isBn ? 'আপনার অবস্থান' : 'Your location'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>{isBn ? 'নির্ধারিত কাজ' : 'Assigned'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-indigo-500" />
            <span>{isBn ? 'উন্মুক্ত বিড' : 'Open bid'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            <span>{isBn ? 'জরুরি' : 'Urgent'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const CustomerWorkMap: React.FC<CustomerWorkMapProps> = ({
  providerLocation,
  providerCity = 'Dhaka',
  providerRadiusKm = 15,
  bookings,
  openRequests,
  selectedJobId,
  onSelectJob,
  onSubmitQuote,
  onAcceptBooking,
  onRejectBooking,
  onUpdateLocation,
  onChangeRadius,
  className = '',
  height = '480px',
}) => {
  const state = useCustomerWorkMap({
    providerLocation,
    providerRadiusKm,
    bookings,
    openRequests,
    selectedJobId,
    onUpdateLocation,
  });

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      <CustomerWorkMapCanvas
        state={state}
        providerCity={providerCity}
        providerRadiusKm={providerRadiusKm}
        selectedJobId={selectedJobId}
        onSelectJob={onSelectJob}
        onSubmitQuote={onSubmitQuote}
        onAcceptBooking={onAcceptBooking}
        onRejectBooking={onRejectBooking}
        height={height}
      />
      <CustomerJobOptionsPanel
        state={state}
        providerRadiusKm={providerRadiusKm}
        selectedJobId={selectedJobId}
        onSelectJob={onSelectJob}
        onSubmitQuote={onSubmitQuote}
        onAcceptBooking={onAcceptBooking}
        onRejectBooking={onRejectBooking}
        onChangeRadius={onChangeRadius}
      />
    </div>
  );
};
