import React, { useEffect, useState } from 'react';
import { CreditCard, Globe, Smartphone, Wallet, X } from 'lucide-react';
import { invoiceService } from '../../services/invoice.service';

export type DuePaymentMethod =
  | 'WALLET_BALANCE'
  | 'BKASH_SANDBOX'
  | 'NAGAD_SANDBOX'
  | 'ROCKET_SANDBOX'
  | 'CARD_SANDBOX'
  | 'SSLCOMMERZ_SANDBOX';

interface PayDueModalProps {
  isOpen: boolean;
  onClose: () => void;
  commissionDue: number;
  totalBalance: number;
  isBn: boolean;
  onSuccess: (noticeMessage: string) => Promise<void> | void;
}

const isMobileBankingMethod = (method: DuePaymentMethod) =>
  method === 'BKASH_SANDBOX' || method === 'NAGAD_SANDBOX' || method === 'ROCKET_SANDBOX';

export const PayDueModal: React.FC<PayDueModalProps> = ({
  isOpen,
  onClose,
  commissionDue,
  totalBalance,
  isBn,
  onSuccess,
}) => {
  const [amountInput, setAmountInput] = useState<string>('');
  const [method, setMethod] = useState<DuePaymentMethod>('WALLET_BALANCE');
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
    setMethod(normalizedBalance >= normalizedDue && normalizedDue > 0 ? 'WALLET_BALANCE' : 'BKASH_SANDBOX');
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

  const methodOptions: Array<{
    id: DuePaymentMethod;
    title: string;
    subtitle: string;
    badge?: string;
    disabled?: boolean;
    icon: React.ReactNode;
  }> = [
    {
      id: 'WALLET_BALANCE',
      title: isBn ? 'মেইন ব্যালেন্স (ভোল্টফিক্স ওয়ালেট)' : 'Main Balance (Total Balance)',
      subtitle: canUseMainBalance
        ? (isBn ? 'আপনার মেইন ব্যালেন্স থেকে সরাসরি কাটা হবে' : 'Deducted directly from your VoltFix Total Balance')
        : (isBn
          ? `পর্যাপ্ত ব্যালেন্স নেই — নিচ থেকে মোবাইল ব্যাংকিং বা কার্ড বেছে নিন`
          : 'Insufficient balance for this amount — choose Mobile Banking or Card below'),
      badge: `৳${Math.round(normalizedBalance).toLocaleString('en-US')}`,
      disabled: !canUseMainBalance,
      icon: <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />,
    },
    {
      id: 'BKASH_SANDBOX',
      title: isBn ? 'বিকাশ (bKash)' : 'Personal bKash',
      subtitle: isBn ? 'মেইন ব্যালেন্স অপরিবর্তিত রেখে বিকাশে পরিশোধ' : 'Pay from bKash (Main Balance unchanged)',
      icon: <Smartphone className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0" />,
    },
    {
      id: 'NAGAD_SANDBOX',
      title: isBn ? 'নগদ (Nagad)' : 'Personal Nagad',
      subtitle: isBn ? 'মেইন ব্যালেন্স অপরিবর্তিত রেখে নগদে পরিশোধ' : 'Pay from Nagad (Main Balance unchanged)',
      icon: <Smartphone className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />,
    },
    {
      id: 'ROCKET_SANDBOX',
      title: isBn ? 'রকেট (Rocket)' : 'Personal Rocket',
      subtitle: isBn ? 'মেইন ব্যালেন্স অপরিবর্তিত রেখে রকেটে পরিশোধ' : 'Pay from Rocket (Main Balance unchanged)',
      icon: <Smartphone className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />,
    },
    {
      id: 'CARD_SANDBOX',
      title: isBn ? 'কার্ড (Visa / Mastercard)' : 'Debit / Credit Card',
      subtitle: isBn ? 'মেইন ব্যালেন্স অপরিবর্তিত রেখে কার্ডে পরিশোধ' : 'Pay by Visa / Mastercard (Main Balance unchanged)',
      icon: <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />,
    },
    {
      id: 'SSLCOMMERZ_SANDBOX',
      title: isBn ? 'অনলাইন পেমেন্ট (SSLCommerz)' : 'Online (SSLCommerz)',
      subtitle: isBn ? 'অনলাইন গেটওয়ে দিয়ে পরিশোধ (মেইন ব্যালেন্স অপরিবর্তিত)' : 'Pay online via SSLCommerz (Main Balance unchanged)',
      icon: <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />,
    },
  ];

  const selectedMethodLabel = methodOptions.find((m) => m.id === method)?.title || method;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isAmountValid || effectiveAmount <= 0) {
      setError(
        isBn
          ? `১ থেকে ৳${normalizedDue.toLocaleString('en-US')} এর মধ্যে সঠিক পরিমাণ লিখুন।`
          : `Enter a valid amount between ৳1 and ৳${normalizedDue.toLocaleString('en-US')}.`
      );
      return;
    }

    if (method === 'WALLET_BALANCE' && effectiveAmount > normalizedBalance + 0.01) {
      setError(
        isBn
          ? `আপনার মেইন ব্যালেন্স (৳${Math.round(normalizedBalance).toLocaleString('en-US')}) এই পরিমাণের চেয়ে কম। মোবাইল ব্যাংকিং বা কার্ড বেছে নিন।`
          : `Your Main Balance (৳${Math.round(normalizedBalance).toLocaleString('en-US')}) is less than ৳${effectiveAmount.toLocaleString('en-US')}. Choose Mobile Banking or Card.`
      );
      return;
    }

    const trimmedPhone = mobileAccount.trim();
    const phoneDigits = trimmedPhone.replace(/\D/g, '');
    if (isMobileBankingMethod(method) && trimmedPhone && (phoneDigits.length < 10 || phoneDigits.length > 15)) {
      setError(
        isBn
          ? 'সঠিক মোবাইল নম্বর (১০–১৫ সংখ্যা) দিন অথবা খালি রাখুন।'
          : 'Enter a valid mobile banking number (10-15 digits) or leave blank.'
      );
      return;
    }

    const trimmedLast4 = cardLast4.replace(/\D/g, '').slice(-4);
    if (method === 'CARD_SANDBOX' && cardLast4.trim() && trimmedLast4.length !== 4) {
      setError(
        isBn
          ? 'কার্ডের শেষ ৪টি সংখ্যা লিখুন অথবা খালি রাখুন।'
          : 'Enter the last 4 digits of your card or leave blank.'
      );
      return;
    }

    const isFullPayment = Math.abs(effectiveAmount - normalizedDue) < 0.01;
    setSubmitting(true);
    try {
      const res = await invoiceService.payCommissionDue({
        amount: isFullPayment ? undefined : effectiveAmount,
        method,
        mobileAccount: isMobileBankingMethod(method) && trimmedPhone ? trimmedPhone : undefined,
        cardBrand: method === 'CARD_SANDBOX' ? cardBrand : undefined,
        cardLast4: method === 'CARD_SANDBOX' && trimmedLast4 ? trimmedLast4 : undefined,
      });

      const paidAmtStr = Math.round(Number(res.paidAmount ?? effectiveAmount)).toLocaleString('en-US');
      const refCode = res.paymentRef || '';
      const methodUsed = res.paymentMethod || selectedMethodLabel;
      const remDueStr = Math.round(Number(res.remainingTotalDue ?? 0)).toLocaleString('en-US');
      const reactivatedNote = res.reactivated
        ? (isBn ? ' অ্যাকাউন্ট পুনরায় সক্রিয় হয়েছে!' : ' Account automatically reactivated!')
        : res.graceCleared
          ? (isBn ? ' সতর্কবার্তা বাতিল হয়েছে!' : ' Grace warning cleared!')
          : '';

      const noticeMsg = isBn
        ? `${res.source === 'TOTAL_BALANCE' ? 'মেইন ব্যালেন্স থেকে' : `${methodUsed} এর মাধ্যমে`} ৳${paidAmtStr} বকেয়া কমিশন পরিশোধ হয়েছে (রেফ: ${refCode})। বাকি ডিউ: ৳${remDueStr}।${reactivatedNote}`
        : `Paid ৳${paidAmtStr} ${res.source === 'TOTAL_BALANCE' ? 'from Main Balance' : `via ${methodUsed}`} (Ref: ${refCode}). Remaining due: ৳${remDueStr}.${reactivatedNote}`;

      await onSuccess(noticeMsg);
      onClose();
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message ||
        (isBn ? 'বকেয়া পরিশোধ সম্পন্ন করা যায়নি।' : 'Could not complete due payment.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-due-modal-title"
    >
      <div className="relative my-auto w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 space-y-4 text-slate-900 dark:text-slate-100">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="pay-due-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
              {isBn ? 'বকেয়া কমিশন পরিশোধ করুন' : 'Pay Commission Due'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isBn
                ? `মোট বকেয়া: ৳${normalizedDue.toLocaleString('en-US')} · মেইন ব্যালেন্স বা মোবাইল ব্যাংকিং/কার্ড বেছে নিন`
                : `Total Due: ৳${normalizedDue.toLocaleString('en-US')} · Choose Main Balance or Mobile Banking / Card`}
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
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Amount Input (Full or Partial) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pay-due-amount-input" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'পরিশোধের পরিমাণ (৳)' : 'Payment Amount (৳)'}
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
                  {isBn ? `সম্পূর্ণ ডিউ (৳${normalizedDue.toLocaleString('en-US')})` : `Full Due (৳${normalizedDue.toLocaleString('en-US')})`}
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
                if (method === 'WALLET_BALANCE' && nextAmt > normalizedBalance + 0.01) {
                  setMethod('BKASH_SANDBOX');
                }
              }}
              placeholder={isBn ? `৳১ থেকে ৳${normalizedDue}` : `৳1 to ৳${normalizedDue}`}
              className="input-base font-mono font-bold tabular-nums"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isBn
                ? 'পুরো বকেয়া একসাথে অথবা কম লিখে আংশিক পরিশোধ করতে পারবেন।'
                : 'Pay full due or edit the amount for a partial payment.'}
            </p>
          </div>

          {/* Payment Source Options */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isBn ? 'পেমেন্ট মাধ্যম নির্বাচন করুন' : 'Select Payment Method'}
            </span>
            <div className="grid grid-cols-1 gap-2 max-h-64 overflow-y-auto pr-0.5">
              {methodOptions.map((opt) => {
                const active = method === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => {
                      setMethod(opt.id);
                      if (error) setError(null);
                    }}
                    className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${active
                      ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center shrink-0">
                        {opt.icon}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{opt.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{opt.subtitle}</p>
                      </div>
                    </div>
                    {opt.badge && (
                      <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 shrink-0 tabular-nums">
                        {opt.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {isMobileBankingMethod(method) && (
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isBn ? 'ব্যক্তিগত মোবাইল নম্বর (ঐচ্ছিক)' : 'Personal Mobile Number (optional)'}
              </label>
              <input
                type="tel"
                value={mobileAccount}
                onChange={(e) => {
                  setMobileAccount(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={isBn ? 'যেমন 017XXXXXXXX' : 'e.g. 017XXXXXXXX'}
                className="input-base text-xs"
              />
            </div>
          )}

          {method === 'CARD_SANDBOX' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isBn ? 'কার্ডের ধরন' : 'Card Type'}
                </label>
                <select
                  value={cardBrand}
                  onChange={(e) => setCardBrand(e.target.value as 'Visa' | 'Mastercard' | 'Amex')}
                  className="input-base text-xs"
                >
                  <option value="Visa">Visa</option>
                  <option value="Mastercard">Mastercard</option>
                  <option value="Amex">Amex</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {isBn ? 'শেষ ৪ সংখ্যা (ঐচ্ছিক)' : 'Last 4 Digits (optional)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={cardLast4}
                  onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4242"
                  className="input-base text-xs font-mono"
                />
              </div>
            </div>
          )}

          {/* Live Payment Summary */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">{isBn ? 'পরিশোধ করবেন' : 'Paying now'}</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                ৳{effectiveAmount.toLocaleString('en-US')}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">{isBn ? 'পেমেন্ট শেষে বাকি ডিউ' : 'Remaining due after payment'}</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                ৳{remainingDueAfter.toLocaleString('en-US')}
              </span>
            </div>
            <div className="pt-1 border-t border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">{isBn ? 'মেইন ব্যালেন্স প্রভাব' : 'Main Balance effect'}</span>
              {method === 'WALLET_BALANCE' ? (
                <span className="font-mono font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                  ৳{Math.round(normalizedBalance).toLocaleString('en-US')} → ৳{Math.round(balanceAfterMain).toLocaleString('en-US')}
                </span>
              ) : (
                <span className="font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {isBn
                    ? `৳${Math.round(normalizedBalance).toLocaleString('en-US')} অপরিবর্তিত থাকবে`
                    : `Stays ৳${Math.round(normalizedBalance).toLocaleString('en-US')} (unchanged)`}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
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
                ? (isBn ? 'পরিশোধ হচ্ছে...' : 'Processing...')
                : (isBn
                  ? `পরিশোধ নিশ্চিত করুন ৳${effectiveAmount.toLocaleString('en-US')}`
                  : `Confirm Pay ৳${effectiveAmount.toLocaleString('en-US')}`)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
