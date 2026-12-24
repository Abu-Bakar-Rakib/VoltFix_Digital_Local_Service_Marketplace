import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ElectricianProfile, Service } from '../../types';
import {
  Lock,
  LogIn,
  UserPlus,
  X,
  ShieldCheck,
  MapPin,
  CheckCircle2,
} from 'lucide-react';
import { UserAvatar } from '../common/UserAvatar';

interface AuthRequiredModalProps {
  isOpen: boolean;
  onClose: () => void;
  electrician: ElectricianProfile | null;
  service?: Service;
  redirectUrl?: string;
  onLoginSuccess?: () => void;
  actionType?: 'book' | 'save';
}

export const AuthRequiredModal: React.FC<AuthRequiredModalProps> = ({
  isOpen,
  onClose,
  electrician,
  service,
  redirectUrl,
  onLoginSuccess,
  actionType = 'book',
}) => {
  const navigate = useNavigate();

  if (!isOpen || !electrician) return null;

  const fallbackRedirect = `/service-providers/${electrician.id}?openBooking=true${service ? `&serviceId=${service.id}` : ''}`;
  const targetRedirect = redirectUrl || fallbackRedirect;

  const handleGoToLogin = () => {
    onClose();
    navigate(`/login?redirect=${encodeURIComponent(targetRedirect)}`, {
      state: { from: targetRedirect, openBooking: true, serviceId: service?.id },
    });
  };

  const handleGoToRegister = () => {
    onClose();
    navigate(`/register?role=CUSTOMER&redirect=${encodeURIComponent(targetRedirect)}`, {
      state: { from: targetRedirect, openBooking: true, serviceId: service?.id },
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="relative my-auto w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-2xl p-6 sm:p-8 text-slate-900 dark:text-slate-100 transition-colors animate-in zoom-in-95">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Lock Icon Header */}
        <div className="flex items-center gap-3.5 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 dark:bg-amber-400/10 border border-amber-500/30 flex items-center justify-center text-amber-500 dark:text-amber-400 shadow-sm">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              {actionType === 'save' ? 'Sign In Required to Save' : 'Sign In Required to Book'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {actionType === 'save'
                ? 'Please sign in or register to save this specialist to your favorites'
                : 'Please sign in or register before scheduling your service specialist'}
            </p>
          </div>
        </div>

        {/* Electrician Context Card */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              name={electrician.user?.name}
              avatarUrl={electrician.user?.avatarUrl}
              className="w-12 h-12 rounded-xl border border-slate-300 dark:border-slate-600 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {electrician.user?.name}
                </span>
                <ShieldCheck className="w-4 h-4 text-blue-500 shrink-0" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                <MapPin className="w-3 h-3 text-slate-400" />
                {electrician.addressText || electrician.city}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            {service ? (
              <>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block truncate max-w-[120px]">
                  {service.title}
                </span>
                <span className="text-sm font-extrabold text-volt-600 dark:text-volt-400">
                  ৳{service.basePrice}
                </span>
              </>
            ) : (
              <>
                <span className="text-xs text-slate-400 block">Rate</span>
                <span className="text-sm font-extrabold text-volt-600 dark:text-volt-400">
                  ৳{electrician.hourlyRate}/hr
                </span>
              </>
            )}
          </div>
        </div>

        {/* Why sign-in is required list */}
        <div className="space-y-2.5 mb-6 text-xs text-slate-600 dark:text-slate-300">
          <p className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
            Why do I need an account?
          </p>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>Track your specialist's live GPS dispatch status & arrival window</span>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>Direct in-app messaging and damage photo sharing</span>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>Itemized digital labor & parts invoices with dispute protection</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5">
          <button
            onClick={handleGoToLogin}
            className="btn-primary !w-full !py-3"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In to Continue</span>
          </button>

          <button
            onClick={handleGoToRegister}
            className="w-full py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-bold text-sm border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2 transition-all"
          >
            <UserPlus className="w-4 h-4 text-cyan-500" />
            <span>Create New Customer Account</span>
          </button>
        </div>
      </div>
    </div>
  );
};

