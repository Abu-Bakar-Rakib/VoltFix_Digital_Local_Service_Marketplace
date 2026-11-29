import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import { Booking } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  MapPin,
  Wrench,
  AlertTriangle,
  Clock,
  Navigation,
  ArrowRight,
  Send,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Filter,
  User,
  ShieldCheck,
  Compass,
} from 'lucide-react';
import { Link } from 'react-router-dom';

// Fix Leaflet marker icons in Vite
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Calculate Haversine distance in km
function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0.1, R * c);
}

// 1. Service Provider Base Marker Icon
const createProviderBaseIcon = () => {
  return L.divIcon({
    className: 'custom-pro-base-icon',
    html: `
      <div style="position: relative; width: 44px; height: 44px;">
        <div style="
          position: absolute;
          inset: -6px;
          border-radius: 50%;
          background: rgba(245, 158, 11, 0.35);
          animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;
        "></div>
        <div style="
          position: relative;
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: #0f172a;
          border: 3px solid #f59e0b;
          box-shadow: 0 4px 18px rgba(245, 158, 11, 0.7);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #f59e0b;
        ">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
          </svg>
          <span style="
            position: absolute;
            bottom: -8px;
            background: #f59e0b;
            color: #0f172a;
            font-size: 8px;
            font-weight: 900;
            padding: 1px 4px;
            border-radius: 4px;
            white-space: nowrap;
            letter-spacing: 0.5px;
            text-transform: uppercase;
          ">YOU</span>
        </div>
      </div>
    `,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -22],
  });
};

// 2. Customer Work Location Marker Icon
const createCustomerJobIcon = (job: Booking, isSelected: boolean) => {
  const isEmergency = job.isEmergency;
  const isOpenRequest = job.type === 'OPEN_REQUEST';

  let borderColor = '#10b981'; // Green for direct/assigned
  let bgColor = '#0f172a';
  let pinText = 'JOB';
  let badgeSvg = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path>
      <circle cx="12" cy="10" r="3"></circle>
    </svg>
  `;

  if (isEmergency) {
    borderColor = '#ef4444'; // Red for emergency
    pinText = 'URGENT';
    badgeSvg = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="#ef4444" stroke="#ef4444" stroke-width="1">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
      </svg>
    `;
  } else if (isOpenRequest) {
    borderColor = '#8b5cf6'; // Violet for open bids
    pinText = 'BID';
    badgeSvg = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="m3 11 18-5v12L3 14v-3z"></path>
        <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"></path>
      </svg>
    `;
  }

  const scale = isSelected ? 'transform: scale(1.18); z-index: 999;' : '';

  return L.divIcon({
    className: 'custom-customer-job-icon',
    html: `
      <div style="position: relative; width: 40px; height: 40px; ${scale} transition: transform 0.2s ease;">
        ${isEmergency
        ? `<div style="
                position: absolute;
                inset: -6px;
                border-radius: 50%;
                background: rgba(239, 68, 68, 0.4);
                animation: ping 1.2s cubic-bezier(0, 0, 0.2, 1) infinite;
              "></div>`
        : ''
      }
        <div style="
          position: relative;
          width: 40px;
          height: 40px;
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          background: ${bgColor};
          border: 3px solid ${borderColor};
          box-shadow: 0 4px 16px ${isEmergency ? 'rgba(239, 68, 68, 0.7)' : 'rgba(0,0,0,0.6)'};
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <div style="transform: rotate(45deg); display: flex; align-items: center; justify-content: center;">
            ${badgeSvg}
          </div>
        </div>
        <div style="
          position: absolute;
          top: -12px;
          left: 50%;
          transform: translateX(-50%);
          background: ${borderColor};
          color: #ffffff;
          font-size: 8px;
          font-weight: 900;
          padding: 1px 5px;
          border-radius: 9999px;
          box-shadow: 0 2px 6px rgba(0,0,0,0.4);
          letter-spacing: 0.5px;
          white-space: nowrap;
        ">
          ${pinText}
        </div>
      </div>
    `,
    iconSize: [40, 40],
    iconAnchor: [20, 40],
    popupAnchor: [0, -40],
  });
};

// Map helper to invalidate size on resize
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

// Controller to fly smoothly to a selected customer location or center (primitive deps avoid auto-zoom on poll)
const MapPanController: React.FC<{ targetCoords: [number, number] | null }> = ({ targetCoords }) => {
  const map = useMap();
  const targetLat = targetCoords?.[0];
  const targetLng = targetCoords?.[1];
  useEffect(() => {
    if (typeof targetLat === 'number' && typeof targetLng === 'number' && !isNaN(targetLat) && !isNaN(targetLng)) {
      map.flyTo([targetLat, targetLng], map.getZoom(), { duration: 0.6 });
    }
  }, [targetLat, targetLng, map]);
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
  className?: string;
  height?: string;
}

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
  className = '',
  height = '500px',
}) => {
  const [filterType, setFilterType] = useState<'ALL' | 'DIRECT' | 'OPEN_REQUEST' | 'EMERGENCY'>('ALL');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeCoords, setActiveCoords] = useState<[number, number] | null>(null);

  // Combine active, current-day/upcoming jobs with valid location coordinates
  const validJobs = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const all = [...bookings, ...openRequests];
    return all.filter((job) => {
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
    });
  }, [bookings, openRequests]);

  // Filtered jobs according to active filter
  const filteredJobs = useMemo(() => {
    return validJobs.filter((job) => {
      if (filterType === 'DIRECT') return job.type === 'DIRECT';
      if (filterType === 'OPEN_REQUEST') return job.type === 'OPEN_REQUEST';
      if (filterType === 'EMERGENCY') return job.isEmergency;
      return true;
    });
  }, [validJobs, filterType]);

  // Update active coords when selectedJobId changes
  useEffect(() => {
    if (selectedJobId) {
      const match = validJobs.find((j) => j.id === selectedJobId);
      if (match) {
        setActiveCoords([match.addressLat, match.addressLng]);
      }
    }
  }, [selectedJobId, validJobs]);

  const { language } = useLanguage();
  const isBn = language === 'bn';

  const emergencyCount = useMemo(() => validJobs.filter((j) => j.isEmergency).length, [validJobs]);
  const directCount = useMemo(() => validJobs.filter((j) => j.type === 'DIRECT').length, [validJobs]);
  const openCount = useMemo(() => validJobs.filter((j) => j.type === 'OPEN_REQUEST').length, [validJobs]);

  return (
    <div
      className={`relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 shadow-xl transition-all ${isFullscreen ? 'fixed inset-4 z-50 !h-[calc(100vh-32px)]' : ''
        } ${className}`}
      style={{ height: isFullscreen ? undefined : height }}
    >
      {/* Top Overlay Bar: Filter Chips & Legend */}
      <div className="absolute top-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-lg pointer-events-auto">
          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${filterType === 'ALL'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
          >
            {isBn ? `সব কাজ (${validJobs.length})` : `All Work (${validJobs.length})`}
          </button>
          <button
            type="button"
            onClick={() => setFilterType('DIRECT')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${filterType === 'DIRECT'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-emerald-500'
              }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            {isBn ? `নির্ধারিত (${directCount})` : `Assigned (${directCount})`}
          </button>
          <button
            type="button"
            onClick={() => setFilterType('OPEN_REQUEST')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${filterType === 'OPEN_REQUEST'
                ? 'bg-violet-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-violet-500'
              }`}
          >
            <span className="w-2 h-2 rounded-full bg-violet-400"></span>
            {isBn ? `উন্মুক্ত বিড (${openCount})` : `Open Bids (${openCount})`}
          </button>
          {emergencyCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterType('EMERGENCY')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${filterType === 'EMERGENCY'
                  ? 'bg-rose-500 text-white shadow-sm animate-pulse'
                  : 'text-rose-600 dark:text-rose-400 hover:text-rose-500'
                }`}
            >
              <AlertTriangle className="w-3 h-3 text-rose-500" />
              {isBn ? `জরুরি (${emergencyCount})` : `Emergency (${emergencyCount})`}
            </button>
          )}
        </div>

        {/* Action Controls: Recenter to Base & Fullscreen */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => setActiveCoords([providerLocation[0], providerLocation[1]])}
            className="p-2 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:text-amber-500 shadow-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all"
            title="Recenter to your service base"
          >
            <Compass className="w-4 h-4 text-amber-500" />
            <span className="hidden sm:inline">{isBn ? 'আমার বেস' : 'My Base'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:text-amber-500 shadow-lg cursor-pointer transition-all"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Map'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Leaflet Map Container */}
      <MapContainer
        center={providerLocation}
        zoom={12}
        zoomControl={false}
        className="w-full h-full z-0"
        scrollWheelZoom={false}
      >
        <ZoomControl position="bottomright" />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapResizer isFullscreen={isFullscreen} />
        <MapPanController targetCoords={activeCoords} />

        {/* 1. Service Provider Base Hub & Service Radius */}
        <Marker position={providerLocation} icon={createProviderBaseIcon()}>
          <Popup className="custom-leaflet-popup">
            <div className="p-2 text-slate-900 dark:text-white space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-600 dark:text-amber-400">
                <Wrench className="w-3.5 h-3.5" />
                <span>YOUR SERVICE BASE</span>
              </div>
              <p className="text-xs font-semibold">{providerCity} Central Hub</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Covering ±{providerRadiusKm} km dispatch radius
              </p>
            </div>
          </Popup>
        </Marker>

        {/* Service Coverage Radius Circle */}
        <Circle
          center={providerLocation}
          radius={providerRadiusKm * 1000}
          pathOptions={{
            color: '#f59e0b',
            fillColor: '#f59e0b',
            fillOpacity: 0.04,
            weight: 1.5,
            dashArray: '6, 6',
          }}
        />

        {/* 2. Customer Work Location Markers */}
        {filteredJobs.map((job) => {
          const lat = job.addressLat;
          const lng = job.addressLng;
          const isSelected = selectedJobId === job.id;
          const distKm = calculateDistanceKm(providerLocation[0], providerLocation[1], lat, lng);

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
              <Popup className="custom-leaflet-popup min-w-[280px]">
                <div className="p-3 text-slate-900 dark:text-white space-y-2.5">
                  {/* Top Bar: Job Type & Urgency */}
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                    <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                      #{job.bookingNumber}
                    </span>
                    {job.isEmergency ? (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-rose-500" />
                        24/7 EMERGENCY
                      </span>
                    ) : job.type === 'OPEN_REQUEST' ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20">
                        OPEN BIDDING
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        ASSIGNED ORDER
                      </span>
                    )}
                  </div>

                  {/* Work Description */}
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                      {job.problemDescription}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>Scheduled: {new Date(job.scheduledAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                    </p>
                  </div>

                  {/* Customer & Location Details */}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        {job.customer?.name || 'Customer Work Site'}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-amber-600 dark:text-amber-400">
                        ~{distKm.toFixed(1)} km away
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <span className="break-words">{job.addressStreet}, {job.addressCity}</span>
                    </p>

                    {job.customerPhone && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <span>Phone:</span>
                        <a href={`tel:${job.customerPhone}`} className="text-amber-600 dark:text-amber-400 font-semibold hover:underline">
                          {job.customerPhone}
                        </a>
                      </p>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-1">
                    <a
                      href={`https://maps.google.com/?q=${encodeURIComponent(`${job.addressStreet} ${job.addressCity}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
                    >
                      <Navigation className="w-3 h-3 text-blue-500" />
                      <span>Directions</span>
                    </a>

                    {job.type === 'OPEN_REQUEST' && onSubmitQuote && (
                      <button
                        type="button"
                        onClick={() => onSubmitQuote(job)}
                        className="flex-1 py-1.5 px-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold flex items-center justify-center gap-1 shadow-xs cursor-pointer transition-colors"
                      >
                        <Send className="w-3 h-3" />
                        <span>Send Quote</span>
                      </button>
                    )}

                    {job.type === 'DIRECT' && job.status === 'PENDING' && onAcceptBooking && (
                      <button
                        type="button"
                        onClick={() => onAcceptBooking(job.id)}
                        className="flex-1 py-1.5 px-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold flex items-center justify-center gap-1 shadow-xs cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Accept</span>
                      </button>
                    )}

                    {job.type === 'DIRECT' && (
                      <Link
                        to={`/bookings/${job.id}`}
                        className="py-1.5 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
                      >
                        <span>Manage</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Bottom Bar: Quick Legend */}
      <div className="absolute bottom-3 left-3 right-14 z-[400] pointer-events-none flex justify-center sm:left-14">
        <div className="flex flex-wrap items-center justify-center gap-3 px-3.5 py-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-lg text-[10px] font-bold text-slate-700 dark:text-slate-300 pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 border border-slate-900"></span>
            <span>{isBn ? 'আপনার বেস' : 'Your Base'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span>
            <span>{isBn ? 'জরুরি কাজ' : 'Emergency Customer Job'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            <span>{isBn ? 'নির্ধারিত অর্ডার' : 'Assigned Customer Order'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-violet-500"></span>
            <span>{isBn ? 'উন্মুক্ত বিড অনুরোধ' : 'Open Bidding Request'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
