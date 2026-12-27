import React, { useEffect, useState } from 'react';
import { CreditCard, Smartphone, Wallet, X } from 'lucide-react';
import { invoiceService } from '../../services/invoice.service';

export type DuePaymentMethod =
  | 'WALLET_BALANCE'
  | 'BKASH_SANDBOX'
  | 'NAGAD_SANDBOX'
  | 'ROCKET_SANDBOX'
  | 'CARD_SANDBOX';

type PayCategory = 'MAIN_BALANCE' | 'MOBILE_BANKING' | 'CARD';
type MobileProvider = 'BKASH_SANDBOX' | 'NAGAD_SANDBOX' | 'ROCKET_SANDBOX';

interface PayDueModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionDue: number;
  totalBalance: number;
  isBn: boolean;
  onSuccess: (noticeMessage: string) => Promise<void> | void;
}

export const PayDueModal: React.FC<PayDueModalProps> = ({
  isOpen,
  onClose,
  commissionDue,
  totalBalance,
  isBn,
  onSuccess,
}) => {
  const [amountInput, setAmountInput] = useState<string>('');
  const [category, setCategory] = useState<PayCategory>('MAIN_BALANCE');
  const [mobileProvider, setMobileProvider] = useState<MobileProvider>('BKASH_SANDBOX');
  const [mobileAccount, setMobileAccount] = useState<string>('');
  const [cardBrand, setCardBrand] = useState<'Visa' | 'Mastercard' | 'Amex'>('Visa');
  const [cardLast4, setCardLast4] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedDue = Math.round(Number(commissionDue || 0) * 100) / 100;
  const normalizedBalance = Math.round(Number(totalBalance || 0) * 100) / 100;

  useEffect(() => {
    if (!isOpen) return;
    setAmountInput(normalizedDue > 0 ? String(normalizedDue) : '');
    setCategory(normalizedBalance >= normalizedDue && normalizedDue > 0 ? 'MAIN_BALANCE' : 'MOBILE_BANKING');
    setMobileProvider('BKASH_SANDBOX');
    setMobileAccount('');
    setCardBrand('Visa');
    setCardLast4('');
    setError(null);
  }, [isOpen, normalizedDue, normalizedBalance]);

  if (!isOpen) return null;

  const parsedAmount = Math.round(Number(amountInput || 0) * 100) / 100;
  const isAmountValid = Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= normalizedDue + 0.01;
  const effectiveAmount = isAmountValid ? Math.min(parsedAmount, normalizedDue) : 0;
  const canUseMainBalance = effectiveAmount > 0 ? normalizedBalance + 0.01 >= effectiveAmount : normalizedBalance > 0;
  const remainingDueAfter = Math.max(0, Math.round((normalizedDue - effectiveAmount) * 100) / 100);
  const balanceAfterMain = Math.max(0, Math.round((normalizedBalance - effectiveAmount) * 100) / 100);

  const method: DuePaymentMethod =
    category === 'MAIN_BALANCE'
      ? 'WALLET_BALANCE'
      : category === 'CARD'
        ? 'CARD_SANDBOX'
        : mobileProvider;

  const mobileOptions: Array<{ id: MobileProvider; label: string; activeCls: string }> = [
    {
      id: 'BKASH_SANDBOX',
      label: isBn ? 'বিকাশ' : 'bKash',
      activeCls: 'border-pink-500 bg-pink-500/10 text-pink-700 dark:text-pink-300',
    },
    {
      id: 'NAGAD_SANDBOX',
      label: isBn ? 'নগদ' : 'Nagad',
      activeCls: 'border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300',
    },
    {
      id: 'ROCKET_SANDBOX',
      label: isBn ? 'রকেট' : 'Rocket',
      activeCls: 'border-purple-500 bg-purple-500/10 text-purple-700 dark:text-purple-300',
    },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isAmountValid || effectiveAmount <= 0) {
      setError(
        isBn
          ? `৳১ থেকে ৳${normalizedDue.toLocaleString('en-US')} এর মধ্যে সঠিক পরিমাণ লিখুন।`
          : `Enter an amount between ৳1 and ৳${normalizedDue.toLocaleString('en-US')}.`
      );
      return;
    }

    if (category === 'MAIN_BALANCE' && effectiveAmount > normalizedBalance + 0.01) {
      setError(
        isBn
          ? `মেইন ব্যালেন্স (৳${Math.round(normalizedBalance).toLocaleString('en-US')}) কম — মোবাইল ব্যাংকিং বা কার্ড বেছে নিন।`
          : `Main Balance (৳${Math.round(normalizedBalance).toLocaleString('en-US')}) is too low — choose Mobile Banking or Card.`
      );
      return;
    }

    const trimmedPhone = mobileAccount.trim();
    const phoneDigits = trimmedPhone.replace(/\D/g, '');
    if (category === 'MOBILE_BANKING' && trimmedPhone && (phoneDigits.length < 10 || phoneDigits.length > 15)) {
      setError(
        isBn
          ? 'সঠিক মোবাইল নম্বর (১০–১৫ সংখ্যা) দিন বা খালি রাখুন।'
          : 'Enter a valid mobile number (10-15 digits) or leave blank.'
      );
      return;
    }

    const trimmedLast4 = cardLast4.replace(/\D/g, '').slice(-4);
    if (category === 'CARD' && cardLast4.trim() && trimmedLast4.length !== 4) {
      setError(
        isBn
          ? 'কার্ডের শেষ ৪ সংখ্যা দিন বা খালি রাখুন।'
          : 'Enter the last 4 digits or leave blank.'
      );
      return;
    }

    const isFullPayment = Math.abs(effectiveAmount - normalizedDue) < 0.01;
    setSubmitting(true);
    try {
      const res = await invoiceService.payCommissionDue({
        amount: isFullPayment ? undefined : effectiveAmount,
        method,
        mobileAccount: category === 'MOBILE_BANKING' && trimmedPhone ? trimmedPhone : undefined,
        cardBrand: category === 'CARD' ? cardBrand : undefined,
        cardLast4: category === 'CARD' && trimmedLast4 ? trimmedLast4 : undefined,
      });

      const paidAmtStr = Math.round(Number(res.paidAmount ?? effectiveAmount)).toLocaleString('en-US');
      const refCode = res.paymentRef || '';
      const methodUsed = res.paymentMethod || method;
      const remDueStr = Math.round(Number(res.remainingTotalDue ?? 0)).toLocaleString('en-US');
      const reactivatedNote = res.reactivated
        ? (isBn ? ' অ্যাকাউন্ট পুনরায় সক্রিয় হয়েছে!' : ' Account reactivated!')
        : res.graceCleared
          ? (isBn ? ' সতর্কবার্তা বাতিল হয়েছে!' : ' Warning cleared!')
          : '';

      const noticeMsg = isBn
        ? `${res.source === 'TOTAL_BALANCE' ? 'মেইন ব্যালেন্স থেকে' : `${methodUsed} এর মাধ্যমে`} ৳${paidAmtStr} পরিশোধ হয়েছে (রেফ: ${refCode})। বাকি ডিউ: ৳${remDueStr}।${reactivatedNote}`
        : `Paid ৳${paidAmtStr} ${res.source === 'TOTAL_BALANCE' ? 'from Main Balance' : `via ${methodUsed}`} (Ref: ${refCode}). Remaining due: ৳${remDueStr}.${reactivatedNote}`;

      await onSuccess(noticeMsg);
      onClose();
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message ||
        (isBn ? 'পেমেন্ট সম্পন্ন করা যায়নি।' : 'Could not complete payment.')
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
      aria-labelledby="pay-due-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 id="pay-due-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
              {isBn ? 'ডিউ পরিশোধ করুন' : 'Pay Due'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? `মোট বকেয়া: ৳${normalizedDue.toLocaleString('en-US')}`
                : `Total Due: ৳${normalizedDue.toLocaleString('en-US')}`}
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
              <label htmlFor="pay-due-amount-input" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'পরিমাণ (৳)' : 'Amount (৳)'}
              </label>
              {Math.abs(parsedAmount - normalizedDue) > 0.01 && (
                <button
                  type="button"
                  onClick={() => {
                    setAmountInput(String(normalizedDue));
                    setError(null);
                  }}
                  className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  {isBn ? `সব (৳${normalizedDue.toLocaleString('en-US')})` : `Full (৳${normalizedDue.toLocaleString('en-US')})`}
                </button>
              )}
            </div>
            <input
              id="pay-due-amount-input"
              type="number"
              min={1}
              max={normalizedDue}
              step="any"
              value={amountInput}
              onChange={(e) => {
                const val = e.target.value;
                setAmountInput(val);
                if (error) setError(null);
                const nextAmt = Number(val || 0);
                if (category === 'MAIN_BALANCE' && nextAmt > normalizedBalance + 0.01) {
                  setCategory('MOBILE_BANKING');
                }
              }}
              className="input-base w-full font-mono font-bold tabular-nums"
            />
          </div>

          {/* 3 Compact Top-level Payment Methods */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isBn ? 'পেমেন্ট মাধ্যম' : 'Pay With'}
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!canUseMainBalance}
                onClick={() => {
                  setCategory('MAIN_BALANCE');
                  setError(null);
                }}
                className={`p-2.5 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${category === 'MAIN_BALANCE'
                  ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                  }`}
              >
                <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span className="text-[11px] font-bold leading-tight">
                  {isBn ? 'মেইন ব্যালেন্স' : 'Main Balance'}
                </span>
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  ৳{Math.round(normalizedBalance).toLocaleString('en-US')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCategory('MOBILE_BANKING');
                  setError(null);
                }}
                className={`p-2.5 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${category === 'MOBILE_BANKING'
                  ? 'border-pink-500 bg-pink-500/10 ring-1 ring-pink-500/40 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                  }`}
              >
                <Smartphone className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                <span className="text-[11px] font-bold leading-tight">
                  {isBn ? 'মোবাইল ব্যাংকিং' : 'Mobile Banking'}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {isBn ? 'বিকাশ/নগদ/রকেট' : 'bKash / Nagad'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCategory('CARD');
                  setError(null);
                }}
                className={`p-2.5 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${category === 'CARD'
                  ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                  }`}
              >
                <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-[11px] font-bold leading-tight">
                  {isBn ? 'কার্ড' : 'Card'}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Visa / MC
                </span>
              </button>
            </div>
          </div>

          {/* 3 Mobile Banking Options (shown only when Mobile Banking is clicked) */}
          {category === 'MOBILE_BANKING' && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-3 gap-2">
                {mobileOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setMobileProvider(opt.id);
                      setError(null);
                    }}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${mobileProvider === opt.id
                      ? opt.activeCls
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <input
                type="tel"
                value={mobileAccount}
                onChange={(e) => {
                  setMobileAccount(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={isBn ? 'মোবাইল নম্বর (ঐচ্ছিক, যেমন 017XXXXXXXX)' : 'Mobile number (optional, e.g. 017XXXXXXXX)'}
                className="input-base w-full text-xs"
              />
            </div>
          )}

          {/* Card Details (shown only when Card is clicked) */}
          {category === 'CARD' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <select
                aria-label={isBn ? 'কার্ডের ধরন' : 'Card Type'}
                value={cardBrand}
                onChange={(e) => setCardBrand(e.target.value as 'Visa' | 'Mastercard' | 'Amex')}
                className="input-base text-xs"
              >
                <option value="Visa">Visa</option>
                <option value="Mastercard">Mastercard</option>
                <option value="Amex">Amex</option>
              </select>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={cardLast4}
                onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder={isBn ? 'শেষ ৪ সংখ্যা (ঐচ্ছিক)' : 'Last 4 digits (optional)'}
                className="input-base text-xs font-mono"
              />
            </div>
          )}

          {/* Short One-Line Balance Effect */}
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-[11px] flex items-center justify-between gap-2">
            {category === 'MAIN_BALANCE' ? (
              <span className="text-amber-700 dark:text-amber-300 font-medium tabular-nums">
                {isBn
                  ? `মেইন ব্যালেন্স: ৳${Math.round(normalizedBalance).toLocaleString('en-US')} → ৳${Math.round(balanceAfterMain).toLocaleString('en-US')}`
                  : `Main Balance: ৳${Math.round(normalizedBalance).toLocaleString('en-US')} → ৳${Math.round(balanceAfterMain).toLocaleString('en-US')}`}
              </span>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-300 font-medium tabular-nums">
                {isBn
                  ? `মেইন ব্যালেন্স: ৳${Math.round(normalizedBalance).toLocaleString('en-US')} (অপরিবর্তিত)`
                  : `Main Balance stays ৳${Math.round(normalizedBalance).toLocaleString('en-US')}`}
              </span>
            )}
            <span className="text-slate-500 dark:text-slate-400 font-mono shrink-0 tabular-nums">
              {isBn ? `বাকি: ৳${remainingDueAfter.toLocaleString('en-US')}` : `Due left: ৳${remainingDueAfter.toLocaleString('en-US')}`}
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
                ? (isBn ? 'পরিশোধ হচ্ছে...' : 'Paying...')
                : (isBn
                  ? `পরিশোধ করুন ৳${effectiveAmount.toLocaleString('en-US')}`
                  : `Pay ৳${effectiveAmount.toLocaleString('en-US')}`)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
