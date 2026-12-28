import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BookedSlot, ElectricianProfile, Service } from '../../types';
import { bookingService } from '../../services/booking.service';
import { electricianService } from '../../services/electrician.service';
import { getBdDateInputValue, getBdDisplayDateValue, toBdIsoString, validateDdMmYyyy } from '../../utils/dateTime';
import { resolveAreaCoordsFromText, BD_AREA_OPTIONS } from '../../utils/publicAreaCoords';
import { calculateDistanceKm } from '../../utils/distance';
import { LocationPickerMap } from '../maps/LocationPickerMap';
import { useLanguage } from '../../contexts/LanguageContext';
import { useAuth } from '../../contexts/AuthContext';
import { UserAvatar } from '../common/UserAvatar';
import {
  X,
  CheckCircle2,
  Check,
  AlertTriangle,
  Clock,
  MapPin,
  Calendar,
  ArrowRight,
  ArrowLeft,
  Lock,
  Building,
  Phone,
  Camera,
  Trash2,
  Wrench,
} from 'lucide-react';

const BD_PHONE_REGEX = /^(\+?88)?01[3-9]\d{8}$/;

const bookingFormSchema = z.object({
  serviceId: z.string().optional(),
  problemDescription: z.string().min(10, 'Please provide a description (at least 10 characters)'),
  isEmergency: z.boolean().default(false),
  addressStreet: z.string().min(3, 'Street address is required'),
  addressCity: z.string().min(2, 'City is required'),
  customerPhone: z
    .string()
    .trim()
    .regex(BD_PHONE_REGEX, 'Enter a valid 11-digit number (01XXXXXXXXX)'),
  scheduledDate: z
    .string()
    .min(1, 'Date is required')
    .refine((val) => validateDdMmYyyy(val).valid, {
      message: 'Enter a valid future date in dd/mm/yyyy format',
    }),
  scheduledTime: z.string().min(1, 'Time is required'),
  addressLat: z.number().default(23.8103),
  addressLng: z.number().default(90.4125),
});

type BookingFormValues = z.infer<typeof bookingFormSchema>;

interface BookingWizardModalProps {
  electrician: ElectricianProfile;
  initialService?: Service;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (bookingId: string) => void;
}

const QUICK_PROBLEM_TAGS = [
  '⚡ Circuit Breaker Tripping',
  '💡 Switch Sparking',
  '🔌 Wall Socket Dead',
  '🚰 Water Pump Malfunction',
  '❄️ AC Wiring Issue',
  '🔍 General Wiring Check',
];

export const BookingWizardModal: React.FC<BookingWizardModalProps> = ({
  electrician,
  initialService,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { user } = useAuth();
  const [step, setStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [bookedSlots, setBookedSlots] = useState<BookedSlot[]>(electrician.bookedSlots || []);
  const [problemPhotos, setProblemPhotos] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [savedAddresses, setSavedAddresses] = useState<Array<{ id: string; label: string; street: string; city: string; isDefault?: boolean }>>([]);
  const [pinManuallyMoved, setPinManuallyMoved] = useState<boolean>(false);
  const { t, language } = useLanguage();
  const isBn = language === 'bn';

  useEffect(() => {
    if (!isOpen || !electrician?.id) return;
    setBookedSlots(electrician.bookedSlots || []);
    electricianService
      .getBookedSlots?.(electrician.id)
      ?.then((slots) => {
        if (Array.isArray(slots)) setBookedSlots(slots);
      })
      .catch(() => { });
  }, [isOpen, electrician?.id, electrician?.bookedSlots]);

  useEffect(() => {
    if (!isOpen || !user?.id) return;
    let appliedSaved = false;
    try {
      const raw = localStorage.getItem(`voltfix_saved_addresses_${user.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSavedAddresses(parsed);
          const def = parsed.find((a) => a.isDefault) || parsed[0];
          if (def) {
            if (def.street && !watch('addressStreet')) {
              setValue('addressStreet', def.street, { shouldValidate: true });
              appliedSaved = true;
            }
            if (def.city && !watch('addressCity')) {
              setValue('addressCity', def.city, { shouldValidate: true });
              appliedSaved = true;
            }
            const areaCoords = resolveAreaCoordsFromText(`${def.street || ''} ${def.city || ''}`);
            if (areaCoords) {
              setValue('addressLat', areaCoords[0]);
              setValue('addressLng', areaCoords[1]);
            }
          }
        }
      }
    } catch {
      // ignore invalid storage
    }
    if (!appliedSaved) {
      const profileStreet = (user as any)?.addressStreet;
      const profileCity = (user as any)?.addressCity;
      if (profileStreet && !watch('addressStreet')) {
        setValue('addressStreet', profileStreet, { shouldValidate: true });
      }
      if (profileCity && !watch('addressCity')) {
        setValue('addressCity', profileCity, { shouldValidate: true });
      }
      if (profileStreet || profileCity) {
        const areaCoords = resolveAreaCoordsFromText(`${profileStreet || ''} ${profileCity || ''}`);
        if (areaCoords) {
          setValue('addressLat', areaCoords[0]);
          setValue('addressLng', areaCoords[1]);
        }
      }
    }
  }, [isOpen, user?.id]);

  const defaultDateStr = getBdDateInputValue(0);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    trigger,
    formState: { errors },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: {
      serviceId: initialService?.id || '',
      isEmergency: false,
      problemDescription: '',
      addressStreet: '',
      addressCity: '',
      customerPhone: user?.phone || '',
      scheduledDate: getBdDisplayDateValue(0),
      scheduledTime: '',
      addressLat: electrician.latitude || 23.8103,
      addressLng: electrician.longitude || 90.4125,
    },
  });

  if (!isOpen) return null;

  const selectedServiceId = watch('serviceId');
  const isEmergency = watch('isEmergency');
  const problemDescription = watch('problemDescription') || '';
  const scheduledDate = watch('scheduledDate');
  const scheduledTime = watch('scheduledTime');
  const addressStreet = watch('addressStreet');
  const addressCity = watch('addressCity');
  const addressLat = watch('addressLat');
  const addressLng = watch('addressLng');

  // Auto-sync map pin to typed street/city area unless the user explicitly dragged/pinned a spot
  useEffect(() => {
    if (!isOpen || pinManuallyMoved) return;
    const matched = resolveAreaCoordsFromText(`${addressCity || ''} ${addressStreet || ''}`);
    if (matched) {
      setValue('addressLat', matched[0]);
      setValue('addressLng', matched[1]);
    }
  }, [isOpen, addressCity, addressStreet, pinManuallyMoved, setValue]);

  const matchedAreaCoords = useMemo(
    () => resolveAreaCoordsFromText(`${addressCity || ''} ${addressStreet || ''}`),
    [addressCity, addressStreet]
  );
  const pinAreaMismatchKm = useMemo(() => {
    if (!matchedAreaCoords) return 0;
    return calculateDistanceKm(matchedAreaCoords[0], matchedAreaCoords[1], addressLat, addressLng);
  }, [matchedAreaCoords, addressLat, addressLng]);

  const selectedService = electrician.services?.find((s) => s.id === selectedServiceId);
  const basePrice = selectedService?.basePrice || electrician.hourlyRate || 200;
  const durationMin = Math.max(30, Number(selectedService?.estimatedDurationMin || 60));

  const parsedSelectedDate = useMemo(() => validateDdMmYyyy(scheduledDate || ''), [scheduledDate]);
  const slotsForSelectedDate = useMemo(() => {
    if (!parsedSelectedDate.valid || !parsedSelectedDate.iso) return [];
    return bookedSlots.filter((s) => s.date === parsedSelectedDate.iso);
  }, [bookedSlots, parsedSelectedDate]);

  const scheduleConflict = useMemo(() => {
    if (!parsedSelectedDate.valid || !scheduledTime || bookedSlots.length === 0) return null;
    try {
      const startIso = toBdIsoString(scheduledDate, scheduledTime);
      const startMs = Date.parse(startIso);
      if (Number.isNaN(startMs)) return null;
      const endMs = startMs + (durationMin + 30) * 60_000;
      return (
        bookedSlots.find((s) => {
          const sMs = Date.parse(s.start);
          const eMs = Date.parse(s.end);
          return !Number.isNaN(sMs) && !Number.isNaN(eMs) && sMs < endMs && eMs > startMs;
        }) || null
      );
    } catch {
      return null;
    }
  }, [bookedSlots, parsedSelectedDate, scheduledDate, scheduledTime, durationMin]);

  const handleNextFromStep2 = async () => {
    const valid = await trigger('problemDescription');
    if (valid) setStep(3);
  };

  const handleNextFromStep3 = async () => {
    const valid = await trigger(['addressStreet', 'addressCity', 'customerPhone']);
    if (valid) setStep(4);
  };

  const handleAddQuickTag = (tag: string) => {
    const current = watch('problemDescription') || '';
    if (!current.trim()) {
      setValue('problemDescription', tag, { shouldValidate: true });
    } else if (!current.includes(tag)) {
      setValue('problemDescription', `${current.trim()}, ${tag}`, { shouldValidate: true });
    }
  };

  const onSubmit = async (values: BookingFormValues) => {
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const token = sessionStorage.getItem('voltfix_token') || localStorage.getItem('voltfix_token');
      if (!user || !token) {
        setSubmitError('Please sign in before submitting a booking.');
        setIsSubmitting(false);
        return;
      }

      const scheduledAt = toBdIsoString(values.scheduledDate, values.scheduledTime);

      const booking = await bookingService.createDirectBooking({
        electricianId: electrician.id,
        serviceId: values.serviceId || undefined,
        problemDescription: values.problemDescription,
        scheduledAt,
        estimatedDurationMin: selectedService?.estimatedDurationMin || 60,
        isEmergency: values.isEmergency,
        addressStreet: values.addressStreet,
        addressCity: values.addressCity,
        addressLat: values.addressLat,
        addressLng: values.addressLng,
        customerPhone: values.customerPhone,
      });

      if (problemPhotos.length > 0 && bookingService.uploadBookingPhotos) {
        try {
          await bookingService.uploadBookingPhotos(booking.id, problemPhotos);
        } catch {
          // Non-fatal if photo attachment fails
        }
      }

      onSuccess(booking.id);
    } catch (err: any) {
      console.error('Booking submission failed:', err);
      const errorMsg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        'Failed to submit booking. Please try again.';
      setSubmitError(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepLabels = ['Service', 'Problem', 'Location', 'Confirm'];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-5">
      <div className="relative my-auto w-full max-w-xl max-h-[92dvh] flex flex-col rounded-3xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-white/[0.08] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-slate-900 dark:text-slate-100">

        {/* Simple & Clean Header: Worker Name Only */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/50 dark:bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <UserAvatar
              name={electrician.user?.name}
              avatarUrl={electrician.user?.avatarUrl}
              className="w-10 h-10 rounded-xl text-xs font-bold"
            />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                {electrician.user?.name || 'Specialist'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {electrician.city || 'Dhaka'} • ৳{electrician.hourlyRate}/hr
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean, Concise Step Indicator */}
        <div className="px-6 py-3.5 border-b border-slate-100 dark:border-white/[0.06]">
          <div className="relative flex items-center justify-between">
            {/* Background Line */}
            <div className="absolute top-3.5 left-6 right-6 h-0.5 bg-slate-200 dark:bg-slate-800 -z-0" />
            {/* Active Line Fill */}
            <div
              className="absolute top-3.5 left-6 h-0.5 bg-amber-500 transition-all duration-300 -z-0"
              style={{
                width: step === 1 ? '0%' : step === 2 ? '33%' : step === 3 ? '66%' : '90%',
              }}
            />

            {stepLabels.map((label, idx) => {
              const num = idx + 1;
              const isCompleted = step > num;
              const isActive = step === num;

              return (
                <div
                  key={num}
                  className="relative z-10 flex flex-col items-center cursor-pointer"
                  onClick={() => {
                    if (num < step) setStep(num);
                  }}
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${isCompleted
                      ? 'bg-emerald-500 text-white'
                      : isActive
                        ? 'bg-amber-500 text-slate-950 ring-4 ring-amber-500/20'
                        : 'bg-white dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700'
                      }`}
                  >
                    {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : num}
                  </div>
                  <span
                    className={`text-[11px] font-medium mt-1 transition-colors ${isActive
                      ? 'text-amber-600 dark:text-amber-400 font-semibold'
                      : isCompleted
                        ? 'text-slate-700 dark:text-slate-300'
                        : 'text-slate-400'
                      }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Form Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">
          {submitError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {!user && (
            <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Sign in required to book this specialist.</span>
              </div>
              <Link
                to={`/login?redirect=${encodeURIComponent(`/service-providers/${electrician.id}?openBooking=true`)}`}
                className="btn-primary !py-1 !px-3 !text-xs shrink-0"
              >
                Sign In
              </Link>
            </div>
          )}

          <form id="booking-wizard-form" onSubmit={handleSubmit(onSubmit)}>
            {/* STEP 1: Service Selection & Urgency */}
            {step === 1 && (
              <div className="space-y-3 animate-in fade-in py-1">
                {Array.isArray(electrician.services) && electrician.services.length > 0 && (
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isBn ? 'সেবা নির্বাচন করুন' : 'Select Service'}
                    </label>
                    <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-1">
                      <button
                        type="button"
                        onClick={() => setValue('serviceId', '')}
                        className={`p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${!selectedServiceId
                          ? 'bg-amber-500/10 border-amber-500 text-slate-900 dark:text-white'
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300'
                          }`}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold block">
                            {isBn ? 'সাধারণ পরিদর্শন / ঘণ্টাভিত্তিক কাজ' : 'General Inspection / Hourly Visit'}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isBn ? 'কাজের সময় অনুযায়ী চূড়ান্ত বিল' : 'Hourly rate — final bill calculated after work'}
                          </span>
                        </div>
                        <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400 shrink-0 tabular-nums">
                          ৳{electrician.hourlyRate || 200}/hr
                        </span>
                      </button>

                      {electrician.services.filter((s) => s.isActive !== false).map((srv) => (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => setValue('serviceId', srv.id)}
                          className={`p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${selectedServiceId === srv.id
                            ? 'bg-amber-500/10 border-amber-500 text-slate-900 dark:text-white'
                            : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300'
                            }`}
                        >
                          <div className="min-w-0">
                            <span className="text-xs font-bold block flex items-center gap-1.5">
                              <Wrench className="w-3 h-3 text-amber-500 shrink-0" />
                              <span className="truncate">{srv.title}</span>
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {srv.estimatedDurationMin ? `~${srv.estimatedDurationMin} min` : '60 min'} · {srv.pricingType}
                            </span>
                          </div>
                          <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                            ৳{Number(srv.basePrice || 0).toLocaleString('en-US')}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Emergency: Just text and one button */}
                <div
                  onClick={() => setValue('isEmergency', !isEmergency)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${isEmergency
                    ? 'bg-rose-500/[0.08] border-rose-500/50'
                    : 'bg-slate-50 dark:bg-slate-800/30 border-slate-200 dark:border-white/[0.08] hover:border-slate-300'
                    }`}
                >
                  <div>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white block">
                      Emergency
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn
                        ? `ভিজিটিং / বেস রেট: ৳${basePrice}`
                        : `Visiting / Base Estimate: ৳${basePrice}`}
                    </span>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isEmergency}
                    onClick={(e) => {
                      e.stopPropagation();
                      setValue('isEmergency', !isEmergency);
                    }}
                    className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer shrink-0 focus:outline-none ${isEmergency ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform duration-200 ${isEmergency ? 'translate-x-5' : 'translate-x-0'
                        }`}
                    />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Problem Description & Optional Photos */}
            {step === 2 && (
              <div className="space-y-3.5 animate-in fade-in">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    What seems to be the problem? <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {QUICK_PROBLEM_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleAddQuickTag(tag)}
                        className="px-2 py-0.5 rounded-lg text-[11px] bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/[0.08] transition-colors"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                  <textarea
                    {...register('problemDescription')}
                    rows={3}
                    placeholder="Briefly describe the electrical issue or symptoms..."
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-500 resize-none"
                  />
                  {errors.problemDescription && (
                    <p className="text-rose-500 text-xs mt-1">{errors.problemDescription.message}</p>
                  )}
                  <div className="text-right text-[10px] text-slate-400 mt-0.5">
                    {problemDescription.length}/500 chars (min 10)
                  </div>
                </div>

                {/* Problem Photos (1–3 optional) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-amber-500" />
                      <span>{isBn ? 'সমস্যার ছবি যুক্ত করুন (১–৩টি, ঐচ্ছিক)' : 'Problem Photos (1–3 optional)'}</span>
                    </label>
                    <span className="text-[10px] text-slate-400">{problemPhotos.length}/3</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {photoPreviews.map((src, idx) => (
                      <div key={src} className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                        <img src={src} alt={`Issue ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => {
                            setProblemPhotos((prev) => prev.filter((_, i) => i !== idx));
                            setPhotoPreviews((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="absolute top-0.5 right-0.5 p-0.5 rounded bg-slate-900/80 text-white hover:bg-rose-600 cursor-pointer"
                          aria-label="Remove photo"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    {problemPhotos.length < 3 && (
                      <label className="w-16 h-16 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-[10px] text-slate-500 hover:border-amber-500 hover:text-amber-600 cursor-pointer">
                        <Camera className="w-4 h-4 mb-0.5" />
                        <span>{isBn ? 'যোগ' : 'Add'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const incoming = Array.from(e.target.files || []).slice(0, 3 - problemPhotos.length);
                            if (incoming.length === 0) return;
                            setProblemPhotos((prev) => [...prev, ...incoming].slice(0, 3));
                            setPhotoPreviews((prev) => [
                              ...prev,
                              ...incoming.map((f) => URL.createObjectURL(f)),
                            ].slice(0, 3));
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: Location & Phone */}
            {step === 3 && (
              <div className="space-y-3 animate-in fade-in">
                {savedAddresses.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {isBn ? 'সংরক্ষিত ঠিকানা:' : 'Saved:'}
                    </span>
                    {savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setValue('addressStreet', addr.street, { shouldValidate: true });
                          setValue('addressCity', addr.city || 'Dhaka', { shouldValidate: true });
                          setPinManuallyMoved(false);
                          const coords = resolveAreaCoordsFromText(`${addr.street} ${addr.city}`);
                          if (coords) {
                            setValue('addressLat', coords[0]);
                            setValue('addressLng', coords[1]);
                          }
                        }}
                        className="px-2 py-0.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-[11px] font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
                      >
                        {addr.label}: {addr.street}
                      </button>
                    ))}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-500" />
                    Street Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    {...register('addressStreet')}
                    placeholder="e.g. House 12, Road 4, Sector 7"
                    className="input-base w-full"
                  />
                  {errors.addressStreet && (
                    <p className="text-rose-500 text-xs mt-1">{errors.addressStreet.message}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Building className="w-3.5 h-3.5 text-slate-400" />
                        City / Area <span className="text-rose-500">*</span>
                      </label>
                      <select
                        aria-label="Quick Thana or Area"
                        value=""
                        onChange={(e) => {
                          const area = BD_AREA_OPTIONS.find((a) => a.label === e.target.value);
                          if (!area) return;
                          setValue('addressCity', `${area.label}, ${area.district}`, { shouldValidate: true });
                          setPinManuallyMoved(false);
                          setValue('addressLat', area.coords[0]);
                          setValue('addressLng', area.coords[1]);
                        }}
                        className="text-[10px] rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-slate-700 dark:text-slate-200"
                      >
                        <option value="">{isBn ? 'এলাকা বাছুন' : 'Area preset...'}</option>
                        {BD_AREA_OPTIONS.map((a) => (
                          <option key={a.label} value={a.label}>{a.label} ({a.district})</option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      {...register('addressCity')}
                      placeholder="e.g. Mirpur 10, Dhaka"
                      className="input-base w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      Phone Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      {...register('customerPhone')}
                      placeholder="01XXXXXXXXX"
                      className="input-base w-full"
                    />
                    {errors.customerPhone && (
                      <p className="text-rose-500 text-xs mt-1">{errors.customerPhone.message}</p>
                    )}
                  </div>
                </div>

                {pinAreaMismatchKm > 2.5 && matchedAreaCoords && (
                  <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                    <span>
                      {isBn
                        ? `ম্যাপ পিনটি আপনার লেখা এলাকা (${addressCity || addressStreet}) থেকে ${pinAreaMismatchKm.toFixed(1)} কিমি দূরে।`
                        : `Map pin is ${pinAreaMismatchKm.toFixed(1)} km away from your typed area.`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPinManuallyMoved(false);
                        setValue('addressLat', matchedAreaCoords[0]);
                        setValue('addressLng', matchedAreaCoords[1]);
                      }}
                      className="px-2 py-0.5 rounded-lg bg-amber-500 text-slate-950 font-bold shrink-0 cursor-pointer"
                    >
                      {isBn ? 'এলাকায় আনুন' : 'Sync Pin'}
                    </button>
                  </div>
                )}

                {/* Pin Location Map */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden">
                  <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400 flex items-center justify-between">
                    <span>Pin Location on Map</span>
                    <span className="text-slate-400 text-[10px]">Drag marker to entrance</span>
                  </div>
                  <LocationPickerMap
                    lat={watch('addressLat')}
                    lng={watch('addressLng')}
                    onChange={(newLat, newLng) => {
                      setPinManuallyMoved(true);
                      setValue('addressLat', newLat, { shouldValidate: true });
                      setValue('addressLng', newLng, { shouldValidate: true });
                    }}
                    onAddressResolved={({ street, city }) => {
                      if (street) {
                        setValue('addressStreet', street, { shouldValidate: true, shouldDirty: true });
                      }
                      if (city) {
                        setValue('addressCity', city, { shouldValidate: true, shouldDirty: true });
                      }
                    }}
                    height="200px"
                  />
                </div>
              </div>
            )}

            {/* STEP 4: Review & Confirm */}
            {step === 4 && (
              <div className="space-y-4 animate-in fade-in">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-500" />
                      Date
                    </label>
                    <input
                      type="text"
                      placeholder="dd/mm/yyyy"
                      maxLength={10}
                      {...register('scheduledDate')}
                      className="input-base w-full"
                    />
                    {errors.scheduledDate && (
                      <p className="text-[11px] text-rose-500 mt-1">{errors.scheduledDate.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                      {isBn ? 'সময় স্লট নির্বাচন করুন' : 'Time Slot'}
                    </label>
                    <input
                      type="time"
                      {...register('scheduledTime')}
                      className="input-base w-full"
                    />
                    {errors.scheduledTime && (
                      <p className="text-[11px] text-rose-500 mt-1">{errors.scheduledTime.message}</p>
                    )}
                  </div>
                </div>

                {/* Quick Interactive Time Slot Picker */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                    {isBn ? 'দ্রুত স্লট বাছাই করুন:' : 'Pick an available time slot:'}
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {[
                      { val: '09:00', label: '09:00 AM' },
                      { val: '10:00', label: '10:00 AM' },
                      { val: '11:00', label: '11:00 AM' },
                      { val: '12:00', label: '12:00 PM' },
                      { val: '14:00', label: '02:00 PM' },
                      { val: '15:00', label: '03:00 PM' },
                      { val: '16:00', label: '04:00 PM' },
                      { val: '18:00', label: '06:00 PM' },
                      { val: '20:00', label: '08:00 PM' },
                    ].map((slot) => {
                      const isBooked = parsedSelectedDate.valid && slotsForSelectedDate.some((s) => {
                        try {
                          const slotStart = Date.parse(toBdIsoString(scheduledDate, slot.val));
                          const sStart = Date.parse(s.start);
                          const sEnd = Date.parse(s.end);
                          return slotStart >= sStart && slotStart < sEnd;
                        } catch {
                          return false;
                        }
                      });
                      const isSelected = scheduledTime === slot.val;
                      return (
                        <button
                          key={slot.val}
                          type="button"
                          disabled={isBooked}
                          onClick={() => setValue('scheduledTime', slot.val, { shouldValidate: true })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${isBooked
                            ? 'bg-slate-100 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-400 line-through cursor-not-allowed'
                            : isSelected
                              ? 'bg-amber-500 border-amber-500 text-slate-950 font-bold cursor-pointer'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400 cursor-pointer'
                            }`}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {slotsForSelectedDate.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-1.5">
                    <p className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        {isBn
                          ? `${scheduledDate} তারিখে প্রোভাইডারের আগে থেকে বুক করা সময়:`
                          : `Already scheduled on ${scheduledDate}:`}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {slotsForSelectedDate.map((s) => (
                        <span
                          key={s.start}
                          className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/80 border border-amber-500/30 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300"
                        >
                          {s.timeRange}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {scheduleConflict && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>
                      {isBn
                        ? `এই সময়ে প্রোভাইডার ব্যস্ত আছেন (${scheduleConflict.displayDate}, ${scheduleConflict.timeRange})। অনুগ্রহ করে অন্য সময় বা অন্য প্রোভাইডার বেছে নিন।`
                        : `Specialist unavailable at this time — already has a confirmed schedule on ${scheduleConflict.displayDate} (${scheduleConflict.timeRange}). Please choose another time or specialist.`}
                    </span>
                  </div>
                )}

                {/* Concise Summary Box */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-white/[0.08] space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Specialist:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {electrician.user?.name}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Service:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {selectedService?.title || t('generalDiagnostic')}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Problem:</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right line-clamp-2">
                      {problemDescription || '-'}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Schedule:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {scheduledDate} {scheduledTime ? `at ${scheduledTime}` : (isBn ? '(সময় বাছাই করুন)' : '(select a time slot)')}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Phone:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {watch('customerPhone') || '-'}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Location:</span>
                    <span className="font-semibold text-slate-900 dark:text-white line-clamp-1">
                      {addressStreet}, {addressCity}
                    </span>
                  </div>

                  <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-white/[0.06]">
                    <span className="text-slate-500 dark:text-slate-400">Base Rate:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      ৳{basePrice} {isEmergency ? '(Urgent Dispatch)' : ''}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 border-t border-slate-100 dark:border-white/[0.06] bg-slate-50/50 dark:bg-white/[0.02] flex items-center justify-between">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                disabled={isSubmitting}
                className="btn-secondary !py-1.5 !px-3 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="btn-secondary !py-1.5 !px-3 text-xs text-slate-500"
              >
                <span>Cancel</span>
              </button>
            )}
          </div>

          <span className="text-xs text-slate-400 font-medium">
            Step {step} of 4
          </span>

          <div>
            {step === 1 && (
              <button
                type="button"
                onClick={() => setStep(2)}
                className="btn-primary !py-1.5 !px-4 text-xs font-bold"
              >
                <span>Next Step</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-950" />
              </button>
            )}

            {step === 2 && (
              <button
                type="button"
                onClick={handleNextFromStep2}
                className="btn-primary !py-1.5 !px-4 text-xs font-bold"
              >
                <span>Next Step</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-950" />
              </button>
            )}

            {step === 3 && (
              <button
                type="button"
                onClick={handleNextFromStep3}
                className="btn-primary !py-1.5 !px-4 text-xs font-bold"
              >
                <span>Next Step</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-950" />
              </button>
            )}

            {step === 4 && (
              <button
                type="button"
                onClick={() => {
                  const form = document.getElementById('booking-wizard-form') as HTMLFormElement;
                  if (form) form.requestSubmit();
                }}
                disabled={isSubmitting || !scheduledTime || !parsedSelectedDate.valid || Boolean(scheduleConflict)}
                className="btn-primary !py-2 !px-5 text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <span>Submitting...</span>
                ) : (
                  <>
                    <span>Confirm Booking</span>
                    <CheckCircle2 className="w-4 h-4 text-slate-950" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
