import React from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  ShieldCheck,
  CalendarClock,
  CreditCard,
  Briefcase,
  CalendarCheck2,
  Wallet,
} from 'lucide-react';

export type AuthShowcaseMode = 'login' | 'register_customer' | 'register_provider';

interface AuthServiceMissionAnimationProps {
  mode?: AuthShowcaseMode;
}

interface FeaturePillar {
  icon: React.FC<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  titleEn: string;
  titleBn: string;
  descEn: string;
  descBn: string;
}

const CUSTOMER_PILLARS: FeaturePillar[] = [
  {
    icon: ShieldCheck,
    iconBg: 'bg-emerald-500/15 border-emerald-400/25',
    iconColor: 'text-emerald-400',
    titleEn: 'NID & Trade Verified Specialists',
    titleBn: 'এনআইডি ও ট্রেড যাচাইকৃত কারিগর',
    descEn: 'Every provider is admin-reviewed with verified identity before appearing in search.',
    descBn: 'অ্যাডমিন দ্বারা এনআইডি ও দক্ষতা যাচাইয়ের পরই কারিগর সার্চে যুক্ত হন।',
  },
  {
    icon: CalendarClock,
    iconBg: 'bg-sky-500/15 border-sky-400/25',
    iconColor: 'text-sky-400',
    titleEn: 'Exact Time Slots & Live Tracking',
    titleBn: 'নির্ধারিত সময় ও লাইভ আপডেট',
    descEn: 'Choose your preferred slot with automatic conflict guards and real-time booking chat.',
    descBn: 'সময়ের সংঘাত এড়িয়ে পছন্দের স্লটে বুকিং দিন এবং সরাসরি চ্যাট ও ট্র্যাক করুন।',
  },
  {
    icon: CreditCard,
    iconBg: 'bg-amber-500/15 border-amber-400/25',
    iconColor: 'text-amber-400',
    titleEn: 'Zero Markup — Pay Online or Cash',
    titleBn: 'কোনো বাড়তি ফি ছাড়াই সহজ পেমেন্ট',
    descEn: 'Pay locked invoices securely via SSLCommerz (bKash, Nagad, Card) or Cash.',
    descBn: 'কাজ শেষে SSLCommerz (বিকাশ, নগদ, কার্ড) বা ক্যাশে স্বচ্ছভাবে পেমেন্ট করুন।',
  },
];

const PROVIDER_PILLARS: FeaturePillar[] = [
  {
    icon: Briefcase,
    iconBg: 'bg-amber-500/15 border-amber-400/25',
    iconColor: 'text-amber-400',
    titleEn: 'Direct Hourly & Open-Bid Jobs',
    titleBn: 'ডাইরেক্ট বুকিং ও ওপেন বিড কাজ',
    descEn: 'Set your own hourly rates across 17 categories or quote on nearby customer requests.',
    descBn: '১৭টি ক্যাটাগরিতে আপনার ঘণ্টা প্রতি রেট সেট করুন অথবা ওপেন জবে বিড পাঠান।',
  },
  {
    icon: CalendarCheck2,
    iconBg: 'bg-sky-500/15 border-sky-400/25',
    iconColor: 'text-sky-400',
    titleEn: 'Confirmed Schedule Protection',
    titleBn: 'কনফার্মড শিডিউল ও স্লট সুরক্ষা',
    descEn: 'Accepted bookings lock future time slots automatically so jobs never overlap.',
    descBn: 'গৃহীত বুকিংয়ের সময় স্বয়ংক্রিয়ভাবে লক থাকে — ডাবল-বুকিংয়ের ঝামেলা নেই।',
  },
  {
    icon: Wallet,
    iconBg: 'bg-emerald-500/15 border-emerald-400/25',
    iconColor: 'text-emerald-400',
    titleEn: 'Clear Wallet & Mobile Withdrawals',
    titleBn: 'স্বচ্ছ ওয়ালেট ও মোবাইল উইথড্র',
    descEn: 'Keep cash earnings in hand and withdraw online earnings via bKash, Nagad & Rocket.',
    descBn: 'ক্যাশ আয় হাতেই রাখুন এবং অনলাইন ব্যালেন্স বিকাশ, নগদ বা রকেটে উইথড্র করুন।',
  },
];

export const AuthServiceMissionAnimation: React.FC<AuthServiceMissionAnimationProps> = ({
  mode = 'login',
}) => {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const isProvider = mode === 'register_provider';
  const pillars = isProvider ? PROVIDER_PILLARS : CUSTOMER_PILLARS;

  const badgeText = isProvider
    ? (isBn ? 'ভেরিফায়েড সার্ভিস প্রোভাইডার নেটওয়ার্ক' : 'Verified Service Provider Network')
    : (isBn ? 'ভেরিফায়েড লোকাল সার্ভিস মার্কেটপ্লেস · ঢাকা' : 'Verified Local Marketplace · Dhaka');

  const headline = isProvider
    ? (isBn ? 'দক্ষ কাজ ও সরাসরি বুকিংয়ে আপনার সার্ভিস ব্যবসা বাড়ান।' : 'Grow your trade with direct bookings and verified customers.')
    : mode === 'register_customer'
      ? (isBn ? 'মিনিটেই যাচাইকৃত কারিগর বুক করুন — স্বচ্ছ রেটে।' : 'Book verified local specialists in minutes with upfront clarity.')
      : (isBn ? 'আপনার সময়মতো বিশ্বস্ত বাসা ও অফিসের সার্ভিস স্পেশালিস্ট।' : 'Trusted home and office specialists, right on your schedule.');

  const subtitle = isProvider
    ? (isBn
      ? 'আপনার দক্ষতা, এলাকা ও সময় অনুযায়ী কাজ নিন — সম্পূর্ণ স্বচ্ছ কমিশন ও ইনভয়েস সিস্টেমের সাথে।'
      : 'Manage direct jobs, quotes, confirmed schedules, and mobile payouts from one clean dashboard.')
    : (isBn
      ? 'ইলেকট্রিক্যাল, প্লাম্বিং, এসি ও অ্যাপ্লায়েন্সসহ ১৭টি ক্যাটাগরিতে দ্রুত ও নিরাপদ সমাধান।'
      : 'Electrical, plumbing, AC repair, and 14 more household categories — tracked from booking to receipt.');

  return (
    <div className="w-full max-w-md select-none space-y-6">
      {/* Top Context Pill */}
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs font-semibold text-amber-300 tracking-wide">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        <span>{badgeText}</span>
      </div>

      {/* Editorial Heading */}
      <div className="space-y-2.5">
        <h2 className="text-2xl xl:text-[28px] font-bold font-heading tracking-tight text-white leading-[1.22]">
          {headline}
        </h2>
        <p className="text-[13px] text-slate-300/85 leading-relaxed">
          {subtitle}
        </p>
      </div>

      {/* Structured Value Pillars */}
      <div className="space-y-3">
        {pillars.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.titleEn}
              className="flex items-start gap-3.5 p-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.05] hover:border-white/15 transition-colors"
            >
              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${item.iconBg}`}>
                <Icon className={`w-4 h-4 ${item.iconColor}`} />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-white leading-snug">
                  {isBn ? item.titleBn : item.titleEn}
                </p>
                <p className="text-xs text-slate-400 leading-relaxed mt-0.5">
                  {isBn ? item.descBn : item.descEn}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Clean Capability Strip */}
      <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-300">
        <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08]">
          {isBn ? '১৭+ ক্যাটাগরি' : '17+ Categories'}
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08]">
          {isBn ? 'English / বাংলা' : 'EN / বাংলা'}
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08]">
          {isBn ? '২৪/৭ জরুরি সেবা' : '24/7 Emergency'}
        </span>
      </div>
    </div>
  );
};

export const AuthBrandShowcase = AuthServiceMissionAnimation;
