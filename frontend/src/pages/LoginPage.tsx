import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { AuthServiceMissionAnimation } from '../components/common/AuthServiceMissionAnimation';
import {
  Zap,
  User,
  AlertTriangle,
  ArrowRight,
  Wrench,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const redirectTarget = searchParams.get('redirect') || (location.state as any)?.from || '/';

  const [loginRole, setLoginRole] = useState<'CUSTOMER' | 'ELECTRICIAN'>('CUSTOMER');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const registerHref = `/register${searchParams.get('redirect') ? `?redirect=${encodeURIComponent(searchParams.get('redirect')!)}` : ''}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const loggedUser = await login({
        email,
        password,
        ...(loginRole === 'ELECTRICIAN' || nidNumber.trim() ? { nidNumber: nidNumber.trim() } : {}),
      });
      if (loggedUser?.role === 'CUSTOMER') {
        navigate(redirectTarget !== '/' ? redirectTarget : '/dashboard', { replace: true, state: location.state });
      } else if (loggedUser?.role === 'ELECTRICIAN') {
        navigate(redirectTarget !== '/' ? redirectTarget : '/electrician/dashboard', { replace: true, state: location.state });
      } else if (loggedUser?.role === 'ADMIN') {
        navigate(redirectTarget !== '/' ? redirectTarget : '/admin', { replace: true, state: location.state });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err: any) {
      const errCode = err.response?.data?.error?.code;
      if (errCode === 'NID_REQUIRED') {
        setLoginRole('ELECTRICIAN');
      }
      setError(
        err.response?.data?.error?.message ||
        (isBn ? 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।' : 'Invalid email or password.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSelectRole = (
    roleType: 'CUSTOMER' | 'ELECTRICIAN',
    roleEmail: string,
    rolePass: string,
    roleNid = ''
  ) => {
    setLoginRole(roleType);
    setEmail(roleEmail);
    setPassword(rolePass);
    setNidNumber(roleNid);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#090D16] text-slate-900 dark:text-slate-100 grid grid-cols-1 lg:grid-cols-12 transition-colors">
      {/* Left Brand Panel (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 bg-slate-900 dark:bg-[#0E1525] text-slate-50 p-10 xl:p-14 flex-col justify-between border-r border-slate-800/80 relative overflow-hidden">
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

        <div className="relative z-10 flex-1 flex items-center justify-center py-8">
          <AuthServiceMissionAnimation />
        </div>

        <div className="relative z-10 pt-8 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>{isBn ? '২৪/৭ জরুরি সহায়তা' : '24/7 Emergency Support'}</span>
          <span className="font-medium text-slate-300">{isBn ? '+৮৮০ ১৭০০-৮৬৫-৮৩৪' : '+880 1700-865-834'}</span>
        </div>
      </aside>

      {/* Right Auth Form Panel */}
      <main className="lg:col-span-7 flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-14 bg-slate-50/50 dark:bg-[#090D16]">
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
              <span className="pb-3 text-sm font-bold text-slate-950 dark:text-white border-b-2 border-amber-500 -mb-px">
                {isBn ? 'সাইন ইন' : 'Sign in'}
              </span>
              <Link
                to={registerHref}
                className="pb-3 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {isBn ? 'নতুন অ্যাকাউন্ট' : 'Create account'}
              </Link>
            </div>
            <div className="hidden lg:block pb-2">
              <LanguageSwitcher />
            </div>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-bold font-heading text-slate-950 dark:text-white tracking-tight">
              {isBn ? 'স্বাগতম' : 'Welcome back'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              {isBn ? 'আপনার তথ্য দিন অথবা নিচের ডেমো অ্যাকাউন্ট বেছে নিন।' : 'Enter your credentials or pick a demo role below.'}
            </p>
          </div>

          {/* Quick Demo Role Fill */}
          <div className="mb-6">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              {isBn ? 'দ্রুত ডেমো অ্যাকাউন্ট পূরণ করুন' : 'Quick fill demo account'}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleSelectRole('CUSTOMER', 'arif.chowdhury@gmail.com', 'Customer@123')}
                className={`h-10 px-3.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 shadow-xs active:scale-[0.98] ${loginRole === 'CUSTOMER' && email === 'arif.chowdhury@gmail.com'
                  ? 'bg-emerald-500 border-emerald-500 text-white shadow-emerald-500/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 text-slate-800 dark:text-slate-100'
                  }`}
              >
                <User className={`w-4 h-4 shrink-0 ${loginRole === 'CUSTOMER' && email === 'arif.chowdhury@gmail.com' ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
                <span>{isBn ? 'গ্রাহক' : 'Customer'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectRole('ELECTRICIAN', 'tariqul.electric@gmail.com', 'Electrician@123', '1990261234567')}
                className={`h-10 px-3.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 shadow-xs active:scale-[0.98] ${loginRole === 'ELECTRICIAN'
                  ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-amber-500/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 text-slate-800 dark:text-slate-100'
                  }`}
              >
                <Wrench className={`w-4 h-4 shrink-0 ${loginRole === 'ELECTRICIAN' ? 'text-slate-950' : 'text-amber-600 dark:text-amber-400'}`} />
                <span>{isBn ? 'সার্ভিস প্রোভাইডার' : 'Service Provider'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-5 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                {isBn ? 'ইমেইল ঠিকানা' : 'Email address'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 pl-10 pr-3.5 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {isBn ? 'পাসওয়ার্ড' : 'Password'}
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 hover:underline"
                >
                  {isBn ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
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

            {loginRole === 'ELECTRICIAN' && (
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  {isBn ? 'এনআইডি নম্বর' : 'NID number'} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={nidNumber}
                    onChange={(e) => setNidNumber(e.target.value)}
                    placeholder={isBn ? 'আপনার নিবন্ধিত এনআইডি নম্বর দিন' : 'Enter your registered NID number'}
                    className="w-full h-11 pl-10 pr-3.5 text-sm rounded-xl bg-white dark:bg-[#090D16] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 mt-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>{loading ? (isBn ? 'সাইন ইন হচ্ছে...' : 'Signing in...') : isBn ? 'সাইন ইন করুন' : 'Sign in'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-600 dark:text-slate-400">
            {isBn ? 'ভোল্টফিক্সে নতুন? ' : 'New to VoltFix? '}
            <Link
              to={registerHref}
              className="font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 hover:underline"
            >
              {isBn ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create an account'}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
};
