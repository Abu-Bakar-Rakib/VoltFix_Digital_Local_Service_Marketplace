import React, { useEffect, useState } from 'react';
import { StarRating } from '../common/StarRating';
import { reviewService } from '../../services/review.service';
import { useLanguage } from '../../contexts/LanguageContext';
import { X, CheckCircle2, AlertTriangle, MessageSquareQuote } from 'lucide-react';

interface ReviewModalProps {
  bookingId: string;
  electricianName: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  bookingId,
  electricianName,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { t } = useLanguage();
  const [rating, setRating] = useState<number>(0);
  const [comment, setComment] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRating(0);
    setComment('');
    setError(null);
    setIsSubmitting(false);
  }, [isOpen, bookingId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setError(t('selectRatingError'));
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await reviewService.createReview({
        bookingId,
        rating,
        comment: comment.trim(),
      });
      onSuccess();
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message ||
        err.message ||
        t('reviewSubmitFailed')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const getRatingFeedback = (val: number) => {
    switch (val) {
      case 5:
        return t('rating5');
      case 4:
        return t('rating4');
      case 3:
        return t('rating3');
      case 2:
        return t('rating2');
      case 1:
        return t('rating1');
      default:
        return '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-4">
      <div className="relative my-auto w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-2xl p-6 sm:p-8 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 dark:text-amber-400">
              <MessageSquareQuote className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('reviewModalTitle')}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">{t('forSpecialist', { name: electricianName })}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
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

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {/* Rating picker */}
          <div className="text-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">{t('overallRatingLabel')}</p>
            <div className="flex justify-center">
              <StarRating
                rating={rating}
                interactive={true}
                size={32}
                onChange={(r) => {
                  setRating(r);
                  if (error) setError(null);
                }}
              />
            </div>
            <p
              className={`text-xs mt-2 ${
                rating > 0
                  ? 'font-bold text-amber-600 dark:text-amber-400'
                  : 'font-medium text-slate-500 dark:text-slate-400'
              }`}
            >
              {rating > 0 ? getRatingFeedback(rating) : t('tapStarToRate')}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t('reviewDetailsLabel')}
            </label>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t('reviewCommentPlaceholder')}
              className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary !py-2.5 !px-6"
            >
              {isSubmitting ? t('submittingReview') : t('submitReviewBtn')}
              <CheckCircle2 className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
