import React from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { ShieldCheck, Zap, MapPin, Clock } from 'lucide-react';

export const AuthServiceMissionAnimation: React.FC = () => {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  return (
    <div className="w-full max-w-md select-none space-y-6">
      {/* Main Interactive-Style Visual Card */}
      <div className="relative rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur-md p-6 shadow-2xl overflow-hidden">
        {/* Subtle ambient glows */}
        <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-amber-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-cyan-500/15 blur-3xl" />

        {/* Top Live Status Pill */}
        <div className="relative flex items-center justify-between mb-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-medium">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            {isBn ? 'লাইভ ডিসপ্যাচ সক্রিয়' : 'Live Dispatch Active'}
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {isBn ? 'ঢাকা মেট্রো' : 'DHAKA METRO'}
          </span>
        </div>

        {/* Center Radar + Smart Home Graphic */}
        <div className="relative flex items-center justify-center py-4">
          <svg
            viewBox="0 0 320 190"
            className="w-full h-auto"
            fill="none"
            role="img"
            aria-label={isBn ? 'মানুষের সেবায় ভোল্টফিক্স' : 'VoltFix Live Dispatch'}
          >
            <defs>
              <radialGradient id="vf-radar-bg" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.22" />
                <stop offset="65%" stopColor="#0EA5E9" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="vf-path-grad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
            </defs>

            <circle cx="160" cy="95" r="84" fill="url(#vf-radar-bg)" />

            {/* Concentric radar rings */}
            <circle cx="160" cy="95" r="76" stroke="#FFFFFF" strokeOpacity="0.08" strokeDasharray="4 4" />
            <circle cx="160" cy="95" r="52" stroke="#F59E0B" strokeOpacity="0.22" />
            <circle cx="160" cy="95" r="28" stroke="#38BDF8" strokeOpacity="0.28" />

            {/* Connecting dispatch arcs */}
            <path
              d="M 52 136 Q 104 68 160 95"
              stroke="url(#vf-path-grad)"
              strokeWidth="2.2"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
            <path
              d="M 268 58 Q 214 64 160 95"
              stroke="#38BDF8"
              strokeOpacity="0.7"
              strokeWidth="1.8"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />

            {/* Center Smart Home Hub */}
            <g transform="translate(136, 70)">
              <rect x="0" y="0" width="48" height="48" rx="14" fill="#0F172A" stroke="#F59E0B" strokeWidth="1.8" />
              <path
                d="M12 25L24 14L36 25M16 22V35H32V22"
                stroke="#F8FAFC"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="24" cy="28" r="2.5" fill="#F59E0B" />
            </g>

            {/* Specialist Node 1 */}
            <g transform="translate(36, 120)">
              <circle cx="16" cy="16" r="14" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.5" />
              <path d="M17 9L12 17h4l-1 6 5-8h-4l1-6z" fill="#FBBF24" />
            </g>

            {/* Specialist Node 2 */}
            <g transform="translate(252, 42)">
              <circle cx="16" cy="16" r="13" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.5" />
              <circle cx="16" cy="16" r="4" fill="#38BDF8" />
            </g>
          </svg>
        </div>

        {/* Bottom 3-Column Feature Strip */}
        <div className="grid grid-cols-3 gap-2.5 pt-4 border-t border-white/10">
          <div className="rounded-xl bg-white/[0.04] p-2.5 text-center">
            <ShieldCheck className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
            <p className="text-[11px] font-semibold text-white">
              {isBn ? 'যাচাইকৃত' : 'Verified'}
            </p>
            <p className="text-[10px] text-slate-400">
              {isBn ? 'এনআইডি প্রো' : 'NID Pros'}
            </p>
          </div>
          <div className="rounded-xl bg-white/[0.04] p-2.5 text-center">
            <Clock className="w-4 h-4 text-amber-400 mx-auto mb-1" />
            <p className="text-[11px] font-semibold text-white">
              {isBn ? 'দ্রুত পৌঁছানো' : 'Fast ETA'}
            </p>
            <p className="text-[10px] text-slate-400">
              {isBn ? '~২০ মিনিট' : '~20 mins'}
            </p>
          </div>
          <div className="rounded-xl bg-white/[0.04] p-2.5 text-center">
            <MapPin className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
            <p className="text-[11px] font-semibold text-white">
              {isBn ? 'লাইভ ট্র্যাকিং' : 'Live GPS'}
            </p>
            <p className="text-[10px] text-slate-400">
              {isBn ? 'রিয়েল-টাইম' : 'Real-time'}
            </p>
          </div>
        </div>
      </div>

      {/* Tagline */}
      <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
        <Zap className="w-3.5 h-3.5 text-amber-400" />
        <span>
          {isBn
            ? 'একটি অ্যাকাউন্টেই বুকিং, বিডিং এবং লাইভ ট্র্যাকিং'
            : 'Booking, bidding & live tracking in one unified workspace'}
        </span>
      </div>
    </div>
  );
};
