import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { electricianService } from '../services/electrician.service';
import { Category } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { TypewriterSearchInput } from '../components/common/TypewriterSearchInput';
import { HeroDispatchIllustration } from '../components/home/HeroDispatchIllustration';
import { HomeAssistantWidget } from '../components/home/HomeAssistantWidget';
import { getLocalizedCategoryName } from '../utils/categoryLabel';
import {
  Zap,
  Search,
  ShieldCheck,
  Clock,
  Banknote,
  Award,
  PhoneCall,
  MapPin,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Navigation,
  Droplets,
  Wind,
  Tv,
  Hammer,
  Paintbrush,
  AlertTriangle,
  Compass,
  Briefcase,
  Users,
  Layers,
} from 'lucide-react';

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'electrical', name: 'Electrical Wiring', slug: 'electrical-wiring', description: '', isActive: true },
  { id: 'plumbing', name: 'Plumbing & Pipe', slug: 'plumbing-pipe', description: '', isActive: true },
  { id: 'ac-cooling', name: 'AC & Cooling', slug: 'ac-cooling', description: '', isActive: true },
  { id: 'appliances', name: 'Home Appliances', slug: 'home-appliances', description: '', isActive: true },
  { id: 'carpentry', name: 'Carpentry & Wood', slug: 'carpentry-wood', description: '', isActive: true },
  { id: 'painting', name: 'Painting & Wall Care', slug: 'painting-wall-care', description: '', isActive: true },
  { id: 'cleaning', name: 'Deep Home Cleaning', slug: 'deep-home-cleaning', description: '', isActive: true },
  { id: 'emergency', name: '24/7 Emergency Repairs', slug: 'emergency-repairs', description: '', isActive: true },
];

export const HomePage: React.FC = () => {
  const { t, language } = useLanguage();
  const { isElectrician, isAdmin } = useAuth();
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [activeStep, setActiveStep] = useState(0);
  const [isStepHovered, setIsStepHovered] = useState(false);
  const carouselRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (isStepHovered) return;
    const timer = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % 3);
    }, 2400);
    return () => clearInterval(timer);
  }, [isStepHovered]);

  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftStartRef = useRef(0);
  const scrollPosRef = useRef(0);
  const dragDistanceRef = useRef(0);
  const isHoveredRef = useRef(false);

  useEffect(() => {
    let animationId: number;
    const step = () => {
      const el = carouselRef.current;
      if (el && !isDraggingRef.current && !isHoveredRef.current) {
        const halfWidth = el.scrollWidth / 2;
        if (Math.abs(el.scrollLeft - scrollPosRef.current) > 2) {
          scrollPosRef.current = el.scrollLeft;
        }
        scrollPosRef.current += 0.75;
        if (halfWidth > 0 && scrollPosRef.current >= halfWidth) {
          scrollPosRef.current -= halfWidth;
        }
        el.scrollLeft = scrollPosRef.current;
      }
      animationId = requestAnimationFrame(step);
    };
    animationId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationId);
  }, []);

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      isDraggingRef.current = false;
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, []);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = carouselRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    startXRef.current = e.pageX - el.offsetLeft;
    scrollLeftStartRef.current = el.scrollLeft;
    dragDistanceRef.current = 0;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const el = carouselRef.current;
    if (!el) return;
    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const walk = x - startXRef.current;
    dragDistanceRef.current = Math.abs(walk);
    let newScrollLeft = scrollLeftStartRef.current - walk;
    const halfWidth = el.scrollWidth / 2;
    if (halfWidth > 0) {
      while (newScrollLeft >= halfWidth) {
        newScrollLeft -= halfWidth;
        scrollLeftStartRef.current -= halfWidth;
      }
      while (newScrollLeft < 0) {
        newScrollLeft += halfWidth;
        scrollLeftStartRef.current += halfWidth;
      }
    }
    el.scrollLeft = newScrollLeft;
    scrollPosRef.current = newScrollLeft;
  };

  const handleMouseUpOrLeave = () => {
    isDraggingRef.current = false;
  };

  const handleMouseEnter = () => {
    isHoveredRef.current = true;
  };

  const handleMouseLeave = () => {
    isDraggingRef.current = false;
    isHoveredRef.current = false;
  };

  useEffect(() => {
    electricianService
      .getCategories()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setCategories(data);
        }
      })
      .catch(() => { });
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery) params.set('query', searchQuery);
    if (selectedCategory) params.set('categoryId', selectedCategory);
    navigate(`/search?${params.toString()}`);
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100 overflow-x-hidden transition-colors">
      {/* 1. HERO SECTION */}
      <section className="relative pt-8 pb-14 md:pt-12 md:pb-20 px-4 sm:px-6 lg:px-8 w-full border-b border-slate-200/80 dark:border-white/[0.08]">
        <div className="w-full max-w-5xl mx-auto text-center relative z-10">
          {isAdmin ? (
            <>
              {/* Admin Control Badge */}
              <Link
                to="/admin?tab=verifications"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-400 text-xs font-semibold mb-6 hover:bg-amber-500/15 transition-colors"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>
                  {language === 'bn'
                    ? 'প্ল্যাটফর্ম গভর্ন্যান্স ও নিয়ন্ত্রণ কেন্দ্র'
                    : 'Platform Governance & Control'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>

              <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] mb-5">
                {language === 'bn' ? 'অ্যাডমিন কনসোল, ' : 'Admin Console, '}
                <span className="text-amber-500 dark:text-amber-400">
                  {language === 'bn' ? 'লাইভ অপারেশনস।' : 'Live Operations.'}
                </span>
              </h1>

              <p className="text-sm sm:text-base text-slate-950 dark:text-slate-100 max-w-2xl mx-auto mb-8 leading-relaxed font-normal">
                {language === 'bn'
                  ? 'টেকনিশিয়ান ভেরিফিকেশন অনুমোদন করুন, ব্যবহারকারী অ্যাকাউন্ট পরিচালনা করুন, বিরোধ নিষ্পত্তি করুন এবং সার্ভিস ক্যাটাগরি নিয়ন্ত্রণ করুন।'
                  : 'Approve provider KYC verifications, manage user accounts, resolve service disputes, and configure active trade categories.'}
              </p>

              {/* Admin Action Panel (replaces customer specialist search) */}
              <div className="p-3 rounded-2xl glass-panel w-full max-w-3xl mx-auto shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-center">
                <Link
                  to="/admin"
                  className="btn-primary flex-1 justify-center !py-3 !px-5"
                >
                  <ShieldCheck className="w-4 h-4 text-slate-950" />
                  <span>{language === 'bn' ? 'অ্যাডমিন কনসোল খুলুন' : 'Open Admin Console'}</span>
                  <ArrowRight className="w-4 h-4 text-slate-950" />
                </Link>
                <Link
                  to="/admin?tab=verifications"
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-slate-900 dark:bg-white/10 text-white hover:bg-slate-800 dark:hover:bg-white/15 font-semibold text-xs sm:text-sm transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 text-amber-400" />
                  <span>{language === 'bn' ? 'ভেরিফিকেশন কিউ' : 'Verification Queue'}</span>
                </Link>
                <Link
                  to="/admin?tab=users"
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-amber-500/50 font-semibold text-xs sm:text-sm transition-colors"
                >
                  <Users className="w-4 h-4 text-amber-500" />
                  <span>{language === 'bn' ? 'ব্যবহারকারী ডিরেক্টরি' : 'User Directory'}</span>
                </Link>
              </div>

              {/* Admin highlights */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  {language === 'bn' ? 'এনআইডি ও লাইসেন্স যাচাই' : 'NID & License Approvals'}
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-amber-500" />
                  {language === 'bn' ? 'বিরোধ নিষ্পত্তি ডেস্ক' : 'Dispute Resolution Desk'}
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-cyan-500" />
                  {language === 'bn' ? 'লাইভ অডিট লগ' : 'Live Platform Audit Logs'}
                </span>
              </div>
            </>
          ) : isElectrician ? (
            <>
              {/* Provider Dispatch Map Badge */}
              <Link
                to="/electrician/dashboard?tab=map"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-400 text-xs font-semibold mb-6 hover:bg-amber-500/15 transition-colors"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>
                  {language === 'bn'
                    ? 'গ্রাহকের লোকেশন ও কাজের ম্যাপ সক্রিয়'
                    : 'Live Customer Job Map Active'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>

              <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] mb-5">
                {language === 'bn' ? 'কাছাকাছি গ্রাহকের কাজ, ' : 'Nearby Customer Jobs, '}
                <span className="text-amber-500 dark:text-amber-400">
                  {language === 'bn' ? 'তাৎক্ষণিক ডিসপ্যাচ।' : 'Ready to Accept.'}
                </span>
              </h1>

              <p className="text-sm sm:text-base text-slate-950 dark:text-slate-100 max-w-2xl mx-auto mb-8 leading-relaxed font-normal">
                {language === 'bn'
                  ? 'লাইভ ম্যাপে গ্রাহকের লোকেশন দেখুন, উন্মুক্ত কাজের অনুরোধে বিড জমা দিন এবং আপনার ওয়ার্কবেঞ্চ কিউ পরিচালনা করুন।'
                  : 'Inspect customer locations on the live dispatch map, send upfront quotes on open service requests, and manage your active workbench queue.'}
              </p>

              {/* Service Provider Action Panel (replaces customer specialist search) */}
              <div className="p-3 rounded-2xl glass-panel w-full max-w-3xl mx-auto shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-center">
                <Link
                  to="/electrician/dashboard?tab=map"
                  className="btn-primary flex-1 justify-center !py-3 !px-5"
                >
                  <Compass className="w-4 h-4 text-slate-950" />
                  <span>{language === 'bn' ? 'গ্রাহক ম্যাপ দেখুন' : 'Open Customer Map'}</span>
                  <ArrowRight className="w-4 h-4 text-slate-950" />
                </Link>
                <Link
                  to="/electrician/dashboard?tab=bids"
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-slate-900 dark:bg-white/10 text-white hover:bg-slate-800 dark:hover:bg-white/15 font-semibold text-xs sm:text-sm transition-colors"
                >
                  <Zap className="w-4 h-4 text-amber-400" />
                  <span>{language === 'bn' ? 'উন্মুক্ত বিড বোর্ড' : 'Open Bids Board'}</span>
                </Link>
                <Link
                  to="/electrician/dashboard?tab=jobs"
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-amber-500/50 font-semibold text-xs sm:text-sm transition-colors"
                >
                  <Briefcase className="w-4 h-4 text-amber-500" />
                  <span>{language === 'bn' ? 'ওয়ার্কবেঞ্চ কিউ' : 'Workbench Queue'}</span>
                </Link>
              </div>

              {/* Provider highlights */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  {language === 'bn' ? 'লাইভ গ্রাহক ম্যাপ' : 'Live Customer Map'}
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-amber-500" />
                  {language === 'bn' ? 'সরাসরি বিড ও দরপত্র' : 'Direct Quote Bidding'}
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-cyan-500" />
                  {language === 'bn' ? 'দ্রুত ওয়ার্কবেঞ্চ পেমেন্ট' : 'Verified Payout Tracking'}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex justify-center mb-5">
                <Link to="/" className="inline-flex items-center gap-2.5 group">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 dark:bg-amber-400/10 border border-amber-500/25 flex items-center justify-center text-amber-500 transition-all group-hover:scale-105 group-hover:bg-amber-500 group-hover:text-slate-950">
                    <Zap className="w-5 h-5 fill-current" />
                  </div>
                  <span className="text-2xl font-bold font-heading tracking-tight text-slate-900 dark:text-white leading-none">
                    Volt<span className="text-amber-500 dark:text-amber-400">Fix</span>
                  </span>
                </Link>
              </div>

              <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] mb-5">
                {t('heroTitlePrefix')}{' '}
                <span className="text-amber-500 dark:text-amber-400">
                  {t('heroTitleHighlight')}
                </span>
              </h1>

              <p className="text-sm sm:text-base text-slate-950 dark:text-slate-100 max-w-2xl mx-auto mb-8 leading-relaxed font-normal">
                {t('heroSubtitle')}
              </p>

              {/* Search Form Card */}
              <form
                onSubmit={handleSearchSubmit}
                className="p-2 rounded-2xl md:rounded-full bg-white/95 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.1] w-full max-w-3xl mx-auto shadow-lg shadow-slate-900/5 dark:shadow-black/30 flex flex-col md:flex-row gap-2 items-center transition-all focus-within:border-amber-500/60 focus-within:ring-4 focus-within:ring-amber-500/10"
              >
                <div className="flex-1 flex items-center gap-3 pl-2 pr-3 py-1.5 w-full">
                  <div className="w-8 h-8 rounded-full bg-amber-500/10 dark:bg-amber-400/10 flex items-center justify-center text-amber-500 shrink-0">
                    <Search className="w-4 h-4" />
                  </div>
                  <TypewriterSearchInput
                    value={searchQuery}
                    onChange={setSearchQuery}
                    language={language}
                    fallbackPlaceholder={t('heroSearchPlaceholder')}
                    className="w-full bg-transparent text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
                  />
                </div>

                <div className="w-full md:w-48 px-3.5 py-2 rounded-xl md:rounded-full bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-white/[0.06]">
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="w-full bg-transparent text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t('allCategories')}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {getLocalizedCategoryName(c, language)}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="group btn-primary w-full md:w-auto !rounded-xl md:!rounded-full !py-2.5 !px-6 shadow-md shadow-amber-500/20 hover:shadow-amber-500/30"
                >
                  <span>{t('heroFindButton')}</span>
                  <ArrowRight className="w-4 h-4 text-slate-950 transition-transform group-hover:translate-x-0.5" />
                </button>
              </form>

              {/* Quiet Specification Strip */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] leading-5 font-medium text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 stroke-[1.5] text-slate-500 dark:text-slate-400 shrink-0" />
                  <span>{t('footerGuar1Title')}</span>
                </span>
                <span className="hidden sm:block h-3.5 w-px bg-slate-200 dark:bg-white/[0.1]" aria-hidden="true" />
                <span className="inline-flex items-center gap-2">
                  <Banknote className="w-4 h-4 stroke-[1.5] text-slate-500 dark:text-slate-400 shrink-0" />
                  <span>{t('footerGuar3Title')}</span>
                </span>
                <span className="hidden sm:block h-3.5 w-px bg-slate-200 dark:bg-white/[0.1]" aria-hidden="true" />
                <span className="inline-flex items-center gap-2">
                  <Clock className="w-4 h-4 stroke-[1.5] text-slate-500 dark:text-slate-400 shrink-0" />
                  <span>{t('footerGuar2Title')}</span>
                </span>
              </div>
            </>
          )}
        </div>
      </section>

      {/* ANIMATED DISPATCH ILLUSTRATION */}
      <HeroDispatchIllustration />

      {/* 2. HOUSEHOLD & TRADE SERVICES CATALOG */}
      <section className="py-10 sm:py-14 px-4 sm:px-6 lg:px-8 border-b border-slate-200/80 dark:border-white/[0.08] transition-colors w-full">
        <div className="w-full max-w-6xl mx-auto">
          {/* Header Row with Centered Title & View All Link */}
          <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-3 mb-6">
            <div className="hidden sm:block" />
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-center">
              {t('topCategories')}
            </h2>
            <div className="flex items-center justify-center sm:justify-end shrink-0">
              <Link
                to={isAdmin ? '/admin?tab=categories' : isElectrician ? '/electrician/dashboard?tab=bids' : '/search'}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
              >
                <span>
                  {isAdmin
                    ? (language === 'bn' ? 'ক্যাটাগরি পরিচালনা' : 'Manage categories')
                    : isElectrician
                      ? (language === 'bn' ? 'উন্মুক্ত কাজ দেখুন' : 'View open jobs')
                      : t('viewAllServices')}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Continuous Nonstop Service Carousel (Auto-scrolls & Drag-to-scroll) */}
          <div
            ref={carouselRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className="flex gap-3.5 overflow-x-auto pb-2 select-none cursor-grab active:cursor-grabbing [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
            {[
              ...[
                {
                  slug: 'electrical-services',
                  name: language === 'bn' ? 'ইলেকট্রিক্যাল ওয়্যারিং' : 'Electrical Wiring',
                  desc: language === 'bn' ? 'ব্রেকার, ওয়্যারিং ও শর্ট সার্কিট' : 'Breakers, wiring & short circuits',
                  icon: Zap,
                  price: language === 'bn' ? '৳৩৫০ থেকে' : 'from ৳350',
                  topBorder: 'border-t-amber-500',
                  iconStyle: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 group-hover:bg-amber-500 group-hover:text-slate-950',
                  hoverBorder: 'hover:border-amber-500/50',
                },
                {
                  slug: 'plumbing-sanitary',
                  name: language === 'bn' ? 'প্লাম্বিং ও স্যানিটারি' : 'Plumbing & Sanitary',
                  desc: language === 'bn' ? 'পাইপ লিক, ট্যাপ ও মোটর পাম্প' : 'Pipe leaks, taps & water pumps',
                  icon: Droplets,
                  price: language === 'bn' ? '৳৩০০ থেকে' : 'from ৳300',
                  topBorder: 'border-t-sky-500',
                  iconStyle: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20 group-hover:bg-sky-500 group-hover:text-white',
                  hoverBorder: 'hover:border-sky-500/50',
                },
                {
                  slug: 'ac-refrigeration',
                  name: language === 'bn' ? 'এসি ও রেফ্রিজারেশন' : 'AC & Refrigeration',
                  desc: language === 'bn' ? 'জেট ওয়াশ সার্ভিসিং ও গ্যাস রিফিল' : 'Jet wash servicing & gas refill',
                  icon: Wind,
                  price: language === 'bn' ? '৳৫০০ থেকে' : 'from ৳500',
                  topBorder: 'border-t-cyan-500',
                  iconStyle: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20 group-hover:bg-cyan-500 group-hover:text-slate-950',
                  hoverBorder: 'hover:border-cyan-500/50',
                },
                {
                  slug: 'appliance-repair',
                  name: language === 'bn' ? 'হোম অ্যাপ্লায়েন্স মেরামত' : 'Appliance Repair',
                  desc: language === 'bn' ? 'ওয়াশিং মেশিন, ওভেন ও গিজার' : 'Washing machine, oven & geysers',
                  icon: Tv,
                  price: language === 'bn' ? '৳৩৫০ থেকে' : 'from ৳350',
                  topBorder: 'border-t-indigo-500',
                  iconStyle: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 group-hover:bg-indigo-500 group-hover:text-white',
                  hoverBorder: 'hover:border-indigo-500/50',
                },
                {
                  slug: 'carpentry-woodwork',
                  name: language === 'bn' ? 'কার্পেন্ট্রি ও কাঠমিস্ত্রি' : 'Carpentry & Woodwork',
                  desc: language === 'bn' ? 'তালা, কব্জা, ড্রয়ার ও আসবাব' : 'Locks, hinges, doors & furniture',
                  icon: Hammer,
                  price: language === 'bn' ? '৳৪০০ থেকে' : 'from ৳400',
                  topBorder: 'border-t-orange-500',
                  iconStyle: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20 group-hover:bg-orange-500 group-hover:text-white',
                  hoverBorder: 'hover:border-orange-500/50',
                },
                {
                  slug: 'painting-wall-care',
                  name: language === 'bn' ? 'পেইন্টিং ও ড্যাম প্রুফ' : 'Painting & Wall Care',
                  desc: language === 'bn' ? 'ওয়াল পুটি, কালার ও ওয়াটারপ্রুফ' : 'Wall putty, paints & waterproofing',
                  icon: Paintbrush,
                  price: language === 'bn' ? '৳৬০০ থেকে' : 'from ৳600',
                  topBorder: 'border-t-pink-500',
                  iconStyle: 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20 group-hover:bg-pink-500 group-hover:text-white',
                  hoverBorder: 'hover:border-pink-500/50',
                },
                {
                  slug: 'house-cleaning',
                  name: language === 'bn' ? 'ডিপ হোম ক্লিনিং' : 'Deep Home Cleaning',
                  desc: language === 'bn' ? 'ফুল ফ্ল্যাট ও কিচেন ডিপ ক্লিন' : 'Full apartment & kitchen cleaning',
                  icon: Sparkles,
                  price: language === 'bn' ? '৳১,২০০ থেকে' : 'from ৳1,200',
                  topBorder: 'border-t-emerald-500',
                  iconStyle: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 group-hover:bg-emerald-500 group-hover:text-slate-950',
                  hoverBorder: 'hover:border-emerald-500/50',
                },
                {
                  slug: 'emergency-repairs',
                  name: language === 'bn' ? '২৪/৭ জরুরি রিপেয়ার' : '24/7 Emergency Repairs',
                  desc: language === 'bn' ? '৩০ মিনিটে অগ্রাধিকার ডিসপ্যাচ' : 'Priority rapid dispatch in 30m',
                  icon: AlertTriangle,
                  price: language === 'bn' ? '৳৪৫০ থেকে' : 'from ৳450',
                  topBorder: 'border-t-rose-500',
                  iconStyle: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25 group-hover:bg-rose-500 group-hover:text-white',
                  hoverBorder: 'hover:border-rose-500/60',
                  isEmergency: true,
                },
              ],
              ...[
                {
                  slug: 'electrical-services-dup',
                  name: language === 'bn' ? 'ইলেকট্রিক্যাল ওয়্যারিং' : 'Electrical Wiring',
                  desc: language === 'bn' ? 'ব্রেকার, ওয়্যারিং ও শর্ট সার্কিট' : 'Breakers, wiring & short circuits',
                  icon: Zap,
                  price: language === 'bn' ? '৳৩৫০ থেকে' : 'from ৳350',
                  topBorder: 'border-t-amber-500',
                  iconStyle: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 group-hover:bg-amber-500 group-hover:text-slate-950',
                  hoverBorder: 'hover:border-amber-500/50',
                },
                {
                  slug: 'plumbing-sanitary-dup',
                  name: language === 'bn' ? 'প্লাম্বিং ও স্যানিটারি' : 'Plumbing & Sanitary',
                  desc: language === 'bn' ? 'পাইপ লিক, ট্যাপ ও মোটর পাম্প' : 'Pipe leaks, taps & water pumps',
                  icon: Droplets,
                  price: language === 'bn' ? '৳৩০০ থেকে' : 'from ৳300',
                  topBorder: 'border-t-sky-500',
                  iconStyle: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20 group-hover:bg-sky-500 group-hover:text-white',
                  hoverBorder: 'hover:border-sky-500/50',
                },
                {
                  slug: 'ac-refrigeration-dup',
                  name: language === 'bn' ? 'এসি ও রেফ্রিজারেশন' : 'AC & Refrigeration',
                  desc: language === 'bn' ? 'জেট ওয়াশ সার্ভিসিং ও গ্যাস রিফিল' : 'Jet wash servicing & gas refill',
                  icon: Wind,
                  price: language === 'bn' ? '৳৫০০ থেকে' : 'from ৳500',
                  topBorder: 'border-t-cyan-500',
                  iconStyle: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20 group-hover:bg-cyan-500 group-hover:text-slate-950',
                  hoverBorder: 'hover:border-cyan-500/50',
                },
                {
                  slug: 'appliance-repair-dup',
                  name: language === 'bn' ? 'হোম অ্যাপ্লায়েন্স মেরামত' : 'Appliance Repair',
                  desc: language === 'bn' ? 'ওয়াশিং মেশিন, ওভেন ও গিজার' : 'Washing machine, oven & geysers',
                  icon: Tv,
                  price: language === 'bn' ? '৳৩৫০ থেকে' : 'from ৳350',
                  topBorder: 'border-t-indigo-500',
                  iconStyle: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 group-hover:bg-indigo-500 group-hover:text-white',
                  hoverBorder: 'hover:border-indigo-500/50',
                },
                {
                  slug: 'carpentry-woodwork-dup',
                  name: language === 'bn' ? 'কার্পেন্ট্রি ও কাঠমিস্ত্রি' : 'Carpentry & Woodwork',
                  desc: language === 'bn' ? 'তালা, কব্জা, ড্রয়ার ও আসবাব' : 'Locks, hinges, doors & furniture',
                  icon: Hammer,
                  price: language === 'bn' ? '৳৪০০ থেকে' : 'from ৳400',
                  topBorder: 'border-t-orange-500',
                  iconStyle: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20 group-hover:bg-orange-500 group-hover:text-white',
                  hoverBorder: 'hover:border-orange-500/50',
                },
                {
                  slug: 'painting-wall-care-dup',
                  name: language === 'bn' ? 'পেইন্টিং ও ড্যাম প্রুফ' : 'Painting & Wall Care',
                  desc: language === 'bn' ? 'ওয়াল পুটি, কালার ও ওয়াটারপ্রুফ' : 'Wall putty, paints & waterproofing',
                  icon: Paintbrush,
                  price: language === 'bn' ? '৳৬০০ থেকে' : 'from ৳600',
                  topBorder: 'border-t-pink-500',
                  iconStyle: 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/20 group-hover:bg-pink-500 group-hover:text-white',
                  hoverBorder: 'hover:border-pink-500/50',
                },
                {
                  slug: 'house-cleaning-dup',
                  name: language === 'bn' ? 'ডিপ হোম ক্লিনিং' : 'Deep Home Cleaning',
                  desc: language === 'bn' ? 'ফুল ফ্ল্যাট ও কিচেন ডিপ ক্লিন' : 'Full apartment & kitchen cleaning',
                  icon: Sparkles,
                  price: language === 'bn' ? '৳১,২০০ থেকে' : 'from ৳1,200',
                  topBorder: 'border-t-emerald-500',
                  iconStyle: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 group-hover:bg-emerald-500 group-hover:text-slate-950',
                  hoverBorder: 'hover:border-emerald-500/50',
                },
                {
                  slug: 'emergency-repairs-dup',
                  name: language === 'bn' ? '২৪/৭ জরুরি রিপেয়ার' : '24/7 Emergency Repairs',
                  desc: language === 'bn' ? '৩০ মিনিটে অগ্রাধিকার ডিসপ্যাচ' : 'Priority rapid dispatch in 30m',
                  icon: AlertTriangle,
                  price: language === 'bn' ? '৳৪৫০ থেকে' : 'from ৳450',
                  topBorder: 'border-t-rose-500',
                  iconStyle: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25 group-hover:bg-rose-500 group-hover:text-white',
                  hoverBorder: 'hover:border-rose-500/60',
                  isEmergency: true,
                },
              ],
            ].map((trade) => {
              const IconComp = trade.icon;
              return (
                <Link
                  key={trade.slug}
                  to={isAdmin ? '/admin?tab=categories' : isElectrician ? '/electrician/dashboard?tab=bids' : `/search?${trade.isEmergency ? 'emergencyOnly=true' : `query=${encodeURIComponent(trade.name)}`}`}
                  draggable={false}
                  onClick={(e) => {
                    if (dragDistanceRef.current > 6) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  className={`min-w-[250px] sm:min-w-[265px] snap-start shrink-0 p-4 rounded-xl bg-white dark:bg-slate-900 border border-t-2 ${trade.topBorder} border-slate-200/80 dark:border-white/[0.08] ${trade.hoverBorder} transition-all flex items-start gap-3 group select-none`}
                >
                  <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${trade.iconStyle}`}>
                    <IconComp className="w-4 h-4 stroke-[1.75]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {trade.name}
                      </h3>
                      {trade.isEmergency && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
                          24/7
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {trade.desc}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                        {trade.price}
                      </span>
                      <ArrowRight className="w-3 h-3 text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. THREE-STEP WORKFLOW */}
      <section id="how-it-works" className="py-14 sm:py-16 px-4 sm:px-6 lg:px-8 bg-slate-50/50 dark:bg-[#07080D]/50 border-b border-slate-200/80 dark:border-white/[0.08] transition-colors w-full">
        <div className="w-full max-w-5xl mx-auto">
          {/* Section Header */}
          <div className="text-center max-w-xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t('howItWorksTitle')}
            </h2>
          </div>

          {/* 3-Step Animated Connected Timeline */}
          <div className="relative grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10 mb-12">
            {/* Desktop animated connecting track */}
            <div className="hidden md:block absolute top-7 left-[16%] right-[16%] h-0.5 bg-slate-200/90 dark:bg-white/[0.08] overflow-hidden rounded-full">
              <div
                className="h-full bg-amber-500/75 transition-all duration-700 ease-out rounded-full"
                style={{ width: `${activeStep * 50}%` }}
              />
              <div className="absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-amber-400 to-transparent animate-workflow-beam" />
            </div>

            {(isAdmin
              ? [
                {
                  num: '1',
                  icon: ShieldCheck,
                  title: language === 'bn' ? 'ভেরিফিকেশন কিউ যাচাই' : 'Review Verification Queue',
                  desc: language === 'bn'
                    ? 'টেকনিশিয়ানদের এনআইডি ও ট্রেড লাইসেন্স যাচাই করে অনুমোদন দিন'
                    : 'Verify technician NID, trade licenses, and approve verified profiles',
                  to: '/admin?tab=verifications',
                },
                {
                  num: '2',
                  icon: Users,
                  title: language === 'bn' ? 'ব্যবহারকারী ও বিরোধ' : 'Oversee Users & Disputes',
                  desc: language === 'bn'
                    ? 'ব্যবহারকারী অ্যাকাউন্ট পরিচালনা করুন এবং চলমান বিরোধ নিষ্পত্তি করুন'
                    : 'Monitor customer and provider accounts and resolve escalated disputes',
                  to: '/admin?tab=disputes',
                },
                {
                  num: '3',
                  icon: Layers,
                  title: language === 'bn' ? 'ক্যাটাগরি ও অডিট লগ' : 'Configure Categories & Audits',
                  desc: language === 'bn'
                    ? 'সার্ভিস ক্যাটাগরি আপডেট করুন এবং রিয়েল-টাইম অডিট লগ দেখুন'
                    : 'Maintain active trade categories and review platform audit events',
                  to: '/admin?tab=categories',
                },
              ]
              : isElectrician
                ? [
                  {
                    num: '1',
                    icon: Compass,
                    title: language === 'bn' ? 'কাছাকাছি গ্রাহক খুঁজুন' : 'Inspect Customer Map',
                    desc: language === 'bn'
                      ? 'আপনার এলাকার আশেপাশে গ্রাহকের লাইভ লোকেশন ও কাজের অনুরোধ দেখুন'
                      : 'View open customer jobs and active service coordinates around Dhaka',
                    to: '/electrician/dashboard?tab=map',
                  },
                  {
                    num: '2',
                    icon: Zap,
                    title: language === 'bn' ? 'বিড জমা দিন' : 'Submit Upfront Quote',
                    desc: language === 'bn'
                      ? 'গ্রাহকের সমস্যা ও বাজেট দেখে সরাসরি আপনার দরপত্র পাঠান'
                      : 'Review job details, set a clear price estimate, and send your quote',
                    to: '/electrician/dashboard?tab=bids',
                  },
                  {
                    num: '3',
                    icon: ShieldCheck,
                    title: language === 'bn' ? 'কাজ সম্পন্ন ও পেমেন্ট' : 'Complete & Earn',
                    desc: language === 'bn'
                      ? 'ওয়ান-ট্যাপে রুট ট্র্যাক করে কাজ শেষ করুন ও পেমেন্ট বুঝে নিন'
                      : 'Follow GPS directions to the customer, verify completion, and track payouts',
                    to: '/electrician/dashboard?tab=jobs',
                  },
                ]
                : [
                  {
                    num: '1',
                    icon: Navigation,
                    title: t('step1Title'),
                    desc: '',
                    to: '/search',
                  },
                  {
                    num: '2',
                    icon: ShieldCheck,
                    title: t('step2Title'),
                    desc: '',
                    to: '/search',
                  },
                  {
                    num: '3',
                    icon: Clock,
                    title: t('step3Title'),
                    desc: '',
                    to: '/search?emergencyOnly=true',
                  },
                ]
            ).map((step, idx) => {
              const StepIcon = step.icon;
              const isActive = activeStep === idx;
              const isCompleted = idx < activeStep;
              return (
                <Link
                  key={step.num}
                  to={step.to}
                  onMouseEnter={() => {
                    setIsStepHovered(true);
                    setActiveStep(idx);
                  }}
                  onMouseLeave={() => setIsStepHovered(false)}
                  className="relative flex flex-col items-center text-center px-2 group cursor-pointer"
                >
                  {/* Animated Step Node */}
                  <div className="relative mb-4">
                    {isActive && (
                      <span className="absolute inset-0 rounded-full border-2 border-amber-400/60 animate-step-halo pointer-events-none" />
                    )}
                    <div
                      className={`relative z-10 w-14 h-14 rounded-full border-2 flex items-center justify-center transition-all duration-500 ease-out ${isActive
                        ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400 scale-110 shadow-sm'
                        : isCompleted
                          ? 'bg-white dark:bg-slate-900 border-amber-500/50 text-amber-600 dark:text-amber-400'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/[0.12] text-slate-500 dark:text-slate-400 group-hover:border-amber-500/60 group-hover:text-amber-500'
                        }`}
                    >
                      <StepIcon
                        className={`w-5 h-5 stroke-[1.75] transition-transform duration-500 ${isActive ? 'scale-110' : 'group-hover:scale-105'
                          }`}
                      />
                      <span
                        className={`absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums transition-all duration-300 ${isActive || isCompleted
                          ? 'bg-amber-500 text-slate-950 scale-105'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-amber-500 group-hover:text-slate-950'
                          }`}
                      >
                        {step.num}
                      </span>
                    </div>
                  </div>

                  <h3
                    className={`text-sm sm:text-base font-semibold transition-colors duration-300 mb-1 ${isActive
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white'
                      }`}
                  >
                    {step.title}
                  </h3>
                  {step.desc && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {step.desc}
                    </p>
                  )}
                </Link>
              );
            })}
          </div>

          {/* Bottom Dispatch Band */}
          <div className="mt-12 pt-10 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            {isAdmin ? (
              <>
                <div className="space-y-1 max-w-xl">
                  <h4 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                    {language === 'bn'
                      ? 'এক কনসোল থেকেই পুরো প্ল্যাটফর্ম পরিচালনা করুন'
                      : 'Manage platform governance from one console'}
                  </h4>
                  <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                    {language === 'bn'
                      ? 'ভেরিফিকেশন কিউ, ব্যবহারকারী ডিরেক্টরি, সার্ভিস ক্যাটাগরি ও অডিট লগ তাৎক্ষণিক পর্যবেক্ষণ করুন'
                      : 'Review KYC approvals, user directory, active categories, and real-time audit logs'}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <Link
                    to="/admin?tab=disputes"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap"
                  >
                    {language === 'bn' ? 'বিরোধ ডেস্ক' : 'Dispute desk'}
                  </Link>
                  <Link
                    to="/admin"
                    className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>{language === 'bn' ? 'অ্যাডমিন কনসোল' : 'Open admin console'}</span>
                    <ArrowRight className="w-4 h-4 stroke-[1.5]" />
                  </Link>
                </div>
              </>
            ) : isElectrician ? (
              <>
                <div className="space-y-1 max-w-xl">
                  <h4 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                    {language === 'bn'
                      ? 'কাছাকাছি গ্রাহকের কাজ নিতে প্রস্তুত?'
                      : 'Ready to accept nearby customer jobs?'}
                  </h4>
                  <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                    {language === 'bn'
                      ? 'ম্যাপে গ্রাহকের লোকেশন দেখুন, সমস্যার বিবরণ যাচাই করুন এবং মুহূর্তেই বিড জমা দিন'
                      : 'View customer locations on the dispatch map, inspect job details, and submit quotes in seconds'}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <Link
                    to="/electrician/dashboard?tab=bids"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap"
                  >
                    {language === 'bn' ? 'উন্মুক্ত বিড বোর্ড' : 'Open bids board'}
                  </Link>
                  <Link
                    to="/electrician/dashboard?tab=map"
                    className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>{language === 'bn' ? 'গ্রাহক ম্যাপ দেখুন' : 'Open customer map'}</span>
                    <ArrowRight className="w-4 h-4 stroke-[1.5]" />
                  </Link>
                </div>
              </>
            ) : (
              <div className="w-full relative overflow-hidden rounded-2xl p-6 sm:p-8 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/50 dark:from-[#0E1422] dark:via-[#11192C] dark:to-[#171F33] border border-amber-200/70 dark:border-amber-500/20 shadow-sm">
                {/* Subtle ambient glow */}
                <div className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-amber-400/15 dark:bg-amber-500/15 blur-3xl" />

                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="max-w-xl">
                    <h4 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                      {language === 'bn' ? (
                        <>
                          এখনই বাসা বা অফিসের{' '}
                          <span className="text-amber-600 dark:text-amber-400">কোনো মেরামত দরকার?</span>
                        </>
                      ) : (
                        <>
                          Need a trusted pro{' '}
                          <span className="text-amber-600 dark:text-amber-400">at your doorstep today?</span>
                        </>
                      )}
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <Link
                      to="/search"
                      className="group h-10 px-5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs shadow-md shadow-amber-500/20 transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <span>{language === 'bn' ? 'হ্যাঁ, কারিগর খুঁজুন' : 'Yes, Find Specialists'}</span>
                      <ArrowRight className="w-4 h-4 stroke-[1.75] transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
      <HomeAssistantWidget />
    </div>
  );
};
