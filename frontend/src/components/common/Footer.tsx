import React from 'react';
import { Link } from 'react-router-dom';
import { Zap, Phone } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';

export const Footer: React.FC = () => {
  const { language } = useLanguage();
  const { user, isElectrician, isAdmin } = useAuth();
  const isBn = language === 'bn';

  return (
    <footer className="bg-[#F4F5F7] dark:bg-[#07080D] border-t border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-[#a3a9b8] transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Upper Asymmetric Utility Split */}
        <div className="py-12 grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-8">
          {/* Brand & Direct Dispatch Line */}
          <div className="md:col-span-5 flex flex-col justify-between">
            <div>
              <Link to="/" className="inline-flex items-center gap-2 group">
                <Zap className="w-4 h-4 stroke-[2] text-amber-500" />
                <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-[#eef0f5]">
                  VoltFix
                </span>
              </Link>
              <p className="mt-3 text-xs sm:text-sm text-slate-600 dark:text-[#a3a9b8] max-w-sm leading-relaxed font-normal">
                {isBn
                  ? 'ঢাকায় ইলেকট্রিক্যাল, প্লাম্বিং, এসি ও গৃহস্থালি মেরামতে ভেরিফাইড টেকনিশিয়ান সেবা'
                  : 'Verified electrical, plumbing, AC, and home repair technicians across Dhaka'}
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-white/[0.06] flex flex-wrap items-center gap-4 max-w-sm">
              <a
                href="tel:+8801700865834"
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-[#eef0f5] hover:text-amber-600 dark:hover:text-amber-400 tabular-nums transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                <Phone className="w-3.5 h-3.5 stroke-[1.5] text-slate-400 dark:text-[#7a8296]" />
                <span>{isBn ? '+৮৮০ ১৭০০-৮৬৫-৮৩৪' : '+880 1700-865-834'}</span>
              </a>
              <span className="text-xs text-slate-400 dark:text-[#7a8296]">
                {isBn ? 'ঢাকা · ২৪/৭' : 'Dhaka · 24/7'}
              </span>
            </div>
          </div>

          {/* Right Navigation & Preferences */}
          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            {isAdmin ? (
              <div>
                <h4 className="text-xs font-medium text-slate-900 dark:text-[#eef0f5] mb-3">
                  {isBn ? 'অ্যাডমিন কনসোল' : 'Admin console'}
                </h4>
                <ul className="space-y-2 text-xs">
                  <li>
                    <Link
                      to="/admin?tab=overview"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'ওভারভিউ ও আয়' : 'Overview'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/admin?tab=verifications"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'ভেরিফিকেশন কিউ' : 'Verification queue'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/admin?tab=users"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'ব্যবহারকারী ডিরেক্টরি' : 'User directory'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/admin?tab=disputes"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'বিরোধ ডেস্ক' : 'Dispute desk'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/admin?tab=categories"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'ক্যাটাগরি' : 'Categories'}
                    </Link>
                  </li>
                </ul>
              </div>
            ) : isElectrician ? (
              <div>
                <h4 className="text-xs font-medium text-slate-900 dark:text-[#eef0f5] mb-3">
                  {isBn ? 'প্রোভাইডার টুলস' : 'Provider tools'}
                </h4>
                <ul className="space-y-2 text-xs">
                  <li>
                    <Link
                      to="/electrician/dashboard?tab=jobs"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'ওয়ার্কবেঞ্চ কিউ' : 'Workbench queue'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/electrician/dashboard?tab=map"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'গ্রাহক ম্যাপ' : 'Customer map'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/electrician/dashboard?tab=bids"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'উন্মুক্ত বিড বোর্ড' : 'Open bids board'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/settings#rates"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'রেট, সার্ভিস ও সময়সূচী' : 'Rates, services & schedule'}
                    </Link>
                  </li>
                </ul>
              </div>
            ) : (
              <div>
                <h4 className="text-xs font-medium text-slate-900 dark:text-[#eef0f5] mb-3">
                  {isBn ? 'সেবাসমূহ' : 'Services'}
                </h4>
                <ul className="space-y-2 text-xs">
                  <li>
                    <Link
                      to="/search?categoryId=electrical-services"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'ইলেকট্রিক্যাল ওয়্যারিং' : 'Electrical wiring'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/search?categoryId=plumbing-sanitary"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'প্লাম্বিং ও স্যানিটারি' : 'Plumbing & sanitary'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/search?categoryId=ac-refrigeration"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'এসি ও রেফ্রিজারেশন' : 'AC & refrigeration'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/search?categoryId=appliance-repair"
                      className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                    >
                      {isBn ? 'অ্যাপ্লায়েন্স মেরামত' : 'Appliance repair'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/search?emergencyOnly=true"
                      className="text-rose-600 dark:text-rose-400 hover:underline transition-colors"
                    >
                      {isBn ? '২৪/৭ জরুরি সেবা' : '24/7 emergency'}
                    </Link>
                  </li>
                </ul>
              </div>
            )}

            <div>
              <h4 className="text-xs font-medium text-slate-900 dark:text-[#eef0f5] mb-3">
                {isBn ? 'প্ল্যাটফর্ম' : 'Platform'}
              </h4>
              <ul className="space-y-2 text-xs">
                {isAdmin ? (
                  <>
                    <li>
                      <Link
                        to="/admin?tab=logs"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'অডিট লগ' : 'Audit logs'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/#how-it-works"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'কীভাবে কাজ করে' : 'How it works'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/settings"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'অ্যাকাউন্ট সেটিংস' : 'Account settings'}
                      </Link>
                    </li>
                  </>
                ) : isElectrician ? (
                  <>
                    <li>
                      <Link
                        to="/electrician/dashboard?tab=map"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'কাছাকাছি গ্রাহক খুঁজুন' : 'Find nearby customers'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/#how-it-works"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'কীভাবে কাজ করে' : 'How it works'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/settings"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'অ্যাকাউন্ট সেটিংস' : 'Account settings'}
                      </Link>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <Link
                        to="/search"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'কারিগর খুঁজুন' : 'Find specialists'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/#how-it-works"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'কীভাবে কাজ করে' : 'How it works'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/register"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'অ্যাকাউন্ট খুলুন' : 'Create account'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/login"
                        className="hover:text-slate-900 dark:hover:text-[#eef0f5] transition-colors"
                      >
                        {isBn ? 'লগইন' : 'Log in'}
                      </Link>
                    </li>
                  </>
                )}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h4 className="text-xs font-medium text-slate-900 dark:text-[#eef0f5] mb-3">
                {isBn ? 'পছন্দসমূহ' : 'Preferences'}
              </h4>
              {user ? (
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
                >
                  {isBn ? 'সেটিংসে ভাষা ও থিম পরিবর্তন করুন' : 'Change theme & language in Settings'}
                </Link>
              ) : (
                <div className="flex items-center gap-2">
                  <ThemeToggle />
                  <LanguageSwitcher />
                </div>
              )}
              <p className="mt-3 text-xs text-slate-500 dark:text-[#7a8296] leading-relaxed">
                {isBn
                  ? 'বুকিংয়ে ঠিকানা সুরক্ষিত থাকে'
                  : 'Customer addresses masked until accepted'}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Hairline Meta Bar */}
        <div className="py-5 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#7a8296] tabular-nums">
          <p>{isBn ? '© ২০২৬ ভোল্টফিক্স' : '© 2026 VoltFix'}</p>
          <p>{isBn ? 'ঢাকা, বাংলাদেশ' : 'Dhaka, Bangladesh'}</p>
        </div>
      </div>
    </footer>
  );
};
