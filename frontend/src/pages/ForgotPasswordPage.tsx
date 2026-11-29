import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../services/auth.service';
import { useLanguage } from '../contexts/LanguageContext';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { Zap, CheckCircle2, AlertTriangle, ArrowLeft } from 'lucide-react';

export const ForgotPasswordPage: React.FC = () => {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authService.forgotPassword(email);
      setSent(true);
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message ||
          (isBn ? 'অনুরোধ পাঠাতে ব্যর্থ হয়েছে।' : 'Failed to submit request.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative transition-colors">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="flex justify-center mb-4">
          <LanguageSwitcher />
        </div>
        <Link to="/" className="inline-flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-xl bg-amber-500 flex items-center justify-center text-slate-950 shadow-sm">
            <Zap className="w-6 h-6 fill-current" />
          </div>
          <span className="text-xl font-bold text-slate-900 dark:text-white">VoltFix</span>
        </Link>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
          {isBn ? 'পাসওয়ার্ড রিসেট করুন' : 'Reset your password'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          {isBn ? 'আমরা আপনার ইমেইলে পুনরুদ্ধারের নির্দেশনা পাঠাবো' : "We'll send recovery instructions to your email"}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="rounded-3xl glass-panel p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xl">
          {sent ? (
            <div className="text-center py-4 space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isBn ? 'আপনার ইনবক্স দেখুন' : 'Check Your Inbox'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {isBn ? (
                  <>
                    যদি <strong className="text-slate-900 dark:text-white">{email}</strong>-এর জন্য কোনো অ্যাকাউন্ট থাকে, তবে আপনি পাসওয়ার্ড রিসেট লিংক পাবেন।
                  </>
                ) : (
                  <>
                    If an account exists for <strong className="text-slate-900 dark:text-white">{email}</strong>, you will receive password reset instructions.
                  </>
                )}
              </p>
              <Link
                to="/login"
                className="inline-block mt-4 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-500"
              >
                {isBn ? 'সাইন ইন-এ ফিরে যান' : 'Return to Login'}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isBn ? 'ইমেইল ঠিকানা' : 'Email Address'}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary !w-full !py-3"
              >
                {loading
                  ? isBn
                    ? 'লিংক পাঠানো হচ্ছে...'
                    : 'Sending link...'
                  : isBn
                  ? 'রিসেট লিংক পাঠান'
                  : 'Send Recovery Link'}
              </button>

              <div className="text-center pt-2">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {isBn ? 'সাইন ইন-এ ফিরে যান' : 'Back to sign in'}
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
