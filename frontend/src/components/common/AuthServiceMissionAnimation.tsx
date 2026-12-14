import React from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { ShieldCheck, Zap, Star, Sparkles } from 'lucide-react';

export const AuthServiceMissionAnimation: React.FC = () => {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  return (
    <div className="w-full max-w-md select-none">
      <div className="relative rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900/90 to-slate-950/95 p-6 shadow-2xl overflow-hidden">
        {/* Animated ambient background orbs */}
        <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-amber-500/20 blur-3xl animate-pulse" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-cyan-500/20 blur-3xl animate-pulse" />

        {/* Header badge */}
        <div className="relative flex items-center justify-between mb-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
            {isBn ? 'স্মার্ট সার্ভিস নেটওয়ার্ক' : 'Smart Service Network'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            {isBn ? 'অনলাইন' : 'Online'}
          </span>
        </div>

        {/* Animated Orbital Hub */}
        <div className="relative h-56 flex items-center justify-center">
          {/* Outer rotating ring */}
          <div className="absolute h-48 w-48 rounded-full border border-dashed border-amber-400/30 animate-[spin_20s_linear_infinite]" />
          {/* Inner counter-rotating ring */}
          <div className="absolute h-36 w-36 rounded-full border border-dashed border-cyan-400/35 animate-[spin_14s_linear_infinite_reverse]" />
          {/* Expanding radar ping */}
          <div className="absolute h-24 w-24 rounded-full border border-amber-400/40 animate-ping" />

          {/* Animated SVG energy paths */}
          <svg
            viewBox="0 0 320 200"
            className="absolute inset-0 w-full h-full pointer-events-none"
            fill="none"
            aria-hidden="true"
          >
            <path
              id="vf-arc-left"
              d="M 44 148 Q 100 60 160 100"
              stroke="#F59E0B"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeDasharray="5 5"
            />
            <path
              id="vf-arc-right"
              d="M 276 52 Q 220 140 160 100"
              stroke="#38BDF8"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeDasharray="5 5"
            />
            {/* Moving glowing pulse along left arc */}
            <circle r="4" fill="#FBBF24">
              <animateMotion dur="2.6s" repeatCount="indefinite" path="M 44 148 Q 100 60 160 100" />
            </circle>
            {/* Moving glowing pulse along right arc */}
            <circle r="4" fill="#38BDF8">
              <animateMotion dur="2.6s" begin="1.3s" repeatCount="indefinite" path="M 276 52 Q 220 140 160 100" />
            </circle>
          </svg>

          {/* Center glowing VoltFix Core */}
          <div className="relative z-10 h-16 w-16 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 p-[2px] shadow-[0_0_30px_rgba(245,158,11,0.45)]">
            <div className="h-full w-full rounded-[14px] bg-slate-950 flex items-center justify-center">
              <Zap className="w-7 h-7 text-amber-400 fill-amber-400/20 animate-pulse" />
            </div>
          </div>

          {/* Floating Live Match Card (Top-Right) */}
          <div className="absolute top-2 right-1 z-20 rounded-xl bg-slate-900/90 border border-white/15 px-3 py-2 shadow-lg backdrop-blur-md animate-[bounce_4s_ease-in-out_infinite]">
            <div className="flex items-center gap-2">
              <span className="h-6 w-6 rounded-full bg-amber-500/20 text-amber-300 flex items-center justify-center text-[11px] font-bold">
                RH
              </span>
              <div>
                <p className="text-[11px] font-semibold text-white leading-none">
                  {isBn ? 'রফিকুল • ৮ মিনিট' : 'Rafiqul • 8 min'}
                </p>
                <p className="text-[10px] text-amber-400 flex items-center gap-0.5 mt-0.5">
                  <Star className="w-2.5 h-2.5 fill-amber-400" /> 4.9 • {isBn ? 'ভেরিফায়েড' : 'Verified'}
                </p>
              </div>
            </div>
          </div>

          {/* Floating Verified Badge (Bottom-Left) */}
          <div className="absolute bottom-2 left-1 z-20 rounded-xl bg-slate-900/90 border border-emerald-400/25 px-3 py-1.5 shadow-lg backdrop-blur-md flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span className="text-[11px] font-medium text-slate-200">
              {isBn ? 'নিরাপদ পেমেন্ট ও বিডিং' : 'Secure Pay & Bidding'}
            </span>
          </div>
        </div>

        {/* Bottom Caption */}
        <p className="mt-3 text-center text-xs text-slate-400">
          {isBn
            ? 'নিকটস্থ দক্ষ কারিগর খুঁজুন এবং রিয়েল-টাইমে ট্র্যাক করুন'
            : 'Match with nearby verified pros & track arrival in real time'}
        </p>
      </div>
    </div>
  );
};
