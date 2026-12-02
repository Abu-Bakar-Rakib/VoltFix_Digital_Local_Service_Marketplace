import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap, useMapEvents, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import { ElectricianProfile } from '../../types';
import { Star, ShieldCheck, Maximize2, Minimize2, Navigation, Check, MapPin, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { UserAvatar } from '../common/UserAvatar';

// Fix Leaflet standard marker icon paths in Vite
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Custom glowing HTML icon for verified electricians
const createElectricianIcon = (isOnline: boolean) => {
  return L.divIcon({
    className: 'custom-electrician-pin',
    html: `
      <div style="
        position: relative;
        width: 42px;
        height: 42px;
        background: #0f172a;
        border: 2.5px solid ${isOnline ? '#f59e0b' : '#64748b'};
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 18px ${isOnline ? 'rgba(245, 158, 11, 0.7)' : 'rgba(0,0,0,0.5)'};
        cursor: pointer;
        transition: transform 0.2s ease;
      ">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="${isOnline ? '#f59e0b' : '#94a3b8'}" stroke="none">
          <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
        </svg>
        ${
          isOnline
            ? '<span style="position: absolute; top: -1px; right: -1px; width: 11px; height: 11px; background: #10b981; border: 2px solid #0f172a; border-radius: 50%;"></span>'
            : ''
        }
      </div>
    `,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -21],
  });
};

interface ElectricianMapProps {
  center: [number, number];
  radiusKm?: number;
  electricians: ElectricianProfile[];
  onLocationChange?: (lat: number, lng: number) => void;
  selectedId?: string;
  className?: string;
  isLocationFixed?: boolean;
  onSetLocationFixed?: (fixed: boolean) => void;
}

// Map resizer to trigger invalidateSize when viewport or fullscreen changes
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

// Controller to smoothly pan map when center changes while preserving user's zoom
const MapController: React.FC<{ center: [number, number] }> = ({ center }) => {
  const map = useMap();
  const [lat, lng] = center;
  useEffect(() => {
    map.flyTo([lat, lng], map.getZoom(), { duration: 0.6 });
  }, [lat, lng, map]);
  return null;
};

const MapInstanceCapture: React.FC<{ mapRef: React.MutableRefObject<L.Map | null> }> = ({ mapRef }) => {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
  }, [map, mapRef]);
  return null;
};

// Map click event listener to update search location
const MapClickHandler: React.FC<{ onClick?: (lat: number, lng: number) => void }> = ({ onClick }) => {
  useMapEvents({
    click(e) {
      if (onClick) {
        onClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
};

export const ElectricianMap: React.FC<ElectricianMapProps> = ({
  center,
  radiusKm = 15,
  electricians,
  onLocationChange,
  selectedId,
  className = '',
  isLocationFixed,
  onSetLocationFixed,
}) => {
  const { t, language } = useLanguage();
  const isBn = language === 'bn';
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [localFixed, setLocalFixed] = useState(false);
  const [locationToast, setLocationToast] = useState<string | null>(null);
  const [isPickingLocation, setIsPickingLocation] = useState(false);

  const isFixed = isLocationFixed !== undefined ? isLocationFixed : localFixed;

  // Clear any stale provider keys from localStorage so free OSM loads clean
  useEffect(() => {
    localStorage.removeItem('voltfix_google_maps_key');
    localStorage.setItem('voltfix_map_provider', 'leaflet');
  }, []);

  // Listen for Escape key to exit fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  const handleConfirmCenterPin = () => {
    const mapCenter = mapInstanceRef.current?.getCenter();
    if (mapCenter && onLocationChange) {
      onLocationChange(Number(mapCenter.lat.toFixed(6)), Number(mapCenter.lng.toFixed(6)));
    }
    setIsPickingLocation(false);
    setLocalFixed(true);
    if (onSetLocationFixed) {
      onSetLocationFixed(true);
    }
    setLocationToast(t('locationFixedSuccess') || (isBn ? 'অবস্থান সেট করা হয়েছে!' : 'Location set!'));
    setTimeout(() => setLocationToast(null), 3500);
  };

  const handleUseDeviceLocation = () => {
    if (!navigator.geolocation) {
      setIsPickingLocation(true);
      setLocationToast(null);
      return;
    }

    setIsLocating(true);
    setLocationToast(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        setIsPickingLocation(false);
        setLocalFixed(true);
        if (onSetLocationFixed) {
          onSetLocationFixed(true);
        }
        if (onLocationChange) {
          onLocationChange(pos.coords.latitude, pos.coords.longitude);
        }
        setLocationToast(t('locationFixedSuccess') || 'Device location fixed successfully!');
        setTimeout(() => setLocationToast(null), 4000);
      },
      (err) => {
        setIsLocating(false);
        console.warn('Geolocation error:', err);
        setIsPickingLocation(true);
        setLocationToast(null);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-50 dark:bg-slate-950 flex flex-col'
          : `w-full h-full min-h-[300px] lg:min-h-[600px] rounded-3xl overflow-hidden border border-slate-300 dark:border-slate-700/80 shadow-lg dark:shadow-2xl relative isolate flex flex-col ${className}`
      }
    >
      {/* Location Toast Message */}
      {locationToast && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-2rem)] px-3.5 py-2 rounded-2xl bg-slate-900/95 text-white border border-slate-700 shadow-2xl text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <Navigation className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{locationToast}</span>
        </div>
      )}

      {/* Top Controls Bar */}
      <div className="absolute top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between pointer-events-none gap-2">
        {/* Left: Fixed-Pin Confirm Bar (shown only when device location permission is unavailable/denied) */}
        {isPickingLocation ? (
          <div className="px-3 py-1.5 rounded-xl bg-slate-950/95 text-white border border-amber-500/60 shadow-lg text-xs font-medium flex flex-wrap items-center gap-2 pointer-events-auto max-w-full">
            <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              {isBn
                ? 'মাউস দিয়ে জুম করে পিন ঠিক অবস্থানে এনে Set চাপুন'
                : 'Zoom & move map to your spot, then click Set'}
            </span>
            <div className="flex items-center gap-1 ml-auto">
              <button
                type="button"
                onClick={handleConfirmCenterPin}
                className="px-2.5 py-0.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer shrink-0 transition-colors"
              >
                {isBn ? 'সেট করুন' : 'Set'}
              </button>
              <button
                type="button"
                onClick={() => setIsPickingLocation(false)}
                className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer shrink-0"
                aria-label="Cancel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <span />
        )}

        {/* Right Actions: GPS Device Location + Fullscreen Toggle */}
        <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 pointer-events-auto ml-auto">

          <button
            type="button"
            onClick={handleUseDeviceLocation}
            disabled={isLocating}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl backdrop-blur-md text-xs font-bold flex items-center gap-1.5 transition-all shadow-md group cursor-pointer ${
              isFixed
                ? 'bg-emerald-500 text-white shadow-emerald-500/25 ring-2 ring-emerald-400/40'
                : 'bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 hover:text-volt-600 dark:hover:text-volt-400 hover:border-volt-500 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title="Set and fix location to your device GPS"
          >
            <Navigation className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin text-volt-500' : isFixed ? 'text-white' : 'text-volt-500 dark:text-volt-400'}`} />
            <span>
              {isLocating
                ? t('locating')
                : isFixed
                ? t('deviceLocationFixed')
                : t('useDeviceLocation')}
            </span>
            {isFixed && <Check className="w-3.5 h-3.5 text-white" />}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-all flex items-center gap-1.5 pointer-events-auto shadow-md group cursor-pointer"
            title={isFullscreen ? `${t('exitFullscreen')} (Esc)` : t('fullscreenMap')}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-volt-500 dark:text-volt-400" />
                <span className="hidden sm:inline font-semibold">{t('exitFullscreen')}</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 text-volt-500 dark:text-volt-400 group-hover:scale-110 transition-transform" />
                <span className="hidden sm:inline font-semibold">{t('fullscreenMap')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Fixed Center Pin Overlay (shown when device location permission is not given) */}
      {isPickingLocation && (
        <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center">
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

      {/* Main Map Body */}
      <MapContainer
        center={center}
        zoom={13}
        zoomControl={false}
        scrollWheelZoom={true}
        className="w-full flex-1 z-10"
      >
        <ZoomControl position="bottomright" />
        <MapResizer isFullscreen={isFullscreen} />
        <MapInstanceCapture mapRef={mapInstanceRef} />
        <MapController center={center} />
        <MapClickHandler
          onClick={(clickLat, clickLng) => {
            if (isPickingLocation) {
              mapInstanceRef.current?.flyTo([clickLat, clickLng], mapInstanceRef.current.getZoom(), { duration: 0.4 });
            } else if (onLocationChange) {
              onLocationChange(clickLat, clickLng);
            }
          }}
        />

        {/* Official OpenStreetMap Tiles (100% Free, NO API key required, NO watermark) */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Search radius circle overlay */}
        <Circle
          center={center}
          radius={radiusKm * 1000}
          pathOptions={{
            color: isFixed ? '#10b981' : '#f59e0b',
            fillColor: isFixed ? '#10b981' : '#f59e0b',
            fillOpacity: 0.08,
            weight: 2,
            dashArray: '6, 6',
          }}
        />

        {/* Center search location pin (draggable anytime with mouse) */}
        <Marker
          position={center}
          draggable={true}
          eventHandlers={{
            dragend: (e) => {
              const pos = e.target.getLatLng();
              if (onLocationChange) {
                onLocationChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
              }
              setLocalFixed(true);
              if (onSetLocationFixed) {
                onSetLocationFixed(true);
              }
            },
          }}
          icon={L.divIcon({
            className: 'custom-center-pin',
            html: `
              <div style="position: relative; width: ${isFixed ? '30px' : '24px'}; height: ${isFixed ? '30px' : '24px'};">
                <div style="
                  position: absolute;
                  inset: -8px;
                  border-radius: 50%;
                  background: ${isFixed ? 'rgba(16, 185, 129, 0.45)' : 'rgba(2, 132, 199, 0.35)'};
                  animation: ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
                "></div>
                <div style="
                  position: relative;
                  width: ${isFixed ? '30px' : '24px'};
                  height: ${isFixed ? '30px' : '24px'};
                  background: ${isFixed ? '#10b981' : '#0284c7'};
                  border: 3px solid #ffffff;
                  border-radius: 50%;
                  box-shadow: 0 0 16px ${isFixed ? 'rgba(16, 185, 129, 0.9)' : 'rgba(2, 132, 199, 0.9)'};
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  color: #ffffff;
                  font-size: 13px;
                ">
                  ${isFixed ? '📍' : ''}
                </div>
              </div>
            `,
            iconSize: [isFixed ? 30 : 24, isFixed ? 30 : 24],
            iconAnchor: [isFixed ? 15 : 12, isFixed ? 15 : 12],
          })}
        >
          <Popup className="voltfix-popup" autoPan={false}>
            <div className="p-2 text-center text-xs font-semibold text-slate-900">
              <span className={`block font-bold mb-0.5 ${isFixed ? 'text-emerald-600' : 'text-volt-600'}`}>
                {isFixed ? `✓ ${t('myFixedLocation')}` : isBn ? 'সার্চ অবস্থান' : 'Search Location'}
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                {center[0].toFixed(4)}, {center[1].toFixed(4)}
              </span>
            </div>
          </Popup>
        </Marker>

        {/* Electrician Pins */}
        {electricians.map((elec) => (
          <Marker
            key={elec.id}
            position={[elec.latitude, elec.longitude]}
            icon={createElectricianIcon(elec.isOnline)}
          >
            <Popup className="voltfix-popup" autoPan={false}>
              <div className="w-64 p-1 text-slate-900">
                <div className="flex items-center gap-2.5 mb-2">
                  <UserAvatar
                    name={elec.user?.name}
                    avatarUrl={elec.user?.avatarUrl}
                    className="w-11 h-11 rounded-xl border border-slate-200 shrink-0"
                  />
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1">
                      {elec.user?.name}
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600 fill-blue-100" />
                    </h4>
                    <p className="text-xs text-slate-500">{elec.city || 'Dhaka'}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs py-1.5 border-y border-slate-100 mb-2">
                  <div className="flex items-center gap-1 text-amber-500 font-bold">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <span>{elec.ratingAverage.toFixed(1)}</span>
                    <span className="text-slate-400 font-normal">({elec.reviewCount})</span>
                  </div>
                  <span className="font-extrabold text-slate-900">৳{elec.hourlyRate}{t('hourlyRate')}</span>
                </div>

                {typeof elec.distanceKm === 'number' && (
                  <p className="text-[11px] text-slate-500 mb-2">
                    📍 {elec.distanceKm.toFixed(1)} km {t('fromSearchCenter')}
                  </p>
                )}

                <Link
                  to={`/electricians/${elec.id}`}
                  className="block text-center text-xs font-bold py-2 rounded-xl bg-volt-500 text-slate-950 hover:bg-volt-400 transition-colors shadow-sm"
                >
                  {t('viewProfileAndBook')}
                </Link>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};
