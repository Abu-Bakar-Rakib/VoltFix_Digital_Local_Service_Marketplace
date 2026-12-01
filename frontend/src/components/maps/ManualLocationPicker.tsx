import React, { useState, useEffect } from 'react';
import { MapPin, Check, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

export interface AreaPreset {
  nameEn: string;
  nameBn: string;
  lat: number;
  lng: number;
}

export const DHAKA_AREA_PRESETS: AreaPreset[] = [
  { nameEn: 'Gulshan 2', nameBn: 'গুলশান ২', lat: 23.7949, lng: 90.4144 },
  { nameEn: 'Banani', nameBn: 'বনানী', lat: 23.7937, lng: 90.4066 },
  { nameEn: 'Dhanmondi', nameBn: 'ধানমন্ডি', lat: 23.7461, lng: 90.3742 },
  { nameEn: 'Uttara', nameBn: 'উত্তরা', lat: 23.8759, lng: 90.3795 },
  { nameEn: 'Mirpur 10', nameBn: 'মিরপুর ১০', lat: 23.8069, lng: 90.3687 },
  { nameEn: 'Bashundhara R/A', nameBn: 'বসুন্ধরা আবাসিক', lat: 23.8191, lng: 90.4526 },
  { nameEn: 'Mohammadpur', nameBn: 'মোহাম্মদপুর', lat: 23.7662, lng: 90.3589 },
  { nameEn: 'Motijheel', nameBn: 'মতিঝিল', lat: 23.7330, lng: 90.4172 },
  { nameEn: 'Farmgate', nameBn: 'ফার্মগেট', lat: 23.7561, lng: 90.3872 },
  { nameEn: 'Badda', nameBn: 'বাড্ডা', lat: 23.7805, lng: 90.4267 },
  { nameEn: 'Khilgaon', nameBn: 'খিলগাঁও', lat: 23.7567, lng: 90.4263 },
  { nameEn: 'Jatrabari', nameBn: 'যাত্রাবাড়ী', lat: 23.7104, lng: 90.4349 },
];

export interface ManualLocationPanelProps {
  lat: number;
  lng: number;
  onSelectLocation: (lat: number, lng: number, areaLabel?: string) => void;
  onToggleMapClickMode?: () => void;
  isMapClickMode?: boolean;
  onClose: () => void;
  className?: string;
}

/** Shared panel body for selecting a Dhaka preset area, pinning on map, or entering lat/lng. */
export const ManualLocationPanel: React.FC<ManualLocationPanelProps> = ({
  lat,
  lng,
  onSelectLocation,
  onToggleMapClickMode,
  isMapClickMode = false,
  onClose,
  className = '',
}) => {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const [customLat, setCustomLat] = useState(lat.toFixed(5));
  const [customLng, setCustomLng] = useState(lng.toFixed(5));
  const [coordError, setCoordError] = useState<string | null>(null);

  useEffect(() => {
    setCustomLat(lat.toFixed(5));
    setCustomLng(lng.toFixed(5));
    setCoordError(null);
  }, [lat, lng]);

  const handleApplyCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLat = parseFloat(customLat);
    const parsedLng = parseFloat(customLng);
    if (
      isNaN(parsedLat) ||
      isNaN(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setCoordError(isBn ? 'সঠিক অক্ষাংশ ও দ্রাঘিমাংশ দিন' : 'Enter valid latitude & longitude');
      return;
    }
    setCoordError(null);
    onSelectLocation(Number(parsedLat.toFixed(6)), Number(parsedLng.toFixed(6)));
    onClose();
  };

  return (
    <div className={`space-y-3 text-left ${className}`}>
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-1.5 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
            {isBn ? 'অবস্থান নির্বাচন করুন' : 'Set Location Manually'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
          aria-label="Close"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {onToggleMapClickMode && (
        <button
          type="button"
          onClick={() => {
            onToggleMapClickMode();
            onClose();
          }}
          className={`w-full px-3 py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            isMapClickMode
              ? 'bg-amber-500 text-slate-950 border-amber-500'
              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isBn ? 'ম্যাপে ক্লিক করে পিন বসান' : 'Click on Map to Pin Location'}
          </span>
        </button>
      )}

      <div>
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
          {isBn ? 'জনপ্রিয় এলাকা' : 'Quick Select Area'}
        </p>
        <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
          {DHAKA_AREA_PRESETS.map((area) => (
            <button
              key={area.nameEn}
              type="button"
              onClick={() => {
                onSelectLocation(area.lat, area.lng, isBn ? area.nameBn : area.nameEn);
                onClose();
              }}
              className="px-2 py-1 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              {isBn ? area.nameBn : area.nameEn}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleApplyCoords} className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {isBn ? 'অথবা স্থানাঙ্ক দিন (Lat / Lng)' : 'Or Enter Coordinates (Lat / Lng)'}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={customLat}
            onChange={(e) => setCustomLat(e.target.value)}
            placeholder="23.8103"
            className="w-full min-w-0 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
          />
          <input
            type="text"
            value={customLng}
            onChange={(e) => setCustomLng(e.target.value)}
            placeholder="90.4125"
            className="w-full min-w-0 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
          />
        </div>
        {coordError && <p className="text-[11px] text-rose-500">{coordError}</p>}
        <button
          type="submit"
          className="w-full h-8 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{isBn ? 'অবস্থান প্রয়োগ করুন' : 'Apply Location'}</span>
        </button>
      </form>
    </div>
  );
};

interface ManualLocationPickerProps {
  lat: number;
  lng: number;
  onSelectLocation: (lat: number, lng: number, areaLabel?: string) => void;
  onToggleMapClickMode?: () => void;
  isMapClickMode?: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  buttonLabel?: string;
  buttonClassName?: string;
  align?: 'left' | 'right';
  hidePopover?: boolean;
}

export const ManualLocationButton: React.FC<ManualLocationPickerProps> = ({
  lat,
  lng,
  onSelectLocation,
  onToggleMapClickMode,
  isMapClickMode = false,
  isOpen,
  onToggle,
  onClose,
  buttonLabel,
  buttonClassName = '',
  align = 'right',
  hidePopover = false,
}) => {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`flex items-center gap-1.5 cursor-pointer transition-colors ${buttonClassName}`}
        title={isBn ? 'ম্যানুয়ালি অবস্থান সেট করুন' : 'Set location manually'}
      >
        <MapPin className="w-3.5 h-3.5 shrink-0" />
        <span>{buttonLabel || (isBn ? 'লোকেশন সেট' : 'Set Location')}</span>
      </button>

      {isOpen && !hidePopover && (
        <div
          className={`absolute ${
            align === 'left' ? 'left-0' : 'right-0'
          } mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-2xl p-3.5 z-[500]`}
        >
          <ManualLocationPanel
            lat={lat}
            lng={lng}
            onSelectLocation={onSelectLocation}
            onToggleMapClickMode={onToggleMapClickMode}
            isMapClickMode={isMapClickMode}
            onClose={onClose}
          />
        </div>
      )}
    </div>
  );
};
