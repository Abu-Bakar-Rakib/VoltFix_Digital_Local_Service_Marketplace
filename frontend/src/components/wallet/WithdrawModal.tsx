import React, { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { invoiceService } from '../../services/invoice.service';

export type WithdrawMethod = 'BKASH' | 'NAGAD' | 'ROCKET';

interface WithdrawModalProps {
  isOpen: boolean;
  onClose: () => void;
  withdrawableBalance: number;
  minWithdrawalAmount?: number;
  dailyLimit?: number;
  dailyRemaining?: number;
  hasPendingWithdrawal?: boolean;
  pendingWithdrawalRef?: string | null;
  commissionDue?: number;
  disputeLockedAmount?: number;
  disputedBookingNumbers?: string[];
  reviewThreshold?: number;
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
  minWithdrawalAmount = 0,
  dailyLimit = 5000,
  dailyRemaining,
  hasPendingWithdrawal = false,
  pendingWithdrawalRef,
  commissionDue = 0,
  disputeLockedAmount = 0,
  disputedBookingNumbers = [],
  reviewThreshold = 5000,
  defaultPhone,
  isBn,
  onSuccess,
}) => {
  const [amountInput, setAmountInput] = useState<string>('');
  const [method, setMethod] = useState<WithdrawMethod>('BKASH');
  const [mobileAccount, setMobileAccount] = useState<string>('');
  const [autoNetDue, setAutoNetDue] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedBalance = Math.max(0, Math.round(Number(withdrawableBalance || 0) * 100) / 100);
  const parsedMin = Number(minWithdrawalAmount ?? 0);
  const minAmount = Number.isFinite(parsedMin) ? Math.max(0, Math.round(parsedMin)) : 0;
  const parsedDailyLimit = Number(dailyLimit ?? 5000);
  const effectiveDailyLimit = Number.isFinite(parsedDailyLimit) ? Math.max(0, Math.round(parsedDailyLimit * 100) / 100) : 5000;
  const effectiveDailyRemaining =
    dailyRemaining !== undefined && Number.isFinite(Number(dailyRemaining))
      ? Math.max(0, Math.round(Number(dailyRemaining) * 100) / 100)
      : effectiveDailyLimit;
  const suggestedInitialAmount =
    effectiveDailyLimit > 0 ? Math.min(normalizedBalance, effectiveDailyRemaining) : normalizedBalance;
  const dueBalance = Math.max(0, Math.round(Number(commissionDue || 0) * 100) / 100);
  const disputeHeld = Math.max(0, Math.round(Number(disputeLockedAmount || 0) * 100) / 100);
  const verifiedPhone = normalizeBdMobile(defaultPhone);

  useEffect(() => {
    if (!isOpen) return;
    setAmountInput(suggestedInitialAmount > 0 ? String(suggestedInitialAmount) : '');
    setMethod('BKASH');
    setMobileAccount(verifiedPhone);
    setAutoNetDue(false);
    setError(null);
  }, [isOpen, suggestedInitialAmount, verifiedPhone]);

  if (!isOpen) return null;

  const parsedAmount = Math.round(Number(amountInput || 0) * 100) / 100;
  const dueSettledPreview = autoNetDue && dueBalance > 0 && Number.isFinite(parsedAmount)
    ? Math.round(Math.min(dueBalance, Math.max(0, parsedAmount)) * 100) / 100
    : 0;
  const netPayoutPreview = Number.isFinite(parsedAmount)
    ? Math.max(0, Math.round((parsedAmount - dueSettledPreview) * 100) / 100)
    : 0;
  const meetsMinThreshold = minAmount > 0 ? netPayoutPreview >= minAmount : netPayoutPreview > 0;
  const withinDailyLimit = effectiveDailyLimit <= 0 || netPayoutPreview <= effectiveDailyRemaining + 0.01;
  const isAmountValid =
    !hasPendingWithdrawal &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount <= normalizedBalance + 0.01 &&
    meetsMinThreshold &&
    withinDailyLimit;
  const effectiveAmount = isAmountValid ? Math.min(parsedAmount, normalizedBalance) : 0;
  const effectivePayout = isAmountValid ? netPayoutPreview : 0;
  const remainingAfter = Math.max(0, Math.round((normalizedBalance - effectiveAmount) * 100) / 100);
  const phoneEditedFromVerified = Boolean(
    verifiedPhone && mobileAccount.replace(/\D/g, '').length >= 10 && normalizeBdMobile(mobileAccount) !== verifiedPhone
  );
  const needsAdminApproval =
    isAmountValid && (reviewThreshold <= 0 || effectivePayout > reviewThreshold);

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

    if (hasPendingWithdrawal) {
      setError(
        isBn
          ? `আপনার ইতিমধ্যে একটি অপেক্ষমাণ (PENDING) উইথড্র রিকোয়েস্ট${pendingWithdrawalRef ? ` (#${pendingWithdrawalRef})` : ''} রয়েছে। সেটি অ্যাপ্রুভ বা রিজেক্ট হওয়ার আগে নতুন রিকোয়েস্ট করা যাবে না।`
          : `You already have a pending withdrawal request${pendingWithdrawalRef ? ` (#${pendingWithdrawalRef})` : ''}. Wait for admin approval or rejection before submitting a new request.`
      );
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError(isBn ? '৳০-এর বেশি উত্তোলন পরিমাণ লিখুন।' : 'Enter a withdrawal amount greater than ৳0.');
      return;
    }

    if (minAmount > 0 && (parsedAmount < minAmount || netPayoutPreview < minAmount)) {
      setError(
        dueSettledPreview > 0
          ? (isBn
            ? `৳${dueSettledPreview.toLocaleString('en-US')} ডিউ কাটার পর উত্তোলন পরিমাণ কমপক্ষে ৳${minAmount.toLocaleString('en-US')} হতে হবে।`
            : `After settling ৳${dueSettledPreview.toLocaleString('en-US')} due, payout must be at least ৳${minAmount.toLocaleString('en-US')}.`)
          : (isBn
            ? `সর্বনিম্ন উইথড্র পরিমাণ ৳${minAmount.toLocaleString('en-US')}।`
            : `Minimum withdrawal amount is ৳${minAmount.toLocaleString('en-US')}.`)
      );
      return;
    }

    if (minAmount === 0 && netPayoutPreview <= 0) {
      setError(
        dueSettledPreview > 0
          ? (isBn
            ? `৳${dueSettledPreview.toLocaleString('en-US')} ডিউ কাটার পর উত্তোলনের জন্য অবশিষ্ট পরিমাণ ৳০-এর বেশি হতে হবে।`
            : `After settling ৳${dueSettledPreview.toLocaleString('en-US')} due, remaining payout must be greater than ৳0.`)
          : (isBn ? '৳০-এর বেশি উত্তোলন পরিমাণ লিখুন।' : 'Enter a withdrawal amount greater than ৳0.')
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

    if (effectiveDailyLimit > 0 && netPayoutPreview > effectiveDailyRemaining + 0.01) {
      setError(
        effectiveDailyRemaining <= 0
          ? (isBn
            ? `দৈনিক সর্বোচ্চ ৳${effectiveDailyLimit.toLocaleString('en-US')} অনলাইন উইথড্র সীমা (pending + paid) আজকের জন্য পূর্ণ হয়ে গেছে। আগামীকাল চেষ্টা করুন।`
            : `Daily online withdrawal limit of ৳${effectiveDailyLimit.toLocaleString('en-US')} reached today (pending + paid). Please try again tomorrow.`)
          : (isBn
            ? `দৈনিক সর্বোচ্চ অনলাইন উইথড্র সীমা ৳${effectiveDailyLimit.toLocaleString('en-US')} (pending + paid মিলিয়ে)। আজ সর্বোচ্চ আরও ৳${effectiveDailyRemaining.toLocaleString('en-US')} তুলতে পারবেন।`
            : `Daily online withdrawal limit is ৳${effectiveDailyLimit.toLocaleString('en-US')} (pending + paid). You can withdraw up to ৳${effectiveDailyRemaining.toLocaleString('en-US')} more today.`)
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
        ...(autoNetDue && dueBalance > 0 ? { autoNetDue: true } : {}),
      });

      const wd = res?.withdrawal || {};
      const methodName = wd.methodLabel || mobileOptions.find((m) => m.id === method)?.label || method;
      const amtStr = Math.round(Number(wd.amount ?? effectivePayout)).toLocaleString('en-US');
      const nettedAmt = Number(res?.nettedDueAmount ?? wd.nettedDueAmount ?? 0);
      const masked = wd.maskedAccount || `••••${normalizedPhone.slice(-4)}`;
      const refCode = wd.referenceCode || '';
      const remStr = Math.round(Number(res?.withdrawableBalance ?? remainingAfter)).toLocaleString('en-US');
      const isPendingReview = wd.status === 'PENDING' || Boolean(res?.needsAdminReview);

      const noticeMsg = isPendingReview
        ? (isBn
          ? `${methodName} (${masked})-এ ৳${amtStr} উইথড্র রিকোয়েস্ট অ্যাডমিন অনুমোদনের জন্য পাঠানো হয়েছে (রেফ: ${refCode})${nettedAmt > 0 ? ` · ডিউ সমন্বয় ৳${nettedAmt.toLocaleString('en-US')}` : ''}।`
          : `Withdrawal request of ৳${amtStr} to ${methodName} (${masked}) submitted for admin approval (Ref: ${refCode})${nettedAmt > 0 ? ` · Auto-settled ৳${nettedAmt.toLocaleString('en-US')} due` : ''}.`)
        : (isBn
          ? `${methodName} (${masked}) নম্বরে ৳${amtStr} টাকা পাঠানো হয়েছে (রেফ: ${refCode})${nettedAmt > 0 ? ` · ডিউ সমন্বয় ৳${nettedAmt.toLocaleString('en-US')}` : ''}। অবশিষ্ট অনলাইন ব্যালেন্স: ৳${remStr}।`
          : `Withdrew ৳${amtStr} to ${methodName} (${masked}) (Ref: ${refCode})${nettedAmt > 0 ? ` · Auto-settled ৳${nettedAmt.toLocaleString('en-US')} due` : ''}. Remaining online balance: ৳${remStr}.`);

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
          {hasPendingWithdrawal && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] font-medium text-amber-800 dark:text-amber-300">
              {isBn
                ? `আপনার একটি অপেক্ষমাণ উইথড্র রিকোয়েস্ট রয়েছে${pendingWithdrawalRef ? ` (#${pendingWithdrawalRef})` : ''}। সেটি অ্যাপ্রুভ বা রিজেক্ট হওয়ার আগে নতুন রিকোয়েস্ট করা যাবে না।`
                : `You already have a pending withdrawal request${pendingWithdrawalRef ? ` (#${pendingWithdrawalRef})` : ''}. Wait for admin approval or rejection before creating a new request.`}
            </div>
          )}

          {disputeHeld > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] font-medium text-amber-800 dark:text-amber-300">
              {isBn
                ? `৳${disputeHeld.toLocaleString('en-US')} ওপেন ডিসপিউটের কারণে হোল্ড আছে (${disputedBookingNumbers.map((b) => `#${b}`).join(', ')})।`
                : `৳${disputeHeld.toLocaleString('en-US')} is temporarily held due to open dispute(s): ${disputedBookingNumbers.map((b) => `#${b}`).join(', ')}.`}
            </div>
          )}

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
              {Math.abs(parsedAmount - suggestedInitialAmount) > 0.01 && suggestedInitialAmount >= minAmount && suggestedInitialAmount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAmountInput(String(suggestedInitialAmount));
                    setError(null);
                  }}
                  className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  {isBn ? `সর্বোচ্চ (৳${suggestedInitialAmount.toLocaleString('en-US')})` : `Max (৳${suggestedInitialAmount.toLocaleString('en-US')})`}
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
            {effectiveDailyLimit > 0 && (
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? `দৈনিক সর্বোচ্চ সীমা: ৳${effectiveDailyLimit.toLocaleString('en-US')} (আজ বাকি: ৳${effectiveDailyRemaining.toLocaleString('en-US')}) · কোনো সর্বনিম্ন সীমা নেই`
                  : `Daily max: ৳${effectiveDailyLimit.toLocaleString('en-US')} (Left today: ৳${effectiveDailyRemaining.toLocaleString('en-US')}) · ${minAmount > 0 ? `Min ৳${minAmount.toLocaleString('en-US')}` : 'No minimum'}`}
              </p>
            )}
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
            {phoneEditedFromVerified && (
              <p className="text-[10px] text-amber-600 dark:text-amber-400">
                {isBn
                  ? `সতর্কতা: আপনি আপনার রেজিস্টার্ড নম্বর (${verifiedPhone}) থেকে ভিন্ন নম্বর দিয়েছেন।`
                  : `Note: Number differs from your registered profile number (${verifiedPhone}).`}
              </p>
            )}
          </div>

          {dueBalance > 0 && (
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/25 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={autoNetDue}
                onChange={(e) => {
                  setAutoNetDue(e.target.checked);
                  if (error) setError(null);
                }}
                className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-slate-700 dark:text-slate-200 leading-snug">
                {isBn
                  ? `বকেয়া ৳${dueBalance.toLocaleString('en-US')} ডিউ স্বয়ংক্রিয়ভাবে কেটে নিয়ে বাকি টাকা পাঠান`
                  : `Auto-settle ৳${dueBalance.toLocaleString('en-US')} commission due from this withdrawal`}
              </span>
            </label>
          )}

          {/* Live Summary */}
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-[11px] space-y-1">
            {dueSettledPreview > 0 && (
              <div className="flex items-center justify-between gap-2 text-blue-700 dark:text-blue-300">
                <span>{isBn ? 'কমিশন ডিউ সমন্বয়' : 'Commission due auto-settled'}</span>
                <span className="font-mono font-bold">-৳{Math.round(dueSettledPreview).toLocaleString('en-US')}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                {isBn ? 'উইথড্রর পর অনলাইন ব্যালেন্স' : 'Remaining online balance'}
              </span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                ৳{Math.round(normalizedBalance).toLocaleString('en-US')} → ৳{Math.round(remainingAfter).toLocaleString('en-US')}
              </span>
            </div>
            {needsAdminApproval && (
              <p className="text-[10px] text-amber-600 dark:text-amber-400">
                {reviewThreshold <= 0
                  ? (isBn ? 'অ্যাডমিন যাচাই করে মোবাইল ব্যাংকিংয়ে টাকা পাঠাবেন (Pending Review)।' : 'Submitted for admin payout verification with TrxID.')
                  : (isBn ? `৳${reviewThreshold.toLocaleString('en-US')}-এর বেশি হওয়ায় অ্যাডমিন অনুমোদন লাগবে।` : `Amounts above ৳${reviewThreshold.toLocaleString('en-US')} require admin approval.`)}
              </p>
            )}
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
              disabled={submitting || hasPendingWithdrawal || !Number.isFinite(parsedAmount) || parsedAmount <= 0}
              className="btn-primary !py-2 !px-5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {submitting
                ? (isBn ? 'প্রক্রিয়াধীন...' : 'Withdrawing...')
                : (isBn
                  ? `উইথড্র করুন ৳${(isAmountValid ? effectivePayout : Math.max(0, netPayoutPreview)).toLocaleString('en-US')}`
                  : `Withdraw ৳${(isAmountValid ? effectivePayout : Math.max(0, netPayoutPreview)).toLocaleString('en-US')}`)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
