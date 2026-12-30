import React, { useEffect, useState } from 'react';
import { Invoice } from '../../types';
import { invoiceService } from '../../services/invoice.service';
import { computeCommissionBreakdown } from '../../utils/bookingUtils';
import { generatePaymentPdf } from '../../utils/paymentPdf';
import { handleBoundedNumberChange, MAX_SERVICE_AMOUNT } from '../../utils/numberInput';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  X,
  FileText,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  Banknote,
  Smartphone,
  ShieldCheck,
  Check,
  Copy,
  Sparkles,
  Download,
} from 'lucide-react';

interface InvoiceModalProps {
  bookingId: string;
  bookingNumber?: string;
  serviceAddress?: string;
  serviceDescription?: string;
  pricingType?: string;
  commissionRate?: number;
  invoice: Invoice | null;
  payments?: Array<{
    id?: string;
    status: string;
    method: string;
    amount: number;
    transactionId?: string | null;
    acknowledgedAt?: string | null;
    metadata?: any;
  }>;
  isElectrician: boolean;
  canPay?: boolean;
  isDirectBooking?: boolean;
  hourlyRate?: number;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultAmount?: number;
  electricianName?: string;
  electricianPhone?: string;
  onDispute?: () => void;
}

type PaymentCategory = 'SSLCOMMERZ' | 'MOBILE_BANKING' | 'CARD' | 'COD';
type MobileProvider = 'bKash' | 'Nagad' | 'Rocket';

const BkashLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <path d="M12 28L68 18L50 62L12 28Z" fill="#E2136E" />
    <path d="M68 18L96 46L72 50L68 18Z" fill="#C2115E" />
    <path d="M50 62L72 50L60 76L50 62Z" fill="#E2136E" />
    <path d="M12 28L50 62L26 72L12 28Z" fill="#9C0D4B" />
    <path d="M72 50L96 46L84 72L60 76L72 50Z" fill="#D81768" />
    <path d="M60 76L84 72L68 88L60 76Z" fill="#C2115E" />
  </svg>
);

const NagadLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <circle cx="50" cy="50" r="46" fill="#FFF7ED" />
    <path d="M50 14C34 26 26 42 38 58C46 70 62 66 66 54C70 42 58 32 50 22C48 18 50 16 50 14Z" fill="#F7941E" />
    <path d="M38 58C26 46 30 30 50 14C42 26 44 40 54 50C48 54 42 56 38 58Z" fill="#ED1C24" />
    <circle cx="52" cy="60" r="12" fill="#F7941E" />
    <circle cx="52" cy="60" r="6" fill="#ED1C24" />
  </svg>
);

const RocketLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <rect width="100" height="100" rx="24" fill="#8C3494" />
    <path d="M50 18C50 18 64 32 64 50L58 60L42 60L36 50C36 32 50 18 50 18Z" fill="#FFFFFF" />
    <path d="M36 50L26 60L36 60Z" fill="#FBBF24" />
    <path d="M64 50L74 60L64 60Z" fill="#FBBF24" />
    <path d="M42 60L50 78L58 60Z" fill="#EF4444" />
    <circle cx="50" cy="40" r="5" fill="#8C3494" />
  </svg>
);

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  bookingId,
  bookingNumber,
  serviceAddress,
  serviceDescription,
  pricingType,
  commissionRate,
  invoice,
  payments = [],
  isElectrician,
  canPay = true,
  isDirectBooking = false,
  hourlyRate,
  isOpen,
  onClose,
  onSuccess,
  defaultAmount = 200,
  electricianName,
  electricianPhone,
  onDispute,
}) => {
  const { t, language } = useLanguage();
  const effectiveCommissionRate = Number(invoice?.commissionRate ?? commissionRate ?? 0.10);
  const commissionPctLabel = Number((effectiveCommissionRate * 100).toFixed(2));
  const effectiveHourlyRate = Math.max(0, Math.round(Number(hourlyRate || defaultAmount || 200)));
  const showHoursBilling = Boolean(isDirectBooking && pricingType !== 'FIXED' && effectiveHourlyRate > 0);
  // Electrician Creation State
  const initialLabor = invoice?.laborCost ?? Math.max(0, defaultAmount || 45);
  const initialParts = invoice?.partsCost ?? 0;
  const [laborCost, setLaborCost] = useState<number>(initialLabor);
  const [partsCost, setPartsCost] = useState<number>(initialParts);
  const [hoursInput, setHoursInput] = useState<string>('1');
  const [notes, setNotes] = useState<string>(invoice?.notes || 'Standard 90-day electrical work warranty.');

  // Customer Payment Category & Options
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategory>('SSLCOMMERZ');
  const [mobileProvider, setMobileProvider] = useState<MobileProvider>('bKash');
  const [mobileNumber, setMobileNumber] = useState<string>('');
  const [trxId, setTrxId] = useState<string>('');

  // Card Inputs
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardHolder, setCardHolder] = useState<string>('');
  const [cardExpiry, setCardExpiry] = useState<string>('');
  const [cardCvv, setCardCvv] = useState<string>('');

  // Processing & Receipts
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptData, setReceiptData] = useState<any | null>(null);
  const [copiedTxn, setCopiedTxn] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (isElectrician) {
      const nextLabor = invoice ? Number(invoice.laborCost) || 0 : Math.max(0, Number(defaultAmount) || 45);
      const nextParts = invoice ? Number(invoice.partsCost) || 0 : 0;
      const derivedHours =
        showHoursBilling && effectiveHourlyRate > 0 && nextLabor > 0
          ? Number((nextLabor / effectiveHourlyRate).toFixed(2))
          : 1;
      setHoursInput(String(derivedHours));
      setLaborCost(nextLabor);
      setPartsCost(nextParts);
      setNotes(invoice?.notes || 'Standard 90-day electrical work warranty.');
    }
  }, [isOpen, isElectrician, invoice?.id, defaultAmount, showHoursBilling, effectiveHourlyRate]);

  if (!isOpen) return null;

  const totalPayable = invoice ? invoice.totalAmount : Number(Number(defaultAmount || 0).toFixed(2));
  const providerDisplayName = electricianName || invoice?.electrician?.user?.name || 'Service Provider';
  const providerDisplayPhone = electricianPhone || invoice?.electrician?.user?.phone;

  const handleHoursChange = (val: string) => {
    setHoursInput(val);
    const parsedHours = parseFloat(val);
    if (!Number.isNaN(parsedHours) && parsedHours >= 0 && parsedHours <= 240 && effectiveHourlyRate > 0) {
      const nextLabor = Math.min(MAX_SERVICE_AMOUNT, Math.round(parsedHours * effectiveHourlyRate));
      setLaborCost(nextLabor);
    }
  };

  const handleLaborInputChange = (nextLabor: number) => {
    setLaborCost(nextLabor);
  };

  // Submit invoice (Electrician)
  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeLabor = Number(laborCost) || 0;
    const safeParts = Number(partsCost) || 0;
    if (!isDirectBooking && safeLabor !== Number(defaultAmount) && !notes.trim()) {
      setError('Please enter a reason note explaining why the labor amount changed from the agreed quote.');
      return;
    }
    if (isDirectBooking && safeLabor + safeParts <= 0) {
      setError(
        language === 'bn'
          ? 'কাজ ও যন্ত্রাংশের মোট বিল ৳০-এর বেশি হতে হবে।'
          : 'Final invoice total must be greater than ৳0.'
      );
      return;
    }
    if (safeLabor < 0 || safeParts < 0) {
      setError(
        language === 'bn'
          ? 'শ্রম বা যন্ত্রাংশের খরচ ঋণাত্মক হতে পারবে না।'
          : 'Labor and parts costs cannot be negative.'
      );
      return;
    }

    setIsProcessing(true);
    setError(null);
    try {
      const parsedHours = parseFloat(hoursInput);
      const laborLabel =
        showHoursBilling && !Number.isNaN(parsedHours) && parsedHours > 0
          ? `Service work (${parsedHours} hr × ৳${effectiveHourlyRate.toLocaleString('en-US')}/hr)`
          : 'Labor & service fee';
      const autoItems = [
        ...(safeLabor > 0 ? [{ description: laborLabel, cost: safeLabor }] : []),
        ...(safeParts > 0 ? [{ description: 'Parts & materials', cost: safeParts }] : []),
      ];
      await invoiceService.createInvoice(bookingId, {
        laborCost: safeLabor,
        partsCost: safeParts,
        items: autoItems.length > 0 ? autoItems : [{ description: laborLabel, cost: safeLabor }],
        notes,
      });
      onSuccess();
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.response?.data?.detail ||
        'Failed to issue invoice.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  // Card Number space-formatter
  const handleCardNumberChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    const formatted = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
    setCardNumber(formatted);
  };

  // Expiry MM/YY formatter
  const handleExpiryChange = (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 4);
    if (clean.length >= 3) {
      setCardExpiry(`${clean.slice(0, 2)}/${clean.slice(2)}`);
    } else {
      setCardExpiry(clean);
    }
  };

  // Quick Demo Autofills
  const fillDemoMobile = () => {
    setMobileNumber('01799223344');
    const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
    setTrxId(`${mobileProvider.toUpperCase().slice(0, 3)}${randomSuffix}`);
  };

  const fillDemoCard = () => {
    setCardNumber('4242 4242 4242 4242');
    setCardHolder('SUMON MIAH');
    setCardExpiry('12/28');
    setCardCvv('789');
  };

  // Process Customer Payment
  const handlePay = async () => {
    if (!invoice) {
      setError(
        language === 'bn'
          ? 'প্রোভাইডার ইনভয়েস ইস্যু না করা পর্যন্ত পেমেন্ট করা যাবে না।'
          : 'Payment is only available after the service provider issues an invoice.'
      );
      return;
    }
    if (!canPay) {
      setError('Payment is only available after the specialist completes the job and issues an invoice.');
      return;
    }
    setIsProcessing(true);
    setError(null);

    let methodCode = 'COD';
    let payloadProvider = '';
    let payloadAccount = '';
    let payloadTxn = trxId;

    if (paymentCategory === 'MOBILE_BANKING') {
      if (mobileProvider === 'bKash') methodCode = 'BKASH';
      else if (mobileProvider === 'Nagad') methodCode = 'NAGAD';
      else if (mobileProvider === 'Rocket') methodCode = 'ROCKET';
      payloadProvider = mobileProvider;
      payloadAccount = mobileNumber || '01700000000';
    } else if (paymentCategory === 'CARD') {
      methodCode = 'CARD';
      const cleanDigits = cardNumber.replace(/\s+/g, '');
      const firstDigit = cleanDigits[0];
      const brand = firstDigit === '4' ? 'Visa' : firstDigit === '5' ? 'Mastercard' : firstDigit === '3' ? 'AMEX' : 'Debit/Credit Card';
      payloadProvider = brand;
      payloadAccount = cleanDigits.slice(-4) ? `•••• ${cleanDigits.slice(-4)}` : '•••• 4242';
    } else if (paymentCategory === 'COD') {
      methodCode = 'COD';
      payloadProvider = 'Cash';
      payloadAccount = 'Direct Cash Payment';
    }

    try {
      if (invoice && invoice.status === 'ISSUED') {
        try {
          await invoiceService.approveInvoice(invoice.id);
        } catch {
          // continue to payment
        }
      }

      if (paymentCategory === 'SSLCOMMERZ') {
        if (totalPayable > 0) {
          const session = await invoiceService.initSslCommerzPayment(bookingId);
          window.location.href = session.gatewayUrl;
          return;
        }
        methodCode = 'SSLCOMMERZ';
        payloadProvider = 'SSLCommerz (Zero Invoice)';
        payloadAccount = 'Gateway Bypass';
      }

      const res = await invoiceService.processPayment({
        bookingId,
        invoiceId: invoice?.id,
        amount: totalPayable,
        method: methodCode,
        provider: payloadProvider,
        accountNumber: payloadAccount,
        transactionId: payloadTxn || undefined,
        cardBrand: paymentCategory === 'CARD' ? payloadProvider : undefined,
        cardLast4: paymentCategory === 'CARD' ? cardNumber.replace(/\s+/g, '').slice(-4) || '4242' : undefined,
        cardHolder: paymentCategory === 'CARD' ? cardHolder || 'Cardholder' : undefined,
      });

      setReceiptData(res.receipt || {
        transactionId: `TXN-${methodCode}-${Date.now().toString().slice(-6)}`,
        bookingNumber: bookingId.slice(0, 8),
        amount: totalPayable,
        method: methodCode,
        methodDisplay: payloadProvider || methodCode,
        status: 'PAID',
        paidAt: new Date().toISOString(),
      });
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Payment processing failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const copyReceiptTrx = () => {
    if (receiptData?.transactionId) {
      navigator.clipboard.writeText(receiptData.transactionId);
      setCopiedTxn(true);
      setTimeout(() => setCopiedTxn(false), 2000);
    }
  };

  const completedPayment =
    payments.find((p) => p.status === 'COMPLETED') ||
    payments.find((p) => Boolean(p.transactionId)) ||
    null;

  const resolvePaymentMethodLabel = (p: typeof completedPayment) => {
    if (!p) return 'Paid Online / Verified';
    const metaDisplay = p.metadata?.methodDisplay || p.metadata?.channel || p.metadata?.provider;
    if (metaDisplay && p.method === 'SSLCOMMERZ' && !String(metaDisplay).toLowerCase().includes('sslcommerz')) {
      return `SSLCommerz (${metaDisplay})`;
    }
    if (metaDisplay) return String(metaDisplay);
    if (p.method === 'COD' || p.method === 'CASH') return 'Cash on Service';
    return p.method || 'Paid Online / Verified';
  };

  const handleDownloadPdf = () => {
    if (!receiptData) return;
    generatePaymentPdf({
      transactionId: receiptData.transactionId,
      invoiceNumber: invoice?.invoiceNumber,
      bookingNumber: bookingNumber || receiptData.bookingNumber,
      amount: receiptData.amount,
      currency: 'BDT',
      method: receiptData.method,
      methodDisplay: receiptData.methodDisplay || receiptData.method,
      customerName: invoice?.customer?.name,
      customerPhone: invoice?.customer?.phone,
      electricianName: providerDisplayName,
      serviceAddress,
      serviceDescription,
      paidAt: receiptData.paidAt,
      metadata: receiptData.metadata,
    });
  };

  const handleDownloadPaidInvoicePdf = () => {
    if (!invoice) return;
    const paidMethod = completedPayment?.method || 'ONLINE_PAYMENT';
    const paidMethodLabel = resolvePaymentMethodLabel(completedPayment);
    const paidTxnId =
      completedPayment?.transactionId ||
      `TXN-INV-${invoice.invoiceNumber.replace(/[^a-zA-Z0-9]/g, '')}`;
    const paidTimestamp =
      completedPayment?.metadata?.paidAt ||
      completedPayment?.acknowledgedAt ||
      invoice.approvedAt ||
      invoice.createdAt;
    generatePaymentPdf({
      transactionId: paidTxnId,
      invoiceNumber: invoice.invoiceNumber,
      bookingNumber: bookingNumber || undefined,
      amount: invoice.totalAmount,
      currency: 'BDT',
      method: paidMethod,
      methodDisplay: paidMethodLabel,
      customerName: invoice.customer?.name,
      customerPhone: invoice.customer?.phone,
      electricianName: providerDisplayName,
      serviceAddress,
      serviceDescription,
      paidAt: paidTimestamp,
      metadata: completedPayment?.metadata,
    });
  };

  const handleFinish = () => {
    onSuccess();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-4">
      <div className="relative my-auto w-full max-w-xl rounded-3xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-white/[0.08] shadow-2xl p-4 sm:p-6 animate-in fade-in zoom-in-95 text-slate-900 dark:text-slate-100 transition-colors">

        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {receiptData
                  ? (language === 'bn' ? 'পেমেন্ট নিশ্চিতকরণ' : 'Payment Confirmation')
                  : invoice
                    ? `${t('invoiceTitle')} #${invoice.invoiceNumber}`
                    : isElectrician
                      ? t('issueInvoiceTitle')
                      : t('invoiceTitle')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {receiptData || invoice?.status === 'PAID'
                  ? language === 'bn'
                    ? 'অফিসিয়াল পেমেন্ট রসিদ'
                    : 'Official payment receipt'
                  : isElectrician && !invoice
                    ? language === 'bn'
                      ? 'শ্রম, যন্ত্রাংশ ও ওয়ারেন্টি নোট লিখুন'
                      : 'Enter labor, parts & warranty notes'
                    : isElectrician && invoice
                      ? (language === 'bn' ? 'ইনভয়েস লক করা (শুধুমাত্র পাঠযোগ্য)' : 'Issued Invoice (Read-Only · Locked)')
                      : t('selectPaymentMethod')}
              </p>
            </div>
          </div>
          <button
            onClick={receiptData ? handleFinish : onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* RECEIPT VIEW (Shown after successful checkout) */}
        {receiptData ? (
          <div className="mt-5 space-y-5 animate-in fade-in zoom-in-95">
            <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-md">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                {receiptData.status === 'PENDING' || paymentCategory === 'COD'
                  ? (language === 'bn' ? 'ক্যাশ পেমেন্ট জমা হয়েছে' : 'Cash Payment Submitted')
                  : t('paymentCompleteTitle')}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
                {receiptData.status === 'PENDING' || paymentCategory === 'COD'
                  ? (language === 'bn'
                    ? 'স্পেশালিস্টকে নগদ অর্থ প্রদান করুন। স্পেশালিস্ট প্রাপ্তি নিশ্চিত করলে পেমেন্ট সম্পন্ন হবে।'
                    : 'Please pay cash directly to the specialist. Payment completes once the specialist acknowledges receipt.')
                  : t('paymentCompleteDesc')}
              </p>
            </div>

            {/* Receipt Summary Table */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5 text-xs">
              <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                <span>Transaction ID:</span>
                <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900 dark:text-white">
                  <span>{receiptData.transactionId}</span>
                  <button
                    onClick={copyReceiptTrx}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    title="Copy Transaction ID"
                  >
                    {copiedTxn ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                <span>Payment Method:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {receiptData.methodDisplay || receiptData.method}
                </span>
              </div>

              {receiptData.metadata?.accountNumber && (
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                  <span>Account / Card:</span>
                  <span className="font-mono text-slate-900 dark:text-white">
                    {receiptData.metadata.accountNumber}
                  </span>
                </div>
              )}

              {(receiptData.metadata?.autoPaidToProvider || Boolean(receiptData.metadata?.payoutDisbursedAt)) && (
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                  <span>{language === 'bn' ? 'প্রোভাইডার:' : 'Provider:'}</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400 text-right">
                    {receiptData.metadata.providerName || providerDisplayName}
                    {receiptData.metadata.providerPhone ? ` (${receiptData.metadata.providerPhone})` : ''}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                <span>Status:</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[11px] border border-emerald-500/20">
                  {(receiptData.metadata?.autoPaidToProvider || Boolean(receiptData.metadata?.payoutDisbursedAt))
                    ? 'PAID & AUTO-SENT'
                    : receiptData.status === 'PAID'
                      ? 'PAID & COMPLETED'
                      : receiptData.status}
                </span>
              </div>

              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center text-sm font-extrabold text-slate-900 dark:text-white">
                <span>Amount Paid:</span>
                <span className="text-emerald-600 dark:text-emerald-400 text-base">
                  ৳{Number(receiptData.amount).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="w-full sm:flex-1 py-3 px-4 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
              >
                <Download className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Download Payment Receipt (PDF)</span>
              </button>

              <button
                type="button"
                onClick={handleFinish}
                className="btn-primary w-full sm:w-auto sm:px-6 !py-3 font-bold justify-center text-xs"
              >
                <span>Done</span>
                <Check className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : invoice && invoice.status === 'PAID' ? (
          /* ALREADY PAID VIEW */
          <div className="mt-6 space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>This invoice has been successfully paid in full.</span>
            </div>

            {(() => {
              const subtotal = invoice.laborCost + invoice.partsCost + (invoice.tax || 0);
              const isLegacy = Boolean(invoice.isLegacy || (subtotal > 0 && invoice.totalAmount > subtotal + 0.5));
              const split = computeCommissionBreakdown(invoice.totalAmount, effectiveCommissionRate, invoice.partsCost);
              const commission = invoice.platformFee !== undefined && invoice.platformFee !== null ? Math.round(invoice.platformFee) : split.commissionAmount;
              const netPayout = invoice.netPayout !== undefined ? Math.round(invoice.netPayout) : Math.max(0, Math.round(invoice.totalAmount) - commission);

              return (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                  {isLegacy && (
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                        {language === 'bn' ? 'পূর্ববর্তী ফি মডেল' : 'Legacy fee model'}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {language === 'bn' ? 'পূর্বের ফি-অন-টপ ইনভয়েস' : 'Original paid amount preserved'}
                      </span>
                    </div>
                  )}
                  {bookingNumber && (
                    <div className="flex justify-between text-slate-700 dark:text-slate-300">
                      <span>{language === 'bn' ? 'বুকিং নম্বর:' : 'Booking Reference'}</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">#{bookingNumber}</span>
                    </div>
                  )}
                  {completedPayment && (
                    <>
                      <div className="flex justify-between text-slate-700 dark:text-slate-300">
                        <span>{language === 'bn' ? 'পেমেন্ট মাধ্যম:' : 'Payment Method'}</span>
                        <span className="font-semibold text-slate-900 dark:text-white">{resolvePaymentMethodLabel(completedPayment)}</span>
                      </div>
                      {completedPayment.transactionId && (
                        <div className="flex justify-between text-slate-700 dark:text-slate-300">
                          <span>Transaction ID</span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">{completedPayment.transactionId}</span>
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex justify-between text-slate-700 dark:text-slate-300">
                    <span>Labor & Service Cost</span>
                    <span className="font-semibold text-slate-900 dark:text-white">৳{invoice.laborCost.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between text-slate-700 dark:text-slate-300">
                    <span>Parts & Materials</span>
                    <span className="font-semibold text-slate-900 dark:text-white">৳{invoice.partsCost.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center text-sm font-bold text-slate-900 dark:text-white">
                    <span>{isElectrician ? (language === 'bn' ? 'গ্রাহক পরিশোধ করেছেন:' : 'Customer paid:') : (language === 'bn' ? 'মোট পরিশোধিত:' : 'Total Amount:')}</span>
                    <span className="text-emerald-600 dark:text-emerald-400 text-base">৳{invoice.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</span>
                  </div>
                  {isElectrician && (
                    <div className="pt-2 mt-1 border-t border-slate-200 dark:border-slate-700 space-y-1">
                      <div className="flex justify-between text-rose-600 dark:text-rose-400">
                        <span>
                          {isLegacy
                            ? (language === 'bn' ? 'পূর্ববর্তী প্ল্যাটফর্ম ফি:' : 'Legacy platform fee:')
                            : invoice.partsCost > 0
                              ? (language === 'bn' ? `প্ল্যাটফর্ম কমিশন (${commissionPctLabel}%, যন্ত্রাংশে কোনো ফি নেই):` : `Platform commission (${commissionPctLabel}%, no fee on parts):`)
                              : (language === 'bn' ? `প্ল্যাটফর্ম কমিশন (${commissionPctLabel}%):` : `Platform commission (${commissionPctLabel}%):`)}
                        </span>
                        <span className="font-semibold">−৳{commission.toLocaleString('en-US')}</span>
                      </div>
                      <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-400">
                        <span>{language === 'bn' ? 'আপনার নিট আয়:' : 'Your net earning:'}</span>
                        <span>৳{netPayout.toLocaleString('en-US')}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPaidInvoicePdf}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Download Payment PDF</span>
              </button>
              <button onClick={onClose} className="btn-secondary !py-2.5 px-5 text-xs font-semibold">
                Close
              </button>
            </div>
          </div>
        ) : !isElectrician ? (
          /* CUSTOMER PAYMENT FLOW: 3 CHOICES (MFS, CARD, COD) */
          <div className="mt-5 space-y-5">
            {/* Amount Banner */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block font-medium">{t('payableAmount')}</span>
                  <span className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                    ৳{totalPayable.toFixed(2)}
                  </span>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  VoltFix Guarantee
                </span>
              </div>

              {invoice && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.06] space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{language === 'bn' ? 'কাজের মজুরি / সার্ভিস চার্জ:' : 'Labor & Service Cost:'}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      ৳{Number(invoice.laborCost || 0).toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{language === 'bn' ? 'যন্ত্রাংশ / পার্টস খরচ:' : 'Parts & Materials:'}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      ৳{Number(invoice.partsCost || 0).toLocaleString('en-US')}
                    </span>
                  </div>
                  {invoice.notes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                      {invoice.notes}
                    </p>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>
                    {paymentCategory === 'COD'
                      ? language === 'bn'
                        ? `নগদ সরাসরি ${providerDisplayName}-কে দিন`
                        : `Cash handed directly to ${providerDisplayName}`
                      : language === 'bn'
                        ? `পেমেন্টের পর স্বয়ংক্রিয়ভাবে ${providerDisplayName}-এর অ্যাকাউন্টে পাঠানো হবে`
                        : `Auto-sent to ${providerDisplayName}${providerDisplayPhone ? ` (${providerDisplayPhone})` : ''}`}
                  </span>
                </span>
              </div>
            </div>

            {/* 4 Payment Method Tabs */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                {t('selectPaymentMethod')}
              </label>

              <div className="grid grid-cols-2 gap-2">
                {/* 1. SSLCommerz Gateway */}
                <button
                  type="button"
                  onClick={() => setPaymentCategory('SSLCOMMERZ')}
                  className={`p-3 rounded-2xl border text-center flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${paymentCategory === 'SSLCOMMERZ'
                    ? 'bg-sky-500/10 border-sky-500 text-sky-600 dark:text-sky-400 ring-2 ring-sky-500/20 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span className="text-xs font-bold leading-tight">SSLCommerz</span>
                  <span className="text-[10px] opacity-75">
                    {language === 'bn' ? 'অনলাইন পেমেন্ট গেটওয়ে' : 'Online Payment Gateway'}
                  </span>
                </button>

                {/* 2. Cash */}
                <button
                  type="button"
                  onClick={() => setPaymentCategory('COD')}
                  className={`p-3 rounded-2xl border text-center flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${paymentCategory === 'COD'
                    ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600 dark:text-emerald-400 ring-2 ring-emerald-500/20 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                >
                  <Banknote className="w-5 h-5" />
                  <span className="text-xs font-bold leading-tight">{language === 'bn' ? 'ক্যাশ (নগদ)' : 'Cash'}</span>
                  <span className="text-[10px] opacity-75">
                    {language === 'bn' ? 'সরাসরি নগদ পেমেন্ট' : 'Cash on Service'}
                  </span>
                </button>
              </div>
            </div>

            {paymentCategory === 'SSLCOMMERZ' && (
              <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/25 flex items-center gap-3 text-xs text-slate-700 dark:text-slate-200 animate-in fade-in duration-200">
                <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <p className="text-[11px] leading-relaxed">
                  {language === 'bn'
                    ? 'নিচের বাটনে ক্লিক করলে SSLCommerz চেকআউট পপ-আপ খুলবে, সেখানে মোবাইল ব্যাংকিং বা কার্ড বেছে পেমেন্ট করতে পারবেন।'
                    : 'Click Pay below to open the SSLCommerz checkout popup and choose Mobile Banking or Card.'}
                </p>
              </div>
            )}

            {/* TAB CONTENT 1: MOBILE BANKING (MFS) */}
            {paymentCategory === 'MOBILE_BANKING' && (
              <div className="space-y-4 animate-in fade-in duration-200 pt-1">
                {/* Provider Selector: bKash, Nagad, Rocket */}
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMobileProvider('bKash')}
                    className={`p-2.5 sm:p-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${mobileProvider === 'bKash'
                      ? 'bg-amber-500/10 border-amber-500 text-slate-900 dark:text-white ring-2 ring-amber-500/20 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                      }`}
                  >
                    <BkashLogo className="w-5 h-5 shrink-0" />
                    <span>bKash</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileProvider('Nagad')}
                    className={`p-2.5 sm:p-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${mobileProvider === 'Nagad'
                      ? 'bg-amber-500/10 border-amber-500 text-slate-900 dark:text-white ring-2 ring-amber-500/20 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                      }`}
                  >
                    <NagadLogo className="w-5 h-5 shrink-0" />
                    <span>Nagad</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileProvider('Rocket')}
                    className={`p-2.5 sm:p-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${mobileProvider === 'Rocket'
                      ? 'bg-amber-500/10 border-amber-500 text-slate-900 dark:text-white ring-2 ring-amber-500/20 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50'
                      }`}
                  >
                    <RocketLogo className="w-5 h-5 shrink-0" />
                    <span>Rocket</span>
                  </button>
                </div>

                {/* Account Number & TrxID Input */}
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {mobileProvider} Account Number
                      </label>
                      <button
                        type="button"
                        onClick={fillDemoMobile}
                        className="text-[10px] text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 font-semibold"
                      >
                        <Sparkles className="w-3 h-3" />
                        Autofill Demo
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="01XXXXXXXXX"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Transaction ID (TrxID)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 9K2J3L (or click Pay to simulate)"
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                      className="w-full rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT 2: CREDIT / DEBIT CARD */}
            {paymentCategory === 'CARD' && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 space-y-4 animate-in fade-in duration-200">
                {/* Virtual Card Graphic */}
                <div className="p-4 rounded-2xl bg-gradient-to-tr from-slate-900 via-blue-950 to-indigo-900 text-white shadow-md space-y-3 border border-white/10">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] uppercase font-bold tracking-widest text-slate-300">VoltFix Secure Card</span>
                    <span className="text-xs font-extrabold tracking-wider bg-white/10 px-2 py-0.5 rounded">
                      {cardNumber.startsWith('4') ? 'VISA' : cardNumber.startsWith('5') ? 'MASTERCARD' : 'CARD'}
                    </span>
                  </div>
                  <div className="py-1">
                    <span className="font-mono text-base tracking-widest block text-slate-100">
                      {cardNumber || '•••• •••• •••• 4242'}
                    </span>
                  </div>
                  <div className="flex justify-between items-end text-[10px] text-slate-300 uppercase">
                    <div>
                      <span className="text-[9px] text-slate-400 block">Card Holder</span>
                      <span className="font-semibold text-white">{cardHolder || 'SUMON MIAH'}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 block">Expires</span>
                      <span className="font-semibold text-white">{cardExpiry || 'MM/YY'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={fillDemoCard}
                    className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-semibold"
                  >
                    <Sparkles className="w-3 h-3" />
                    Fill Demo Card
                  </button>
                </div>

                {/* Card Fields */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Card Number
                    </label>
                    <input
                      type="text"
                      placeholder="1234 5678 9012 3456"
                      value={cardNumber}
                      onChange={(e) => handleCardNumberChange(e.target.value)}
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Cardholder Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. SUMON MIAH"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white uppercase focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="text"
                        placeholder="MM/YY"
                        value={cardExpiry}
                        onChange={(e) => handleExpiryChange(e.target.value)}
                        className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        CVV / CVC
                      </label>
                      <input
                        type="password"
                        maxLength={4}
                        placeholder="•••"
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))}
                        className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>256-Bit SSL Encrypted & PCI-DSS Level 1 Certified</span>
                </div>
              </div>
            )}

            {/* TAB CONTENT 3: CASH */}
            {paymentCategory === 'COD' && (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-3 animate-in fade-in duration-200">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    {language === 'bn' ? 'নগদ পেমেন্ট (ক্যাশ)' : 'Cash on Service'}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    {language === 'bn' ? (
                      <>
                        সরাসরি স্পেশালিস্টকে{' '}
                        <strong className="text-slate-900 dark:text-white">৳{totalPayable.toFixed(2)}</strong> নগদ দিন।
                      </>
                    ) : (
                      <>
                        Pay <strong className="text-slate-900 dark:text-white">৳{totalPayable.toFixed(2)}</strong> in cash directly to the specialist.
                      </>
                    )}
                  </p>
                </div>
              </div>
            )}

            {/* Pay Button */}
            {(!canPay || !invoice) && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {!invoice
                    ? language === 'bn'
                      ? 'প্রোভাইডার ইনভয়েস ইস্যু করলে পেমেন্ট বাটন সক্রিয় হবে।'
                      : 'Payment becomes clickable once the service provider issues an invoice.'
                    : language === 'bn'
                      ? 'প্রোভাইডার কাজ সম্পন্ন করলে পেমেন্ট বাটন সক্রিয় হবে।'
                      : 'Payment becomes clickable once the service provider completes the job.'}
                </span>
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              {onDispute && invoice && invoice.status !== 'PAID' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDispute();
                  }}
                  className="sm:w-auto px-4 py-3 rounded-xl border border-amber-400/50 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'বিল নিয়ে অভিযোগ' : 'Dispute Bill'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handlePay}
                disabled={isProcessing || !canPay || !invoice}
                className={`btn-primary !w-full !py-3.5 font-bold justify-center text-sm shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed ${paymentCategory === 'COD' ? '!bg-emerald-600 hover:!bg-emerald-500 !text-white' : ''
                  }`}
              >
                {isProcessing ? (
                  'Processing Transaction...'
                ) : paymentCategory === 'COD' ? (
                  `Confirm Cash (৳${totalPayable.toFixed(2)})`
                ) : paymentCategory === 'MOBILE_BANKING' ? (
                  `Pay ৳${totalPayable.toFixed(2)} with ${mobileProvider}`
                ) : (
                  paymentCategory === 'SSLCOMMERZ'
                    ? `Pay ৳${totalPayable.toFixed(2)} via SSLCommerz`
                    : `Pay ৳${totalPayable.toFixed(2)} via Card`
                )}
                <CheckCircle2 className="w-4 h-4 ml-1.5" />
              </button>
            </div>
          </div>
        ) : isElectrician && invoice ? (
          /* LOCKED READ-ONLY INVOICE VIEW FOR PROVIDER */
          (() => {
            const latestPaid = payments.find((p) => p.status === 'COMPLETED');
            const pendingCash = payments.find((p) => p.status === 'PENDING' && ['CASH', 'COD'].includes(p.method));
            const split = computeCommissionBreakdown(invoice.totalAmount, effectiveCommissionRate, invoice.partsCost);
            const commission = invoice.platformFee !== undefined && invoice.platformFee !== null ? Math.round(invoice.platformFee) : split.commissionAmount;
            const netPayout = invoice.netPayout !== undefined ? Math.round(invoice.netPayout) : Math.max(0, Math.round(invoice.totalAmount) - commission);

            return (
              <div className="mt-5 space-y-4">
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {language === 'bn' ? 'ইনভয়েস লকড (এডিট করা যাবে না)' : 'Invoice Locked (Read-Only)'}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${latestPaid
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : pendingCash
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}>
                    {latestPaid
                      ? (language === 'bn' ? 'পরিশোধিত' : 'Paid')
                      : pendingCash
                        ? (language === 'bn' ? 'ক্যাশ নিশ্চিতকরণ বাকি' : 'Cash Pending')
                        : (language === 'bn' ? 'অপরিশোধিত (Unpaid)' : 'Unpaid')}
                  </span>
                </div>

                {latestPaid && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">{language === 'bn' ? 'পেমেন্ট মাধ্যম:' : 'Payment Method:'}</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{latestPaid.metadata?.methodDisplay || latestPaid.method}</span>
                    </div>
                    {latestPaid.transactionId && (
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-300">TrxID:</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{latestPaid.transactionId}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-700 dark:text-slate-300">
                    <span>{language === 'bn' ? 'শ্রম / মজুরি' : 'Labor & Service Cost'}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">৳{Number(invoice.laborCost || 0).toLocaleString('en-US')}</span>
                  </div>
                  <div className="flex justify-between text-slate-700 dark:text-slate-300">
                    <span>{language === 'bn' ? 'যন্ত্রাংশ খরচ' : 'Parts & Materials'}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">৳{Number(invoice.partsCost || 0).toLocaleString('en-US')}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between text-sm font-bold text-slate-900 dark:text-white">
                    <span>{language === 'bn' ? 'ইনভয়েস মোট:' : 'Invoice Total:'}</span>
                    <span>৳{Number(invoice.totalAmount || 0).toLocaleString('en-US')}</span>
                  </div>
                  <div className="flex justify-between text-rose-600 dark:text-rose-400">
                    <span>{language === 'bn' ? `প্ল্যাটফর্ম কমিশন (${commissionPctLabel}%):` : `Platform commission (${commissionPctLabel}%):`}</span>
                    <span className="font-semibold">−৳{commission.toLocaleString('en-US')}</span>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-400">
                    <span>{language === 'bn' ? 'আপনার নিট আয়:' : 'Your net earning:'}</span>
                    <span>৳{netPayout.toLocaleString('en-US')}</span>
                  </div>
                  {invoice.notes && (
                    <p className="pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400">
                      {invoice.notes}
                    </p>
                  )}
                </div>

                <div className="flex justify-end">
                  <button type="button" onClick={onClose} className="btn-secondary !py-2 px-5 text-xs font-semibold">
                    {language === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  </button>
                </div>
              </div>
            );
          })()
        ) : (
          /* SERVICE PROVIDER INVOICE CREATION VIEW */
          <form onSubmit={handleCreateInvoice} className="mt-4 space-y-3">
            {showHoursBilling && (
              <div className="px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-500/[0.07] border border-amber-500/25 flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {language === 'bn' ? 'কাজের ঘণ্টা / বিল' : 'Hours & Work Billing'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-semibold tabular-nums">
                    ৳{effectiveHourlyRate.toLocaleString('en-US')}/hr
                  </span>
                </div>
                <label className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {language === 'bn' ? 'ঘণ্টা:' : 'Hours:'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={240}
                    step="any"
                    aria-label="Hours Worked"
                    value={hoursInput}
                    onChange={(e) => handleHoursChange(e.target.value)}
                    className="w-20 rounded-lg bg-white dark:bg-slate-900 border border-amber-500/40 px-2.5 py-1 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 tabular-nums text-center"
                  />
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Labor Cost (৳)
                </label>
                <input
                  type="number"
                  min={0}
                  max={MAX_SERVICE_AMOUNT}
                  step="0.01"
                  value={laborCost}
                  onChange={(e) => handleLaborInputChange(handleBoundedNumberChange(e, { min: 0, max: MAX_SERVICE_AMOUNT }))}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Parts Cost (৳)
                </label>
                <input
                  type="number"
                  min={0}
                  max={MAX_SERVICE_AMOUNT}
                  step="0.01"
                  value={partsCost}
                  onChange={(e) => setPartsCost(handleBoundedNumberChange(e, { min: 0, max: MAX_SERVICE_AMOUNT }))}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Warranty & Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            {(() => {
              const split = computeCommissionBreakdown(laborCost + partsCost, effectiveCommissionRate, partsCost);
              return (
                <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 dark:text-slate-400">
                      {language === 'bn' ? 'গ্রাহকের মোট বিল:' : 'Customer pays:'}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white text-sm">
                      ৳{split.grossAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 dark:text-slate-400">
                      {Number(partsCost) > 0
                        ? (language === 'bn' ? `প্ল্যাটফর্ম কমিশন (${commissionPctLabel}%, যন্ত্রাংশে ফি নেই):` : `Platform commission (${commissionPctLabel}%, no fee on parts):`)
                        : (language === 'bn' ? `প্ল্যাটফর্ম কমিশন (${commissionPctLabel}%):` : `Platform commission (${commissionPctLabel}%):`)}
                    </span>
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      −৳{split.commissionAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-700">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {language === 'bn' ? 'নিট আয় (পেমেন্টের পর):' : 'Net earning (after payment):'}
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                      ৳{split.netPayout.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isProcessing}
                className="btn-primary !py-2.5 !px-6"
              >
                {isProcessing ? 'Generating...' : 'Issue Invoice to Customer'}
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
