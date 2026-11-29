import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { electricianService } from '../services/electrician.service';
import { Category } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { TypewriterSearchInput } from '../components/common/TypewriterSearchInput';
import { HeroDispatchIllustration } from '../components/home/HeroDispatchIllustration';
import { getLocalizedCategoryName } from '../utils/categoryLabel';
import {
  Zap,
  Search,
  ShieldCheck,
  Clock,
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
} from 'lucide-react';

export const HomePage: React.FC = () => {
  const { t, language } = useLanguage();
  const [categories, setCategories] = useState<Category[]>([]);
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
  const dragDistanceRef = useRef(0);
  const isHoveredRef = useRef(false);

  useEffect(() => {
    let animationId: number;
    const step = () => {
      const el = carouselRef.current;
      if (el && !isDraggingRef.current && !isHoveredRef.current) {
        el.scrollLeft += 0.6;
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0 && el.scrollLeft >= halfWidth) {
          el.scrollLeft -= halfWidth;
        }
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
    electricianService.getCategories().then(setCategories).catch(() => { });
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
          {/* Emergency badge */}
          <Link
            to="/search?emergencyOnly=true"
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-400 text-xs font-semibold mb-6 hover:bg-amber-500/15 transition-colors"
          >
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span>{t('heroBadge')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>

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
            className="p-3 rounded-2xl glass-panel w-full max-w-3xl mx-auto shadow-sm flex flex-col md:flex-row gap-2.5 items-center"
          >
            <div className="flex-1 flex items-center gap-2.5 px-3 py-1.5 w-full border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/[0.08]">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
              <TypewriterSearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                language={language}
                fallbackPlaceholder={t('heroSearchPlaceholder')}
                className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
              />
            </div>

            <div className="w-full md:w-52 px-3 py-1.5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/[0.08]">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full bg-transparent text-xs sm:text-sm text-slate-800 dark:text-slate-300 focus:outline-none cursor-pointer"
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
              className="btn-primary w-full md:w-auto !py-2.5 !px-6"
            >
              <span>{t('heroFindButton')}</span>
              <ArrowRight className="w-4 h-4 text-slate-950" />
            </button>
          </form>

          {/* Social Proof chips */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              {t('footerGuar1Title')}
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-amber-500" />
              {t('footerGuar3Title')}
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-cyan-500" />
              {t('footerGuar2Title')}
            </span>
          </div>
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
                to="/search"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
              >
                <span>{t('viewAllServices')}</span>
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
                  to={`/search?${trade.isEmergency ? 'emergencyOnly=true' : `query=${encodeURIComponent(trade.name)}`}`}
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

            {[
              {
                num: '1',
                icon: Navigation,
                title: t('step1Title'),
                desc: t('step1Desc'),
                to: '/search',
              },
              {
                num: '2',
                icon: ShieldCheck,
                title: t('step2Title'),
                desc: t('step2Desc'),
                to: '/search',
              },
              {
                num: '3',
                icon: Clock,
                title: t('step3Title'),
                desc: t('step3Desc'),
                to: '/search?emergencyOnly=true',
              },
            ].map((step, idx) => {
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
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {step.desc}
                  </p>
                </Link>
              );
            })}
          </div>

          {/* Bottom Dispatch Band */}
          <div className="mt-12 pt-10 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1 max-w-xl">
              <h4 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                {language === 'bn'
                  ? 'বাসা বা অফিসের যেকোনো মেরামতে দক্ষ কারিগর খুঁজুন'
                  : 'Book a verified specialist for your home'}
              </h4>
              <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                {language === 'bn'
                  ? 'ঢাকা জুড়ে এনআইডি-ভেরিফাইড ইলেকট্রিশিয়ান, প্লাম্বার ও এসি টেকনিশিয়ান — ৩০ মিনিটেই পৌঁছায়'
                  : 'NID-verified electricians, plumbers, and AC technicians across Dhaka with ~30 min arrival'}
              </p>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <Link
                to="/search?emergencyOnly=true"
                className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                {language === 'bn' ? 'জরুরি সেবা' : '24/7 emergency'}
              </Link>
              <Link
                to="/search"
                className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <span>{language === 'bn' ? 'সকল সেবা খুঁজুন' : 'Find specialists'}</span>
                <ArrowRight className="w-4 h-4 stroke-[1.5]" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
