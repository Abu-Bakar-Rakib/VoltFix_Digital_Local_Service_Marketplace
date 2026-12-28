import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { electricianService } from '../services/electrician.service';
import { Category } from '../types';
import { getLocalizedCategoryName } from '../utils/categoryLabel';
import {
  handleBoundedNumberChange,
  MAX_EXPERIENCE_YEARS,
  MAX_HOURLY_RATE,
} from '../utils/numberInput';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { AuthServiceMissionAnimation } from '../components/common/AuthServiceMissionAnimation';
import {
  Zap,
  Wrench,
  User,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Mail,
  Lock,
  Phone,
  Eye,
  EyeOff,
  ShieldCheck,
  MapPin,
  Sparkles,
  Camera,
} from 'lucide-react';

export const RegisterPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const roleParam = searchParams.get('role');
  const initialRole = roleParam === 'SERVICE_PROVIDER' || roleParam === 'ELECTRICIAN' ? 'SERVICE_PROVIDER' : 'CUSTOMER';

  const { register: registerUser } = useAuth();
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();

  const [role, setRole] = useState<'CUSTOMER' | 'SERVICE_PROVIDER'>(initialRole);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [experienceYears, setExperienceYears] = useState(3);
  const [city, setCity] = useState('Dhaka');
  const [hourlyRate, setHourlyRate] = useState('400');
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [skills, setSkills] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [tradeLicenseNumber, setTradeLicenseNumber] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [nidFrontFile, setNidFrontFile] = useState<File | null>(null);
  const [nidFrontPreview, setNidFrontPreview] = useState<string | null>(null);
  const [nidBackFile, setNidBackFile] = useState<File | null>(null);
  const [nidBackPreview, setNidBackPreview] = useState<string | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    electricianService.getCategories().then(setCategories).catch(() => {});
  }, []);

  const showError = (msg: string) => {
    setError(msg);
    setLoading(false);
    setTimeout(() => errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
  };

  const loginHref = `/login${searchParams.get('redirect') ? `?redirect=${encodeURIComponent(searchParams.get('redirect')!)}` : ''}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!name.trim()) {
      showError(isBn ? 'পূর্ণ নাম আবশ্যক।' : 'Full name is required.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      showError(isBn ? 'সঠিক ইমেইল ঠিকানা দিন।' : 'Please enter a valid email address.');
      return;
    }
    if (!phone.trim()) {
      showError(isBn ? 'ফোন নম্বর আবশ্যক।' : 'Phone number is required.');
      return;
    }
    if (password.length < 8) {
      showError(isBn ? 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' : 'Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      showError(isBn ? 'পাসওয়ার্ড দুটি মেলেনি। অনুগ্রহ করে আবার লিখুন।' : 'Passwords do not match. Please re-enter your password.');
      return;
    }

    try {
      if (role === 'SERVICE_PROVIDER') {
        if (!categoryId) {
          showError(isBn ? 'অনুগ্রহ করে একটি প্রধান সেবা ক্যাটাগরি নির্বাচন করুন।' : 'Please select a primary trade category.');
          return;
        }
        if (!skills.trim()) {
          showError(isBn ? 'অনুগ্রহ করে অন্তত একটি দক্ষতা লিখুন।' : 'Please enter at least one trade skill.');
          return;
        }
        const parsedRate = Number(hourlyRate);
        if (!hourlyRate.trim() || Number.isNaN(parsedRate) || parsedRate < 100) {
          showError(isBn ? 'ঘণ্টা প্রতি রেট কমপক্ষে ৳১০০ হতে হবে।' : 'Hourly rate must be at least ৳100/hr.');
          return;
        }
        if (!nidNumber.trim()) {
          showError(isBn ? 'সার্ভিস প্রোভাইডারের জন্য এনআইডি নম্বর বাধ্যতামূলক।' : 'NID number is mandatory for service providers.');
          return;
        }

        const formData = new FormData();
        formData.append('name', name);
        formData.append('email', email);
        formData.append('password', password);
        formData.append('phone', phone);
        formData.append('role', role);
        formData.append('categoryId', categoryId);
        formData.append('experienceYears', String(Number(experienceYears)));
        formData.append('city', city);
        formData.append('hourlyRate', String(parsedRate));
        formData.append('skills', JSON.stringify(skills.split(',').map((s) => s.trim()).filter(Boolean)));
        formData.append('nidNumber', nidNumber.trim());
        if (tradeLicenseNumber.trim()) {
          formData.append('tradeLicenseNumber', tradeLicenseNumber.trim());
        }
        if (avatarFile) {
          formData.append('avatar', avatarFile);
        }
        if (nidFrontFile) {
          formData.append('nidFront', nidFrontFile);
        }
        if (nidBackFile) {
          formData.append('nidBack', nidBackFile);
        }
        if (selfieFile) {
          formData.append('selfie', selfieFile);
        }

        await registerUser(formData);
      } else {
        await registerUser({
          name,
          email,
          password,
          phone,
          role,
        });
      }

      setAccountCreated(true);
      setTimeout(() => {
        const redirect = searchParams.get('redirect');
        navigate(`/login${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ''}`, {
          replace: true,
          state: { prefillEmail: email.trim() },
        });
      }, 2800);
    } catch (err: any) {
      const errorData = err.response?.data?.error;
      const detailsMsg = errorData?.details?.map((d: any) => d.message).join('. ');
      setError(
        detailsMsg ||
        errorData?.message ||
        err.response?.data?.message ||
        err.message ||
        (isBn ? 'নিবন্ধন ব্যর্থ হয়েছে। অনুগ্রহ করে তথ্যগুলো যাচাই করুন।' : 'Registration failed. Please check your inputs.')
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#090D16] text-slate-900 dark:text-slate-100 grid grid-cols-1 lg:grid-cols-12 transition-colors">
      {/* Left Brand Panel (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 bg-slate-900 dark:bg-[#0E1525] text-slate-50 p-8 xl:p-10 flex-col justify-start gap-8 border-r border-slate-800/80 relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 0% 0%, rgba(245, 158, 11, 0.12), transparent 55%), radial-gradient(circle at 100% 100%, rgba(14, 165, 233, 0.08), transparent 50%)',
          }}
        />

        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center transition-transform group-hover:scale-105">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <span className="text-xl font-bold font-heading tracking-tight text-white">
              Volt<span className="text-amber-400">Fix</span>
            </span>
          </Link>
        </div>

        <div className="relative z-10 mt-6 flex items-start justify-center">
          <AuthServiceMissionAnimation />
        </div>
      </aside>

      {/* Right Registration Panel */}
      <main className="lg:col-span-7 flex flex-col justify-start px-4 pt-5 pb-8 sm:px-8 lg:px-14 lg:pt-8 bg-slate-50/50 dark:bg-[#090D16]">
        <div className="w-full max-w-md mx-auto bg-white dark:bg-[#0E1525] p-6 sm:p-9 rounded-2xl border border-slate-200/90 dark:border-slate-800/90 shadow-sm">
          {/* Mobile Brand Header */}
          <div className="lg:hidden mb-6 flex items-center justify-between">
            <Link to="/" className="inline-flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center">
                <Zap className="w-5 h-5 fill-current" />
              </div>
              <span className="text-xl font-bold font-heading text-slate-950 dark:text-white">
                Volt<span className="text-amber-500">Fix</span>
              </span>
            </Link>
            <LanguageSwitcher />
          </div>

          {/* Mode Tabs + Desktop Language Switcher */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 mb-6">
            <div className="flex items-center gap-6">
              <Link
                to={loginHref}
                className="pb-3 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {isBn ? 'সাইন ইন' : 'Sign in'}
              </Link>
              <span className="pb-3 text-sm font-bold text-slate-950 dark:text-white border-b-2 border-amber-500 -mb-px">
                {isBn ? 'নতুন অ্যাকাউন্ট' : 'Create account'}
              </span>
            </div>
          </div>

          {accountCreated ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-2xl font-bold font-heading text-slate-950 dark:text-white">
                  {isBn ? 'অ্যাকাউন্ট তৈরি হয়েছে' : 'Account created'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">
                  {role === 'SERVICE_PROVIDER'
                    ? isBn
                      ? 'আপনার আবেদন অ্যাডমিন যাচাইকরণের জন্য জমা হয়েছে। অনুমোদনের পর আপনি ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।'
                      : 'Your service provider account is pending admin verification. Once approved, you can sign in with your email and password.'
                    : isBn
                      ? 'আপনার অ্যাকাউন্ট প্রস্তুত। সাইন ইন পেজে নিয়ে যাওয়া হচ্ছে...'
                      : 'Your account is ready. Redirecting you to sign in...'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/login', { state: { prefillEmail: email.trim() } })}
                className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isBn ? 'সাইন ইন-এ যান' : 'Go to sign in'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h2 className="text-2xl font-bold font-heading text-slate-950 dark:text-white tracking-tight">
                  {isBn ? 'আপনার অ্যাকাউন্ট তৈরি করুন' : 'Create your account'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  {isBn
                    ? 'সেবা নিতে চান নাকি সেবা দিতে চান তা বেছে নিন।'
                    : 'Choose whether you’re booking services or offering your trade.'}
                </p>
              </div>

              {/* Role Selector */}
              <div className="grid grid-cols-2 gap-2.5 mb-6">
                <button
                  type="button"
                  onClick={() => setRole('CUSTOMER')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${role === 'CUSTOMER'
                    ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-slate-950 dark:text-white'
                    : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                >
                  <User className={`w-4 h-4 shrink-0 ${role === 'CUSTOMER' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold leading-tight">{isBn ? 'গ্রাহক' : 'Customer'}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn ? 'কারিগর বুক করুন' : 'Book a specialist'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRole('SERVICE_PROVIDER')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${role === 'SERVICE_PROVIDER'
                    ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-slate-950 dark:text-white'
                    : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                >
                  <Wrench className={`w-4 h-4 shrink-0 ${role === 'SERVICE_PROVIDER' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold leading-tight">{isBn ? 'সার্ভিস প্রোভাইডার' : 'Service Provider'}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn ? 'আপনার সেবা দিন' : 'Offer your services'}
                    </div>
                  </div>
                </button>
              </div>

              {role === 'SERVICE_PROVIDER' && (
                <div className="mb-5 p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-xs space-y-1.5">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {isBn ? 'সার্ভিস প্রোভাইডারদের জন্য কার্যপ্রণালী' : 'How it works for service providers'}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isBn
                      ? 'আবেদন → অ্যাডমিন এনআইডি যাচাই → অনুমোদন → সার্চে প্রোফাইল প্রকাশ → কাজের অনুরোধ ও কোট পাঠানো → গ্রাহকের সাথে চ্যাট → কাজ সম্পন্ন ও রিভিউ।'
                      : 'Apply → Admin verifies NID/identity → Approval → Profile appears in search → Receive requests → Send quotes → Chat with customer → Complete job → Get reviews.'}
                  </p>
                  <p className="font-semibold text-amber-700 dark:text-amber-300">
                    {isBn
                      ? 'ভোল্টফিক্স সম্পন্ন কাজের উপর ১০% কমিশন নেয়। আপনি নিজেই আপনার মূল্য নির্ধারণ করবেন; যেমন ৳১,২০০ কোট করলে আপনি পাবেন ৳১,০৮০।'
                      : 'VoltFix charges 10% commission on completed jobs. You set your price; if you quote ৳1,200, you receive ৳1,080.'}
                  </p>
                </div>
              )}

              {error && (
                <div ref={errorRef} className="mb-5 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate autoComplete="off" className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    {isBn ? 'পূর্ণ নাম' : 'Full name'}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      name="register-name"
                      autoComplete="off"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isBn ? 'রহিম উদ্দিন' : 'Rahim Uddin'}
                      className="w-full h-11 pl-10 pr-3.5 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      {isBn ? 'ইমেইল ঠিকানা' : 'Email address'}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        name="register-email"
                        autoComplete="off"
                        readOnly
                        onFocus={(e) => { e.currentTarget.readOnly = false; }}
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-11 pl-10 pr-3.5 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      {isBn ? 'ফোন নম্বর' : 'Phone number'}
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        name="register-phone"
                        autoComplete="off"
                        readOnly
                        onFocus={(e) => { e.currentTarget.readOnly = false; }}
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+8801700112233"
                        className="w-full h-11 pl-10 pr-3.5 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    {isBn ? 'পাসওয়ার্ড ' : 'Password '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {isBn ? '(কমপক্ষে ৮ অক্ষর)' : '(min 8 characters)'}
                    </span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="register-new-password"
                      autoComplete="new-password"
                      readOnly
                      onFocus={(e) => { e.currentTarget.readOnly = false; }}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 pl-10 pr-10 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isBn ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm password'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="register-confirm-password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      placeholder={isBn ? 'পুনরায় পাসওয়ার্ড লিখুন' : 'Re-enter password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full h-11 pl-10 pr-10 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                    />
                  </div>
                </div>

                {/* Additional Specialist Fields */}
                {role === 'SERVICE_PROVIDER' && (
                  <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                    {/* Required Profile Picture */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        {isBn ? 'প্রোফাইল ছবি (ঐচ্ছিক)' : 'Profile picture (optional)'}
                      </label>
                      <label className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#090D16] hover:border-amber-500 transition-colors cursor-pointer">
                        {avatarPreview ? (
                          <img
                            src={avatarPreview}
                            alt="Profile preview"
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                            <Camera className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {avatarFile
                              ? avatarFile.name
                              : isBn
                                ? 'একটি স্পষ্ট প্রোফাইল ছবি আপলোড করুন'
                                : 'Upload a clear profile photo'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isBn ? 'JPG বা PNG (ঐচ্ছিক — না দিলে নামের আদ্যক্ষর দেখানো হবে)' : 'JPG or PNG (optional — initials avatar used if skipped)'}
                          </p>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            setAvatarFile(f);
                            if (f) {
                              setAvatarPreview(URL.createObjectURL(f));
                            } else {
                              setAvatarPreview(null);
                            }
                          }}
                        />
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        {isBn ? 'এনআইডি নম্বর' : 'NID number'} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required={role === 'SERVICE_PROVIDER'}
                        value={nidNumber}
                        onChange={(e) => setNidNumber(e.target.value)}
                        placeholder={isBn ? 'যেমন: 19901234567890123' : 'e.g. 19901234567890123'}
                        className="w-full h-11 px-3.5 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {isBn ? 'সার্ভিস প্রোভাইডার যাচাইকরণের জন্য প্রয়োজন।' : 'Required for service provider verification.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        {
                          label: isBn ? 'এনআইডি সামনে (Front)' : 'NID Front Photo',
                          file: nidFrontFile,
                          preview: nidFrontPreview,
                          onPick: (f: File | null) => {
                            setNidFrontFile(f);
                            setNidFrontPreview(f ? URL.createObjectURL(f) : null);
                          },
                        },
                        {
                          label: isBn ? 'এনআইডি পেছনে (Back)' : 'NID Back Photo',
                          file: nidBackFile,
                          preview: nidBackPreview,
                          onPick: (f: File | null) => {
                            setNidBackFile(f);
                            setNidBackPreview(f ? URL.createObjectURL(f) : null);
                          },
                        },
                        {
                          label: isBn ? 'সেলফি / মুখের ছবি' : 'Selfie Photo',
                          file: selfieFile,
                          preview: selfiePreview,
                          onPick: (f: File | null) => {
                            setSelfieFile(f);
                            setSelfiePreview(f ? URL.createObjectURL(f) : null);
                          },
                        },
                      ].map((item) => (
                        <label
                          key={item.label}
                          className="p-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#090D16] hover:border-amber-500 transition-colors cursor-pointer flex flex-col items-center justify-center text-center gap-1.5"
                        >
                          {item.preview ? (
                            <img
                              src={item.preview}
                              alt={item.label}
                              className="w-14 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                            />
                          ) : (
                            <Camera className="w-4 h-4 text-amber-500" />
                          )}
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-tight">
                            {item.file ? item.file.name : item.label}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => item.onPick(e.target.files?.[0] || null)}
                          />
                        </label>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        {isBn
                          ? 'ট্রেড লাইসেন্স / সার্টিফিকেশন (ইলেকট্রিক্যাল, প্লাম্বিং, এসি, কার্পেন্ট্রি)'
                          : 'Trade License / Certification (Electrical, Plumbing, HVAC, Carpentry)'}
                      </label>
                      <input
                        type="text"
                        value={tradeLicenseNumber}
                        onChange={(e) => setTradeLicenseNumber(e.target.value)}
                        placeholder={isBn ? 'যেমন: LIC-BD-12982' : 'e.g. LIC-BD-12982'}
                        className="w-full h-11 px-3.5 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          {isBn ? 'অভিজ্ঞতা (বছর)' : 'Experience (yrs)'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={MAX_EXPERIENCE_YEARS}
                          value={experienceYears}
                          onChange={(e) => setExperienceYears(handleBoundedNumberChange(e, { min: 0, max: MAX_EXPERIENCE_YEARS, allowDecimal: false }))}
                          className="w-full h-11 px-3 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          {isBn ? 'রেট (৳/ঘণ্টা)' : 'Rate (৳/hr)'}
                        </label>
                        <input
                          type="number"
                          min={100}
                          max={MAX_HOURLY_RATE}
                          value={hourlyRate}
                          onChange={(e) => setHourlyRate(e.target.value)}
                          className="w-full h-11 px-3 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          {isBn ? 'শহর' : 'City'}
                        </label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full h-11 px-3 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        {isBn ? 'প্রধান সেবা ক্যাটাগরি *' : 'Primary trade category *'}
                      </label>
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full h-11 px-3 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                      >
                        <option value="">{isBn ? 'ক্যাটাগরি নির্বাচন করুন' : 'Select a category'}</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {getLocalizedCategoryName(cat, language)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        {isBn ? 'প্রধান দক্ষতা ' : 'Key trade skills '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {isBn ? '(কমা দিয়ে আলাদা করুন)' : '(comma separated)'}
                        </span>
                      </label>
                      <input
                        type="text"
                        value={skills}
                        onChange={(e) => setSkills(e.target.value)}
                        placeholder="Electrical wiring, pipe leak, AC jet wash"
                        className="w-full h-11 px-3.5 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 mt-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {loading
                      ? isBn
                        ? 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                        : 'Creating account...'
                      : isBn
                        ? `${role === 'SERVICE_PROVIDER' ? 'সার্ভিস প্রোভাইডার' : 'গ্রাহক'} হিসেবে যোগ দিন`
                        : `Join as ${role === 'SERVICE_PROVIDER' ? 'Service Provider' : 'Customer'}`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <p className="mt-6 text-center text-xs text-slate-600 dark:text-slate-400">
                {isBn ? 'ইতিমধ্যেই অ্যাকাউন্ট আছে? ' : 'Already have an account? '}
                <Link
                  to={loginHref}
                  className="font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 hover:underline"
                >
                  {isBn ? 'সাইন ইন করুন' : 'Sign in'}
                </Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
