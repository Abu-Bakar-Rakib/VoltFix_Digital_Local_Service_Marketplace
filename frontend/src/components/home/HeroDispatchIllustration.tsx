import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Polyline, useMap, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';
import { MapPin, Star, ArrowRight } from 'lucide-react';

interface DispatchScenario {
  id: string;
  areaEn: string;
  areaBn: string;
  streetEn: string;
  streetBn: string;
  distanceEn: string;
  distanceBn: string;
  proEn: string;
  proBn: string;
  initials: string;
  rating: string;
  tradeEn: string;
  tradeBn: string;
  etaEn: string;
  etaBn: string;
  rateEn: string;
  rateBn: string;
  proCoords: [number, number];
  customerCoords: [number, number];
}

const SCENARIOS: DispatchScenario[] = [
  {
    id: 'gulshan',
    areaEn: 'Gulshan 1',
    areaBn: 'গুলশান ১',
    streetEn: 'Road 11, Block D',
    streetBn: 'রোড ১১, ব্লক ডি',
    distanceEn: '1.4 km away',
    distanceBn: '১.৪ কিমি দূরে',
    proEn: 'Tariqul Islam',
    proBn: 'তারিকুল ইসলাম',
    initials: 'TI',
    rating: '4.9',
    tradeEn: 'Electrical & Panels',
    tradeBn: 'ইলেকট্রিক্যাল ও প্যানেল',
    etaEn: '12 min',
    etaBn: '১২ মিনিট',
    rateEn: '৳350 / hr',
    rateBn: '৳৩৫০ / ঘণ্টা',
    proCoords: [23.7925, 90.4078],
    customerCoords: [23.7808, 90.4161],
  },
  {
    id: 'dhanmondi',
    areaEn: 'Dhanmondi 7A',
    areaBn: 'ধানমন্ডি ৭এ',
    streetEn: 'Satmasjid Road',
    streetBn: 'সাতমসজিদ রোড',
    distanceEn: '1.1 km away',
    distanceBn: '১.১ কিমি দূরে',
    proEn: 'Rafiqul Hassan',
    proBn: 'রফিকুল হাসান',
    initials: 'RH',
    rating: '4.9',
    tradeEn: 'Plumbing & Sanitary',
    tradeBn: 'প্লাম্বিং ও স্যানিটারি',
    etaEn: '9 min',
    etaBn: '৯ মিনিট',
    rateEn: '৳300 / hr',
    rateBn: '৳৩০০ / ঘণ্টা',
    proCoords: [23.7495, 90.3822],
    customerCoords: [23.7438, 90.3718],
  },
  {
    id: 'uttara',
    areaEn: 'Uttara Sector 3',
    areaBn: 'উত্তরা সেক্টর ৩',
    streetEn: 'Jashimuddin Ave',
    streetBn: 'জসিমউদ্দিন এভিনিউ',
    distanceEn: '2.2 km away',
    distanceBn: '২.২ কিমি দূরে',
    proEn: 'Tanvir Ahmed',
    proBn: 'তানভীর আহমেদ',
    initials: 'TA',
    rating: '4.8',
    tradeEn: 'AC & Refrigeration',
    tradeBn: 'এসি ও রেফ্রিজারেশন',
    etaEn: '16 min',
    etaBn: '১৬ মিনিট',
    rateEn: '৳500 / hr',
    rateBn: '৳৫০০ / ঘণ্টা',
    proCoords: [23.8692, 90.4018],
    customerCoords: [23.8583, 90.3991],
  },
  {
    id: 'banani',
    areaEn: 'Banani Block C',
    areaBn: 'বনানী ব্লক সি',
    streetEn: 'Kamal Ataturk Ave',
    streetBn: 'কামাল আতাতুর্ক এভিনিউ',
    distanceEn: '1.6 km away',
    distanceBn: '১.৬ কিমি দূরে',
    proEn: 'Zahidul Karim',
    proBn: 'জাহিদুল করিম',
    initials: 'ZK',
    rating: '4.9',
    tradeEn: 'Appliance Repair',
    tradeBn: 'অ্যাপ্লায়েন্স মেরামত',
    etaEn: '14 min',
    etaBn: '১৪ মিনিট',
    rateEn: '৳350 / hr',
    rateBn: '৳৩৫০ / ঘণ্টা',
    proCoords: [23.7805, 90.4005],
    customerCoords: [23.7937, 90.4066],
  },
];

const MapResizer: React.FC = () => {
  const map = useMap();
  useEffect(() => {
    const t1 = setTimeout(() => map.invalidateSize(), 150);
    const t2 = setTimeout(() => map.invalidateSize(), 500);
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', onResize);
    };
  }, [map]);
  return null;
};

const DhakaBoundsController: React.FC<{ p1: [number, number]; p2: [number, number] }> = ({ p1, p2 }) => {
  const map = useMap();
  const [lat1, lng1] = p1;
  const [lat2, lng2] = p2;
  useEffect(() => {
    try {
      const bounds = L.latLngBounds([
        [lat1, lng1],
        [lat2, lng2],
      ]);
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15, animate: true });
    } catch {
      // ignore
    }
  }, [map, lat1, lng1, lat2, lng2]);
  return null;
};

const createProBadgeIcon = () =>
  L.divIcon({
    className: 'vf-hero-pro-pin',
    html: `
      <div style="
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: #0f172a;
        border: 2.5px solid #f59e0b;
        box-shadow: 0 3px 10px rgba(15, 23, 42, 0.35);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="#fbbf24" stroke="#fbbf24" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
        </svg>
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });

const createHubDotIcon = () =>
  L.divIcon({
    className: 'vf-hero-hub-dot',
    html: `
      <div style="
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: rgba(148, 163, 184, 0.85);
        border: 2px solid #ffffff;
        box-shadow: 0 1px 4px rgba(15, 23, 42, 0.25);
      "></div>
    `,
    iconSize: [10, 10],
    iconAnchor: [5, 5],
  });

const createCustomerDestIcon = (label: string) =>
  L.divIcon({
    className: 'vf-hero-dest-pin',
    html: `
      <div style="position: relative; display: flex; flex-direction: column; align-items: center;">
        <div style="position: relative; width: 22px; height: 22px;">
          <div style="
            position: absolute;
            inset: -6px;
            border-radius: 50%;
            background: rgba(2, 132, 199, 0.3);
            animation: ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
          "></div>
          <div style="
            position: relative;
            width: 22px;
            height: 22px;
            border-radius: 50%;
            background: #ffffff;
            border: 3px solid #0284c7;
            box-shadow: 0 2px 8px rgba(2, 132, 199, 0.45);
            display: flex;
            align-items: center;
            justify-content: center;
          ">
            <div style="width: 7px; height: 7px; border-radius: 50%; background: #0284c7;"></div>
          </div>
        </div>
        <div style="
          margin-top: 5px;
          padding: 2px 8px;
          border-radius: 6px;
          background: #0f172a;
          color: #ffffff;
          font-size: 10px;
          font-weight: 600;
          white-space: nowrap;
          box-shadow: 0 2px 8px rgba(15, 23, 42, 0.28);
        ">
          ${label}
        </div>
      </div>
    `,
    iconSize: [110, 44],
    iconAnchor: [55, 11],
  });

export const HeroDispatchIllustration: React.FC = () => {
  const { language } = useLanguage();
  const { isElectrician, isAdmin } = useAuth();
  const isBn = language === 'bn';
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % SCENARIOS.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPaused]);

  const active = SCENARIOS[activeIdx];
  const proIcon = useMemo(() => createProBadgeIcon(), []);
  const hubDotIcon = useMemo(() => createHubDotIcon(), []);
  const customerIcon = useMemo(
    () => createCustomerDestIcon(isBn ? active.areaBn : active.areaEn),
    [isBn, active.areaBn, active.areaEn]
  );

  return (
    <section className="px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16 border-b border-slate-200/80 dark:border-white/[0.08] transition-colors">
      <div className="max-w-5xl mx-auto">
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="rounded-2xl bg-white dark:bg-[#0E1422] border border-slate-200 dark:border-white/[0.09] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)] overflow-hidden"
        >
          {/* Top Telemetry Bar */}
          <div className="px-4 sm:px-6 py-3 border-b border-slate-200/80 dark:border-white/[0.06] flex items-center justify-center gap-2 text-xs bg-slate-50/60 dark:bg-white/[0.02]">
            <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{isBn ? 'লাইভ ডিসপ্যাচ · ঢাকা' : 'Live dispatch · Dhaka'}</span>
            </div>
          </div>

          {/* Split Showcase: Compact Real Dhaka Street Map + Live Specialist Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left: Compact Interactive Dhaka Map */}
            <div
              className="lg:col-span-7 relative isolate h-[240px] sm:h-[268px] lg:h-full lg:min-h-[268px] bg-slate-100 dark:bg-[#0B111E] border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-white/[0.06] overflow-hidden"
              aria-label={isBn ? 'ভোল্টফিক্স লাইভ জিপিএস ডিসপ্যাচ ম্যাপ' : 'VoltFix live GPS dispatch map'}
            >
              <MapContainer
                center={active.customerCoords}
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
                <MapResizer />
                <DhakaBoundsController p1={active.proCoords} p2={active.customerCoords} />

                {/* Inactive Dhaka hub dots */}
                {SCENARIOS.map((item, idx) =>
                  idx === activeIdx ? null : (
                    <Marker key={item.id} position={item.proCoords} icon={hubDotIcon} interactive={false} />
                  )
                )}

                {/* Active Route Polyline */}
                <Polyline
                  positions={[active.proCoords, active.customerCoords]}
                  pathOptions={{
                    color: '#0284c7',
                    weight: 3.5,
                    dashArray: '7, 7',
                    opacity: 0.85,
                  }}
                />

                {/* Active Specialist & Customer Markers */}
                <Marker position={active.proCoords} icon={proIcon} />
                <Marker position={active.customerCoords} icon={customerIcon} />
              </MapContainer>
            </div>

            {/* Right: Interactive Live Dispatch Feed */}
            <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    {isBn ? 'রিয়েল-টাইম ডিসপ্যাচ' : 'Real-time dispatch'}
                  </p>
                  <h3 className="text-base sm:text-lg font-semibold text-slate-950 dark:text-white mt-0.5 leading-snug">
                    {isBn
                      ? 'নিকটতম ভেরিফাইড কারিগর স্বয়ংক্রিয়ভাবে যুক্ত হন'
                      : 'Matched to the nearest verified specialist'}
                  </h3>
                </div>

                {/* Location Selector Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {SCENARIOS.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        idx === activeIdx
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {isBn ? item.areaBn : item.areaEn}
                    </button>
                  ))}
                </div>

                {/* Selected Specialist Dispatch Card */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-bold text-xs flex items-center justify-center shrink-0">
                        {active.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                            {isBn ? active.proBn : active.proEn}
                          </p>
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                            <Star className="w-3 h-3 fill-current" />
                            {active.rating}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {isBn ? active.tradeBn : active.tradeEn}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums block">
                        {isBn ? active.etaBn : active.etaEn}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {isBn ? 'পথে আছেন' : 'En route'}
                      </span>
                    </div>
                  </div>

                  {/* Location & Distance Line */}
                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 stroke-[1.5] text-slate-400 shrink-0" />
                      <span className="truncate">
                        {isBn ? `${active.areaBn} · ${active.streetBn}` : `${active.areaEn} · ${active.streetEn}`}
                      </span>
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0 ml-2">
                      {isBn ? active.distanceBn : active.distanceEn}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between text-xs tabular-nums">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">
                    {isBn ? 'ভিজিট রেট: ' : 'Callout rate: '}
                  </span>
                  <span className="font-semibold text-slate-950 dark:text-white">
                    {isBn ? active.rateBn : active.rateEn}
                  </span>
                </div>
                <Link
                  to={isAdmin ? '/admin' : isElectrician ? '/electrician/dashboard?tab=map' : '/search'}
                  className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
                >
                  <span>
                    {isAdmin
                      ? (isBn ? 'অ্যাডমিন কনসোল' : 'Open admin console')
                      : isElectrician
                        ? (isBn ? 'ম্যাপে দেখুন' : 'Open job map')
                        : (isBn ? 'খুঁজুন' : 'Book now')}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
