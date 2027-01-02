import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  Zap,
  ShieldCheck,
  MapPin,
  CreditCard,
  Search,
  Briefcase,
  CalendarCheck2,
  Receipt,
  Wallet,
} from 'lucide-react';

export type AuthShowcaseMode = 'login' | 'register_customer' | 'register_provider';

interface AuthServiceMissionAnimationProps {
  mode?: AuthShowcaseMode;
}

interface FlowStage {
  icon: React.FC<{ className?: string }>;
  color: string;
  bg: string;
  titleEn: string;
  titleBn: string;
  subEn: string;
  subBn: string;
}

const CUSTOMER_STAGES: FlowStage[] = [
  {
    icon: Search,
    color: 'text-sky-400',
    bg: 'bg-sky-500/15 border-sky-400/30',
    titleEn: 'Pick Trade & Slot',
    titleBn: 'সার্ভিস ও সময় বেছে নিন',
    subEn: '17+ Home Services',
    subBn: '১৭+ হোম সার্ভিস ক্যাটাগরি',
  },
  {
    icon: ShieldCheck,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/15 border-emerald-400/30',
    titleEn: 'Verified Pro Matched',
    titleBn: 'যাচাইকৃত কারিগর নিশ্চিত',
    subEn: 'NID & Trade Approved',
    subBn: 'এনআইডি ও দক্ষতা যাচাইকৃত',
  },
  {
    icon: MapPin,
    color: 'text-amber-400',
    bg: 'bg-amber-500/15 border-amber-400/30',
    titleEn: 'Live Dispatch & Timer',
    titleBn: 'লাইভ ট্র্যাকিং ও টাইমার',
    subEn: 'OTP Verified Arrival',
    subBn: 'ওটিপি দিয়ে কাজ শুরু',
  },
  {
    icon: CreditCard,
    color: 'text-violet-400',
    bg: 'bg-violet-500/15 border-violet-400/30',
    titleEn: 'Pay Online or Cash',
    titleBn: 'সহজ ও নিরাপদ পেমেন্ট',
    subEn: 'Zero Extra Fee',
    subBn: 'কোনো বাড়তি চার্জ নেই',
  },
];

const PROVIDER_STAGES: FlowStage[] = [
  {
    icon: Briefcase,
    color: 'text-amber-400',
    bg: 'bg-amber-500/15 border-amber-400/30',
    titleEn: 'Receive Direct & Bid Jobs',
    titleBn: 'ডাইরেক্ট ও বিড কাজ পান',
    subEn: 'Your Rate · Your Area',
    subBn: 'আপনার রেট ও এলাকায়',
  },
  {
    icon: CalendarCheck2,
    color: 'text-sky-400',
    bg: 'bg-sky-500/15 border-sky-400/30',
    titleEn: 'Lock Confirmed Schedule',
    titleBn: 'কনফার্মড শিডিউল সুরক্ষা',
    subEn: 'No Slot Overlaps',
    subBn: 'স্লট কনফ্লিক্ট ছাড়াই',
  },
  {
    icon: Receipt,
    color: 'text-violet-400',
    bg: 'bg-violet-500/15 border-violet-400/30',
    titleEn: 'Issue Hourly Invoice',
    titleBn: 'কাজের শেষে ইনভয়েস',
    subEn: 'Hours × Hourly Rate',
    subBn: 'সময় অনুযায়ী স্বচ্ছ বিল',
  },
  {
    icon: Wallet,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/15 border-emerald-400/30',
    titleEn: 'Mobile Banking Payout',
    titleBn: 'মোবাইল ব্যাংকিং উইথড্র',
    subEn: 'bKash · Nagad · Rocket',
    subBn: 'বিকাশ · নগদ · রকেট',
  },
];

export const AuthServiceMissionAnimation: React.FC<AuthServiceMissionAnimationProps> = ({
  mode = 'login',
}) => {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const isProvider = mode === 'register_provider';
  const stages = isProvider ? PROVIDER_STAGES : CUSTOMER_STAGES;

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
    const id = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % stages.length);
    }, 2600);
    return () => clearInterval(id);
  }, [stages.length, mode]);

  const badgeText = isProvider
    ? (isBn ? 'ভেরিফায়েড সার্ভিস প্রোভাইডার নেটওয়ার্ক' : 'Verified Service Provider Network')
    : (isBn ? 'ভেরিফায়েড লোকাল সার্ভিস মার্কেটপ্লেস · ঢাকা' : 'Verified Local Marketplace · Dhaka');

  const headlineLead = isProvider
    ? (isBn ? 'আপনার কাজের দক্ষতায়' : 'Turn Your Trade Skills')
    : mode === 'register_customer'
      ? (isBn ? 'কাছাকাছি দক্ষ কারিগর খুঁজুন,' : 'Find Trusted Pros Near You,')
      : (isBn ? 'বিশ্বস্ত হোম সার্ভিস,' : 'Verified Home Services,');

  const headlineAccent = isProvider
    ? (isBn ? 'গড়ে তুলুন নিয়মিত আয়।' : 'Into Steady Income.')
    : mode === 'register_customer'
      ? (isBn ? 'ন্যায্য ও স্বচ্ছ রেটে।' : 'At Upfront Prices.')
      : (isBn ? 'মিনিটেই বুকিং।' : 'Booked in Minutes.');

  const activeStage = stages[activeIndex] || stages[0];
  const ActiveIcon = activeStage.icon;

  return (
    <div className="w-full max-w-md select-none space-y-6">
      {/* Top Context Pill */}
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs font-semibold text-amber-300 tracking-wide">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        <span>{badgeText}</span>
      </div>

      {/* Editorial Heading */}
      <h2 className="text-2xl xl:text-[28px] font-bold font-heading tracking-tight text-white leading-[1.24]">
        <span className="block">{headlineLead}</span>
        <span className="block text-amber-400">{headlineAccent}</span>
      </h2>

      {/* Animated Workflow Illustration Canvas */}
      <div
        data-testid="auth-flow-animation"
        className="relative rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-5 shadow-xl overflow-hidden"
      >
        {/* Subtle ambient corner tint */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-amber-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-sky-500/10 blur-3xl"
        />

        {/* Animated SVG Energy Flow Stage */}
        <div className="relative h-36 flex items-center justify-between px-2">
          <svg
            viewBox="0 0 360 130"
            className="absolute inset-0 w-full h-full pointer-events-none"
            fill="none"
            aria-hidden="true"
          >
            {/* Left -> Center Path */}
            <path
              d="M 52 65 C 96 24, 132 24, 174 65"
              stroke="#38BDF8"
              strokeOpacity="0.32"
              strokeWidth="2"
              strokeDasharray="5 5"
            />
            <circle r="3.8" fill="#38BDF8">
              <animateMotion
                dur="2.4s"
                repeatCount="indefinite"
                path="M 52 65 C 96 24, 132 24, 174 65"
              />
            </circle>

            {/* Center -> Right Path */}
            <path
              d="M 186 65 C 228 106, 264 106, 308 65"
              stroke="#F59E0B"
              strokeOpacity="0.4"
              strokeWidth="2"
              strokeDasharray="5 5"
            />
            <circle r="3.8" fill="#FBBF24">
              <animateMotion
                dur="2.4s"
                begin="1.2s"
                repeatCount="indefinite"
                path="M 186 65 C 228 106, 264 106, 308 65"
              />
            </circle>
          </svg>

          {/* Left Node */}
          <div className="relative z-10 flex flex-col items-center gap-1.5">
            <div className="w-12 h-12 rounded-2xl bg-slate-900/90 border border-sky-400/35 flex items-center justify-center shadow-lg">
              {isProvider ? (
                <Briefcase className="w-5 h-5 text-sky-400" />
              ) : (
                <Search className="w-5 h-5 text-sky-400" />
              )}
            </div>
            <span className="text-[10px] font-semibold text-slate-400">
              {isProvider ? (isBn ? 'কাজ' : 'Jobs') : (isBn ? 'সার্চ' : 'Request')}
            </span>
          </div>

          {/* Center Core Hub */}
          <div className="relative z-10 flex flex-col items-center">
            <div className="relative flex items-center justify-center">
              <span className="animate-step-halo absolute inset-0 rounded-2xl border border-amber-400/50" />
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 p-[2px] shadow-[0_0_24px_rgba(245,158,11,0.38)]">
                <div className="w-full h-full rounded-[14px] bg-slate-950 flex items-center justify-center">
                  <Zap className="w-6 h-6 text-amber-400 fill-amber-400/20" />
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Stage Node */}
          <div className="relative z-10 flex flex-col items-center gap-1.5">
            <div
              key={activeStage.titleEn}
              className={`w-12 h-12 rounded-2xl border flex items-center justify-center shadow-lg transition-all duration-300 ${activeStage.bg}`}
            >
              <ActiveIcon className={`w-5 h-5 ${activeStage.color}`} />
            </div>
            <span className="text-[10px] font-semibold text-slate-400">
              {isProvider ? (isBn ? 'আয়' : 'Payout') : (isBn ? 'সমাধান' : 'Solved')}
            </span>
          </div>
        </div>

        {/* Synchronized Animated Stage Card */}
        <div
          key={`${mode}-${activeIndex}`}
          className="mt-2 rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-all duration-300"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${activeStage.bg}`}>
              <ActiveIcon className={`w-4 h-4 ${activeStage.color}`} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {isBn ? activeStage.titleBn : activeStage.titleEn}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {isBn ? activeStage.subBn : activeStage.subEn}
              </p>
            </div>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/[0.06] text-amber-300 shrink-0 tabular-nums">
            {activeIndex + 1}/{stages.length}
          </span>
        </div>

        {/* Stage Progress Dots */}
        <div className="mt-3 grid grid-cols-4 gap-1.5" role="tablist" aria-label="Workflow stages">
          {stages.map((st, idx) => (
            <button
              key={st.titleEn}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={isBn ? st.titleBn : st.titleEn}
              className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                idx === activeIndex
                  ? 'bg-amber-400'
                  : 'bg-white/15 hover:bg-white/25'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export const AuthBrandShowcase = AuthServiceMissionAnimation;
