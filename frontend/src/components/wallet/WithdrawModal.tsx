import React, { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { invoiceService } from '../../services/invoice.service';

export type WithdrawMethod = 'BKASH' | 'NAGAD' | 'ROCKET';

interface WithdrawModalProps {
  isOpen: boolean;
  onClose: () => void;
  withdrawableBalance: number;
  minWithdrawalAmount?: number;
  defaultPhone?: string | null;
  isBn: boolean;
  onSuccess: (noticeMessage: string) => Promise<void> | void;
}

const normalizeBdMobile = (raw?: string | null): string => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length === 13) return `0${digits.slice(3)}`;
  if (/^01[3-9]\d{8}$/.test(digits)) return digits;
  return '';
};

export const WithdrawModal: React.FC<WithdrawModalProps> = ({
  isOpen,
  onClose,
  withdrawableBalance,
  minWithdrawalAmount = 100,
  defaultPhone,
  isBn,
  onSuccess,
}) => {
  const [amountInput, setAmountInput] = useState<string>('');
  const [method, setMethod] = useState<WithdrawMethod>('BKASH');
  const [mobileAccount, setMobileAccount] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedBalance = Math.max(0, Math.round(Number(withdrawableBalance || 0) * 100) / 100);
  const minAmount = Math.max(1, Math.round(Number(minWithdrawalAmount || 100)));

  useEffect(() => {
    if (!isOpen) return;
    setAmountInput(normalizedBalance > 0 ? String(normalizedBalance) : '');
    setMethod('BKASH');
    setMobileAccount(normalizeBdMobile(defaultPhone));
    setError(null);
  }, [isOpen, normalizedBalance, defaultPhone]);

  if (!isOpen) return null;

  const parsedAmount = Math.round(Number(amountInput || 0) * 100) / 100;
  const isAmountValid =
    Number.isFinite(parsedAmount) &&
    parsedAmount >= minAmount &&
    parsedAmount <= normalizedBalance + 0.01;
  const effectiveAmount = isAmountValid ? Math.min(parsedAmount, normalizedBalance) : 0;
  const remainingAfter = Math.max(0, Math.round((normalizedBalance - effectiveAmount) * 100) / 100);

  const mobileOptions: Array<{ id: WithdrawMethod; label: string; activeCls: string }> = [
    {
      id: 'BKASH',
      label: isBn ? 'বিকাশ' : 'bKash',
      activeCls: 'border-pink-500 bg-pink-500/10 text-pink-700 dark:text-pink-300 ring-1 ring-pink-500/30',
    },
    {
      id: 'NAGAD',
      label: isBn ? 'নগদ' : 'Nagad',
      activeCls: 'border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300 ring-1 ring-orange-500/30',
    },
    {
      id: 'ROCKET',
      label: isBn ? 'রকেট' : 'Rocket',
      activeCls: 'border-purple-500 bg-purple-500/10 text-purple-700 dark:text-purple-300 ring-1 ring-purple-500/30',
    },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!Number.isFinite(parsedAmount) || parsedAmount < minAmount) {
      setError(
        isBn
          ? `সর্বনিম্ন উইথড্র পরিমাণ ৳${minAmount.toLocaleString('en-US')}।`
          : `Minimum withdrawal amount is ৳${minAmount.toLocaleString('en-US')}.`
      );
      return;
    }

    if (parsedAmount > normalizedBalance + 0.01) {
      setError(
        isBn
          ? `আপনার উত্তোলনযোগ্য অনলাইন ব্যালেন্স ৳${normalizedBalance.toLocaleString('en-US')} (নগদ টাকা আগেই হাতে পেয়েছেন)।`
          : `Amount exceeds your withdrawable online balance (৳${normalizedBalance.toLocaleString('en-US')}). Cash earnings are already collected in hand.`
      );
      return;
    }

    const normalizedPhone = normalizeBdMobile(mobileAccount) || mobileAccount.replace(/\D/g, '');
    if (!/^01[3-9]\d{8}$/.test(normalizedPhone)) {
      setError(
        isBn
          ? 'সঠিক ১১ সংখ্যার মোবাইল ব্যাংকিং নম্বর দিন (যেমন 017XXXXXXXX)।'
          : 'Enter a valid 11-digit BD Mobile Banking number (e.g. 017XXXXXXXX).'
      );
      return;
    }

    const isFull = Math.abs(effectiveAmount - normalizedBalance) < 0.01;
    setSubmitting(true);
    try {
      const res = await invoiceService.withdrawBalance({
        amount: isFull ? undefined : effectiveAmount,
        method,
        mobileAccount: normalizedPhone,
      });

      const wd = res?.withdrawal || {};
      const methodName = wd.methodLabel || mobileOptions.find((m) => m.id === method)?.label || method;
      const amtStr = Math.round(Number(wd.amount ?? effectiveAmount)).toLocaleString('en-US');
      const masked = wd.maskedAccount || `••••${normalizedPhone.slice(-4)}`;
      const refCode = wd.referenceCode || '';
      const remStr = Math.round(Number(res?.withdrawableBalance ?? remainingAfter)).toLocaleString('en-US');

      const noticeMsg = isBn
        ? `${methodName} (${masked}) নম্বরে ৳${amtStr} টাকা পাঠানো হয়েছে (রেফ: ${refCode})। অবশিষ্ট অনলাইন ব্যালেন্স: ৳${remStr}।`
        : `Withdrew ৳${amtStr} to ${methodName} (${masked}) (Ref: ${refCode}). Remaining online balance: ৳${remStr}.`;

      await onSuccess(noticeMsg);
      onClose();
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message ||
        (isBn ? 'টাকা উইথড্র করা যায়নি।' : 'Could not complete withdrawal.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 text-slate-900 dark:text-slate-100">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 id="withdraw-modal-title" className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{isBn ? 'মোবাইল ব্যাংকিং উইথড্র' : 'Withdraw Online Balance'}</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isBn
                ? `উত্তোলনযোগ্য অনলাইন ব্যালেন্স: ৳${normalizedBalance.toLocaleString('en-US')} (নগদ আয় বাদে)`
                : `Online Balance: ৳${normalizedBalance.toLocaleString('en-US')} (online jobs only — cash stays in hand)`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Amount */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="withdraw-amount-input" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'পরিমাণ (৳)' : 'Amount (৳)'}
              </label>
              {Math.abs(parsedAmount - normalizedBalance) > 0.01 && normalizedBalance >= minAmount && (
                <button
                  type="button"
                  onClick={() => {
                    setAmountInput(String(normalizedBalance));
                    setError(null);
                  }}
                  className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  {isBn ? `সব (৳${normalizedBalance.toLocaleString('en-US')})` : `Full (৳${normalizedBalance.toLocaleString('en-US')})`}
                </button>
              )}
            </div>
            <input
              id="withdraw-amount-input"
              type="number"
              min={minAmount}
              max={normalizedBalance}
              step="any"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                if (error) setError(null);
              }}
              className="input-base w-full font-mono font-bold tabular-nums"
            />
          </div>

          {/* Mobile Banking Only (3 options) */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isBn ? 'মোবাইল ব্যাংকিং নির্বাচন করুন' : 'Mobile Banking'}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {mobileOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setMethod(opt.id);
                    setError(null);
                  }}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${method === opt.id
                    ? opt.activeCls
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                    }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Banking Number */}
          <div className="space-y-1">
            <label htmlFor="withdraw-mobile-input" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isBn ? 'আপনার মোবাইল ব্যাংকিং নম্বর' : 'Mobile Banking Number'}
            </label>
            <input
              id="withdraw-mobile-input"
              type="tel"
              value={mobileAccount}
              onChange={(e) => {
                setMobileAccount(e.target.value);
                if (error) setError(null);
              }}
              placeholder="017XXXXXXXX"
              className="input-base w-full font-mono text-xs"
            />
          </div>

          {/* Live Summary */}
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-[11px] flex items-center justify-between gap-2">
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              {isBn ? 'উইথড্রর পর অনলাইন ব্যালেন্স' : 'Remaining online balance'}
            </span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              ৳{Math.round(normalizedBalance).toLocaleString('en-US')} → ৳{Math.round(remainingAfter).toLocaleString('en-US')}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary !py-2 !px-4 text-xs"
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting || !isAmountValid}
              className="btn-primary !py-2 !px-5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {submitting
                ? (isBn ? 'প্রক্রিয়াধীন...' : 'Withdrawing...')
                : (isBn
                  ? `উইথড্র করুন ৳${effectiveAmount.toLocaleString('en-US')}`
                  : `Withdraw ৳${effectiveAmount.toLocaleString('en-US')}`)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
