import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, useMap, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import { Navigation, Phone, MessageSquare, Play, Pause, RotateCcw, ShieldCheck, ChevronUp, ChevronDown } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';
import { BookingStatus } from '../../types';
import { UserAvatar } from '../common/UserAvatar';
import { calculateDistanceKm } from '../../utils/distance';

interface LiveTrackingMapProps {
  electricianLocation: [number, number];
  customerLocation: [number, number];
  electricianName: string;
  electricianPhone?: string;
  electricianAvatar?: string;
  customerName?: string;
  customerPhone?: string;
  customerAvatar?: string;
  customerAddress: string;
  bookingStatus: BookingStatus;
  isEmergency?: boolean;
  onOpenChat?: () => void;
  className?: string;
}

// Map bounds adjuster (only re-fits when endpoint coordinates change)
const BoundsAdjuster: React.FC<{ p1: [number, number]; p2: [number, number] }> = ({ p1, p2 }) => {
  const map = useMap();
  const [lat1, lng1] = p1;
  const [lat2, lng2] = p2;
  useEffect(() => {
    try {
      const bounds = L.latLngBounds([
        [lat1, lng1],
        [lat2, lng2],
      ]);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
    } catch {
      // ignore
    }
  }, [map, lat1, lng1, lat2, lng2]);
  return null;
};

const createElectricianMotorbikeIcon = (avatarUrl?: string) => {
  return L.divIcon({
    className: 'custom-pro-tracking-icon',
    html: `
      <div style="position: relative; width: 44px; height: 44px;">
        <div style="
          position: absolute;
          inset: -8px;
          border-radius: 50%;
          background: rgba(245, 158, 11, 0.35);
          animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;
        "></div>
        <div style="
          position: relative;
          width: 44px;
          height: 44px;
          border-radius: 50%;
          border: 3px solid #f59e0b;
          box-shadow: 0 4px 15px rgba(245, 158, 11, 0.6);
          overflow: hidden;
          background: #0f172a;
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          ${avatarUrl
        ? `<img src="${avatarUrl}" style="width: 100%; height: 100%; object-fit: cover;" />`
        : `<span style="font-size: 20px;">🛵</span>`
      }
        </div>
        <div style="
          position: absolute;
          bottom: -4px;
          right: -4px;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #10b981;
          border: 2px solid #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
        ">⚡</div>
      </div>
    `,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
};

const createHomeIcon = () => {
  return L.divIcon({
    className: 'custom-home-tracking-icon',
    html: `
      <div style="
        position: relative;
        width: 36px;
        height: 36px;
        background: #0284c7;
        color: #ffffff;
        border: 3px solid #ffffff;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 14px rgba(2, 132, 199, 0.7);
      ">
        <svg style="transform: rotate(45deg); width: 18px; height: 18px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
          <polyline points="9 22 9 12 15 12 15 22"></polyline>
        </svg>
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
  });
};

interface TrackingActionsProps {
  callPhone?: string;
  callLabel: string;
  onOpenChat?: () => void;
  canChat: boolean;
  isBn: boolean;
  compact?: boolean;
}

/** Shared Call + Chat actions rendered beside the header name when minimized or in the footer when expanded. */
const TrackingActions: React.FC<TrackingActionsProps> = ({
  callPhone,
  callLabel,
  onOpenChat,
  canChat,
  isBn,
  compact = false,
}) => {
  const padClass = compact ? 'px-2.5 py-1 rounded-lg text-[11px]' : 'px-3.5 py-2 rounded-xl text-xs';
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {callPhone && (
        <a
          href={`tel:${callPhone}`}
          className={`${padClass} bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold inline-flex items-center gap-1 shadow-xs transition-all`}
        >
          <Phone className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
          <span>{callLabel}</span>
        </a>
      )}

      {onOpenChat && (
        <button
          type="button"
          disabled={!canChat}
          onClick={() => canChat && onOpenChat()}
          title={
            canChat
              ? undefined
              : isBn
                ? 'কাজ গ্রহণ করার পর চ্যাট চালু হবে'
                : 'Chat unlocks after the booking is accepted'
          }
          className={
            canChat
              ? `${padClass} bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold inline-flex items-center gap-1 transition-all border border-slate-300 dark:border-slate-700 cursor-pointer`
              : `${padClass} bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-bold inline-flex items-center gap-1 border border-slate-300/70 dark:border-slate-700 opacity-60 cursor-not-allowed`
          }
        >
          <MessageSquare className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} ${canChat ? 'text-volt-500' : 'text-slate-400'} shrink-0`} />
          <span>{isBn ? 'চ্যাট' : 'Chat'}</span>
        </button>
      )}
    </div>
  );
};

export const LiveTrackingMap: React.FC<LiveTrackingMapProps> = ({
  electricianLocation,
  customerLocation,
  electricianName,
  electricianPhone,
  electricianAvatar,
  customerName,
  customerPhone,
  customerAvatar,
  customerAddress,
  bookingStatus,
  isEmergency = false,
  onOpenChat,
  className = '',
}) => {
  const { t, language } = useLanguage();
  const isBn = language === 'bn';
  const { isElectrician } = useAuth();

  const initialProgress =
    bookingStatus === 'IN_PROGRESS' || bookingStatus === 'COMPLETED'
      ? 1
      : bookingStatus === 'ON_THE_WAY'
        ? 0.15
        : 0;

  const [progress, setProgress] = useState<number>(initialProgress);
  const [isSimulating, setIsSimulating] = useState<boolean>(bookingStatus === 'ON_THE_WAY');
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Keep simulation & progress synced when bookingStatus updates live
  useEffect(() => {
    if (bookingStatus === 'IN_PROGRESS' || bookingStatus === 'COMPLETED') {
      setProgress(1);
      setIsSimulating(false);
    } else if (bookingStatus === 'ON_THE_WAY') {
      setProgress((prev) => (prev >= 0.98 ? 0.15 : prev));
      setIsSimulating(true);
    } else {
      setProgress(0);
      setIsSimulating(false);
    }
  }, [bookingStatus]);

  const motorbikeIcon = useMemo(
    () => createElectricianMotorbikeIcon(electricianAvatar),
    [electricianAvatar]
  );
  const homeIcon = useMemo(() => createHomeIcon(), []);

  const totalDistanceKm = Math.max(
    0.2,
    calculateDistanceKm(
      electricianLocation[0],
      electricianLocation[1],
      customerLocation[0],
      customerLocation[1]
    ) * 1.25
  );

  // Average city traffic speed ~18 km/h in Dhaka
  const baseMinutes = Math.max(3, Math.round((totalDistanceKm / 18) * 60));
  const remainingDistance = Math.max(0, totalDistanceKm * (1 - progress));
  const remainingMinutes = Math.max(1, Math.round(baseMinutes * (1 - progress)));
  const hasArrived = progress >= 0.98 || bookingStatus === 'IN_PROGRESS' || bookingStatus === 'COMPLETED';

  // Live interpolated location of the moving technician
  const currentProLat =
    electricianLocation[0] + (customerLocation[0] - electricianLocation[0]) * progress;
  const currentProLng =
    electricianLocation[1] + (customerLocation[1] - electricianLocation[1]) * progress;

  // Real-time animation stepper
  useEffect(() => {
    if (isSimulating && !hasArrived) {
      timerRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 0.98) {
            if (timerRef.current) clearInterval(timerRef.current);
            setIsSimulating(false);
            return 1.0;
          }
          return Math.min(1.0, prev + 0.04);
        });
      }, 1800);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isSimulating, hasArrived]);

  const toggleSimulation = () => {
    if (hasArrived) {
      setProgress(0.1);
      setIsSimulating(true);
    } else {
      setIsSimulating((prev) => !prev);
    }
  };

  const handleReset = () => {
    setProgress(0.1);
    setIsSimulating(true);
  };

  // Display counterpart identity in header based on who is viewing
  const headerName = isElectrician ? customerName || (isBn ? 'গ্রাহক' : 'Customer') : electricianName;
  const headerAvatar = isElectrician ? customerAvatar : electricianAvatar;

  const getHeaderStatusText = () => {
    if (bookingStatus === 'PENDING') {
      return isBn ? 'প্রোভাইডারের অনুমোদনের অপেক্ষায়' : 'Awaiting provider acceptance';
    }
    if (isElectrician) {
      if (bookingStatus === 'COMPLETED') return isBn ? 'কাজ সম্পন্ন হয়েছে' : 'Job completed';
      if (bookingStatus === 'IN_PROGRESS') return isBn ? 'গ্রাহকের লোকেশনে কাজ চলছে' : 'Working at customer site';
      if (hasArrived) return isBn ? 'গ্রাহকের লোকেশনে পৌঁছেছেন' : 'Arrived at customer location';
      if (bookingStatus === 'ON_THE_WAY') return isBn ? 'গ্রাহকের ঠিকানায় যাচ্ছেন' : 'En route to customer';
      return isBn ? 'যাত্রা শুরুর অপেক্ষায়' : 'Ready for dispatch';
    }
    if (bookingStatus === 'IN_PROGRESS' || bookingStatus === 'COMPLETED') return t('technicianWorking');
    if (hasArrived) return t('technicianArrived');
    if (bookingStatus === 'ACCEPTED') return isBn ? 'বুকিং গৃহীত হয়েছে — যাত্রার প্রস্তুতি' : 'Accepted — preparing dispatch';
    return t('technicianEnRoute');
  };

  const isPending = bookingStatus === 'PENDING';
  const canChat = !isPending;
  const isFinished = bookingStatus === 'COMPLETED' || bookingStatus === 'CANCELLED';
  const safeCustomerPhone =
    customerPhone && !customerPhone.startsWith('[Protected') ? customerPhone : undefined;
  const safeElectricianPhone =
    electricianPhone && !electricianPhone.startsWith('[Protected') ? electricianPhone : undefined;
  const headerPhone = !isPending ? (isElectrician ? safeCustomerPhone : safeElectricianPhone) : undefined;

  return (
    <div className={`rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col ${className}`}>
      {/* Compact Top Status Header */}
      <div className={`px-3.5 py-2.5 sm:px-4 sm:py-3 ${isMinimized ? '' : 'border-b border-slate-200 dark:border-slate-800'} flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 bg-slate-50/50 dark:bg-slate-900/50`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative shrink-0">
            <UserAvatar
              name={headerName}
              avatarUrl={headerAvatar}
              className="w-9 h-9 rounded-xl border border-volt-500 shadow-xs text-xs"
            />
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">{headerName}</h3>
              {!isElectrician && <ShieldCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
              {isEmergency && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/30 text-[10px] font-extrabold">
                  {isBn ? 'জরুরি' : 'EMERGENCY'}
                </span>
              )}
              {isMinimized && (
                <TrackingActions
                  callPhone={!isFinished ? headerPhone : undefined}
                  callLabel={isBn ? 'কল' : 'Call'}
                  onOpenChat={onOpenChat}
                  canChat={canChat}
                  isBn={isBn}
                  compact
                />
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {getHeaderStatusText()}
            </p>
          </div>
        </div>

        {/* Compact ETA, Distance & Minimize Control */}
        <div className="flex flex-wrap items-center gap-1.5 sm:self-center w-full sm:w-auto justify-end">
          <div className="text-left sm:text-right px-2.5 py-1 rounded-lg bg-volt-500/10 border border-volt-500/30">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block leading-tight font-medium">
              {isPending ? (isBn ? 'অবস্থা' : 'Status') : hasArrived ? (isBn ? 'অবস্থা' : 'Status') : isBn ? 'সম্ভাব্য সময়' : 'Est. Arrival'}
            </span>
            <span className="text-xs font-extrabold text-volt-600 dark:text-volt-400 tabular-nums">
              {isPending
                ? isBn
                  ? 'অপেক্ষমান'
                  : 'Pending'
                : hasArrived
                  ? isBn
                    ? 'সাইটে পৌঁছেছেন'
                    : 'Arrived On Site'
                  : t('etaMinutes', { mins: remainingMinutes.toString() })}
            </span>
          </div>

          <div className="text-left sm:text-right px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block leading-tight font-medium">
              {isBn ? 'দূরত্ব' : 'Distance'}
            </span>
            <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
              {hasArrived ? '0.0 km' : `${remainingDistance.toFixed(1)} km`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsMinimized((prev) => !prev)}
            className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            title={isMinimized ? (isBn ? 'ম্যাপ দেখুন' : 'Expand map') : (isBn ? 'মিনিমাইজ করুন' : 'Minimize map')}
          >
            {isMinimized ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{isMinimized ? (isBn ? 'ম্যাপ' : 'Map') : (isBn ? 'ছোট করুন' : 'Minimize')}</span>
          </button>
        </div>
      </div>

      {/* Map View (collapsible) */}
      {!isMinimized && (
        <>
          <div className="relative isolate w-full h-[210px] sm:h-[250px] bg-slate-100 dark:bg-slate-950">
            <MapContainer
              center={currentProLat && currentProLng ? [currentProLat, currentProLng] : customerLocation}
              zoom={14}
              zoomControl={false}
              scrollWheelZoom={false}
              className="w-full h-full z-10"
            >
              <ZoomControl position="topright" />
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              <BoundsAdjuster p1={electricianLocation} p2={customerLocation} />

              {/* Dotted Route Polyline */}
              <Polyline
                positions={[
                  [currentProLat, currentProLng],
                  customerLocation,
                ]}
                pathOptions={{
                  color: '#0284c7',
                  weight: 4,
                  dashArray: '8, 8',
                  opacity: 0.8,
                }}
              />

              {/* Customer House Marker */}
              <Marker position={customerLocation} icon={homeIcon} />

              {/* Moving Electrician Motorbike Marker */}
              <Marker
                position={[currentProLat, currentProLng]}
                icon={motorbikeIcon}
              />
            </MapContainer>

            {/* Live Simulation Floating Controls (above Leaflet attribution) */}
            <div className="absolute bottom-7 left-3 right-3 z-[450] flex items-center justify-between pointer-events-none gap-2">
              <div className="px-3 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 shadow-md pointer-events-auto">
                <Navigation className="w-3.5 h-3.5 text-volt-500" />
                <span>
                  {bookingStatus === 'ON_THE_WAY'
                    ? (isBn ? 'ডেমো ট্র্যাকিং (নমুনা)' : 'Demo tracking (sample)')
                    : (isBn ? 'নির্ধারিত — কারিগর এখনো রওনা হননি' : 'Scheduled — provider has not started yet')}
                </span>
              </div>

              <div className="flex items-center gap-1.5 pointer-events-auto">
                {bookingStatus === 'ON_THE_WAY' && (
                  <button
                    type="button"
                    onClick={toggleSimulation}
                    className="px-3 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
                  >
                    {isSimulating ? (
                      <>
                        <Pause className="w-3.5 h-3.5 text-amber-500" />
                        <span className="hidden sm:inline">{isBn ? 'ডেমো থামান' : 'Pause Demo'}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 text-emerald-500" />
                        <span className="hidden sm:inline">{isBn ? 'ডেমো ট্র্যাকিং' : 'Demo tracking (sample)'}</span>
                      </>
                    )}
                  </button>
                )}

                {hasArrived && (
                  <button
                    type="button"
                    onClick={handleReset}
                    title="Re-run movement simulation"
                    className="p-1.5 rounded-xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-volt-500 shadow-md cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Action Bar Footer */}
          <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="truncate max-w-[220px] sm:max-w-xs">{customerAddress}</span>
            </div>

            <TrackingActions
              callPhone={!isFinished ? headerPhone : undefined}
              callLabel={isElectrician ? (isBn ? 'গ্রাহককে কল করুন' : 'Call Customer') : t('callTechnician')}
              onOpenChat={onOpenChat}
              canChat={canChat}
              isBn={isBn}
            />
          </div>
        </>
      )}
    </div>
  );
};
