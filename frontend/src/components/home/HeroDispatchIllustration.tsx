import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';
import { ShieldCheck, Clock, MapPin, Star, ArrowRight } from 'lucide-react';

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
  start: [number, number];
  end: [number, number];
  curve: string;
  labelAbove?: boolean;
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
    start: [108, 198],
    end: [438, 92],
    curve: 'M 108 198 L 222 198 Q 238 198 238 182 L 238 108 Q 238 92 254 92 L 438 92',
    labelAbove: true,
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
    start: [148, 52],
    end: [388, 198],
    curve: 'M 148 52 L 322 52 Q 338 52 338 68 L 338 182 Q 338 198 354 198 L 388 198',
    labelAbove: false,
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
    start: [458, 198],
    end: [128, 92],
    curve: 'M 458 198 L 354 198 Q 338 198 338 182 L 338 108 Q 338 92 322 92 L 128 92',
    labelAbove: true,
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
    start: [92, 138],
    end: [418, 52],
    curve: 'M 92 138 L 222 138 Q 238 138 238 122 L 238 68 Q 238 52 254 52 L 418 52',
    labelAbove: false,
  },
];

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

  return (
    <section className="px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16 border-b border-slate-200/80 dark:border-white/[0.08] transition-colors">
      <div className="max-w-5xl mx-auto">
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="rounded-2xl bg-white dark:bg-[#0E1422] border border-slate-200 dark:border-white/[0.09] shadow-[0_12px_36px_-12px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)] overflow-hidden"
        >
          {/* Top Telemetry Bar */}
          <div className="px-4 sm:px-6 py-3 border-b border-slate-200/80 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50/60 dark:bg-white/[0.02]">
            <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{isBn ? 'লাইভ ডিসপ্যাচ · ঢাকা' : 'Live dispatch · Dhaka'}</span>
            </div>

            <div className="flex items-center gap-4 text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 stroke-[1.5] text-slate-400 dark:text-slate-500" />
                {isBn ? 'এনআইডি ভেরিফাইড' : 'NID verified'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 stroke-[1.5] text-slate-400 dark:text-slate-500" />
                {isBn ? 'গড় পৌঁছানোর সময় ২০ মি.' : 'Avg. arrival 20 min'}
              </span>
            </div>
          </div>

          {/* Split Showcase: Realistic Dhaka Street Map + Live Specialist Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left: Realistic Cartographic Vector Map */}
            <div className="lg:col-span-7 relative bg-[#EEF2F6] dark:bg-[#0B111E] border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-white/[0.06] p-3 sm:p-4">
              <svg
                viewBox="0 0 560 264"
                className="w-full h-auto rounded-xl"
                role="img"
                aria-label={
                  isBn
                    ? 'ভোল্টফিক্স লাইভ জিপিএস ডিসপ্যাচ ম্যাপ'
                    : 'VoltFix live GPS dispatch map'
                }
              >
                <defs>
                  <linearGradient id="vf-road-route" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#0284C7" />
                  </linearGradient>
                  <filter id="vf-pin-shadow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#0F172A" floodOpacity="0.22" />
                  </filter>
                </defs>

                {/* Map Base Land */}
                <rect width="560" height="264" rx="12" className="fill-[#EEF2F6] dark:fill-[#0B111E]" />

                {/* Realistic Park / Greenbelt Zones */}
                <path
                  d="M 18 18 L 106 18 L 106 72 Q 72 82 18 70 Z"
                  className="fill-[#DCFCE7] dark:fill-[#064E3B]/45"
                />
                <path
                  d="M 442 152 L 542 152 L 542 246 L 456 246 Q 440 205 442 152 Z"
                  className="fill-[#DCFCE7] dark:fill-[#064E3B]/45"
                />

                {/* Realistic Lake / Water Body (Hatirjheel / Gulshan Lake feel) */}
                <path
                  d="M 262 12 C 282 48, 258 92, 294 128 C 322 155, 292 212, 316 254 L 336 254 C 314 212, 344 152, 314 122 C 280 88, 304 46, 284 12 Z"
                  className="fill-[#BAE6FD] dark:fill-[#0C4A6E]/65"
                />

                {/* Realistic Urban Building Footprints */}
                <g className="fill-[#E2E8F0] dark:fill-[#151E32]">
                  <rect x="122" y="20" width="44" height="22" rx="3" />
                  <rect x="174" y="20" width="48" height="22" rx="3" />
                  <rect x="122" y="64" width="96" height="18" rx="3" />
                  <rect x="352" y="20" width="78" height="24" rx="3" />
                  <rect x="446" y="20" width="90" height="24" rx="3" />
                  <rect x="352" y="64" width="60" height="18" rx="3" />
                  <rect x="462" y="64" width="74" height="18" rx="3" />

                  <rect x="24" y="106" width="58" height="22" rx="3" />
                  <rect x="108" y="106" width="110" height="22" rx="3" />
                  <rect x="24" y="152" width="72" height="34" rx="3" />
                  <rect x="114" y="152" width="104" height="34" rx="3" />
                  <rect x="352" y="106" width="76" height="32" rx="3" />
                  <rect x="448" y="106" width="88" height="32" rx="3" />

                  <rect x="24" y="212" width="68" height="34" rx="3" />
                  <rect x="110" y="212" width="108" height="34" rx="3" />
                  <rect x="352" y="212" width="74" height="34" rx="3" />
                </g>

                {/* Secondary Streets */}
                <g className="stroke-white/85 dark:stroke-[#1E293B]" fill="none" strokeWidth="5" strokeLinecap="round">
                  <path d="M 16 52 L 544 52" />
                  <path d="M 16 138 L 544 138" />
                  <path d="M 16 198 L 544 198" />
                </g>

                {/* Primary Arterial Roads (with subtle casing) */}
                <g fill="none" strokeLinecap="round">
                  <path
                    d="M 16 92 L 544 92 M 238 12 L 238 252 M 338 12 L 338 252"
                    className="stroke-slate-300/80 dark:stroke-slate-700/70"
                    strokeWidth="11"
                  />
                  <path
                    d="M 16 92 L 544 92 M 238 12 L 238 252 M 338 12 L 338 252"
                    className="stroke-white dark:stroke-[#23304A]"
                    strokeWidth="8"
                  />
                </g>

                {/* Subtle Map District Labels */}
                <g className="fill-slate-400/90 dark:fill-slate-500/80" fontSize="8.5" fontWeight="600" letterSpacing="1.2">
                  <text x="36" y="38">UTTARA</text>
                  <text x="396" y="38">BANANI</text>
                  <text x="466" y="130">GULSHAN</text>
                  <text x="356" y="238">DHANMONDI</text>
                </g>

                {/* Nearby Specialist Nodes */}
                {SCENARIOS.map((item, idx) => (
                  <g key={item.id} transform={`translate(${item.start[0]}, ${item.start[1]})`}>
                    <circle
                      r={idx === activeIdx ? 8 : 5}
                      className={
                        idx === activeIdx
                          ? 'fill-amber-500/25'
                          : 'fill-slate-400/20 dark:fill-slate-600/25'
                      }
                    />
                    <circle
                      r={idx === activeIdx ? 4.5 : 3}
                      className={
                        idx === activeIdx
                          ? 'fill-amber-500'
                          : 'fill-slate-400 dark:fill-slate-600'
                      }
                    />
                  </g>
                ))}

                {/* Active Street Route (Casing + Dashed Motion) */}
                <path
                  d={active.curve}
                  fill="none"
                  className="stroke-amber-500/20"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  key={active.id}
                  id="vf-dispatch-road"
                  d={active.curve}
                  fill="none"
                  stroke="url(#vf-road-route)"
                  strokeWidth="3"
                  strokeDasharray="7 5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <animate
                    attributeName="stroke-dashoffset"
                    from="24"
                    to="0"
                    dur="1.2s"
                    repeatCount="indefinite"
                  />
                </path>

                {/* Destination Customer Pin + Offset Label */}
                <g transform={`translate(${active.end[0]}, ${active.end[1]})`} filter="url(#vf-pin-shadow)">
                  <circle r="13" fill="#0284C7" opacity="0.16" />
                  <circle r="7" className="fill-white dark:fill-slate-900" stroke="#0284C7" strokeWidth="3" />
                  <circle r="2.8" fill="#0284C7" />
                  <g transform={`translate(0, ${active.labelAbove ? -26 : 24})`}>
                    <rect
                      x="-44"
                      y="-10"
                      width="88"
                      height="20"
                      rx="6"
                      className="fill-slate-900 dark:fill-white"
                    />
                    <text
                      x="0"
                      y="3.5"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      className="fill-white dark:fill-slate-950"
                    >
                      {isBn ? active.areaBn : active.areaEn}
                    </text>
                  </g>
                </g>

                {/* Moving Technician Scooter Badge */}
                <g key={`marker-${active.id}`} filter="url(#vf-pin-shadow)">
                  <animateMotion dur="4.2s" repeatCount="indefinite">
                    <mpath href="#vf-dispatch-road" />
                  </animateMotion>
                  <circle r="12" fill="#0F172A" stroke="#F59E0B" strokeWidth="2.5" />
                  <path d="M 1 -5 L -3.5 0.5 L 0 0.5 L -1 5 L 3.5 -0.5 L 0 -0.5 Z" fill="#FBBF24" />
                </g>
              </svg>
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
