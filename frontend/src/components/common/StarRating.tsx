import React, { useState } from 'react';
import { Star } from 'lucide-react';

interface StarRatingProps {
  rating: number;
  maxStars?: number;
  size?: number;
  showText?: boolean;
  reviewCount?: number;
  onChange?: (rating: number) => void;
  interactive?: boolean;
}

export const StarRating: React.FC<StarRatingProps> = ({
  rating,
  maxStars = 5,
  size = 16,
  showText = false,
  reviewCount,
  onChange,
  interactive = false,
}) => {
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const displayRating = interactive && hoverRating !== null ? hoverRating : rating;

  return (
    <div
      className="inline-flex items-center gap-1"
      onMouseLeave={() => interactive && setHoverRating(null)}
    >
      <div className="flex items-center">
        {Array.from({ length: maxStars }).map((_, index) => {
          const starValue = index + 1;
          const isFilled = starValue <= Math.round(displayRating);

          return (
            <button
              key={index}
              type="button"
              disabled={!interactive}
              aria-label={interactive ? `Rate ${starValue} star${starValue > 1 ? 's' : ''}` : undefined}
              onMouseEnter={() => interactive && setHoverRating(starValue)}
              onClick={() => interactive && onChange && onChange(starValue)}
              className={`${interactive ? 'cursor-pointer hover:scale-110 transition-transform' : 'cursor-default'} p-0.5`}
            >
              <Star
                size={size}
                className={
                  isFilled
                    ? 'fill-amber-400 text-amber-400'
                    : 'fill-slate-200 text-slate-300 dark:fill-slate-800 dark:text-slate-700'
                }
              />
            </button>
          );
        })}
      </div>

      {showText && (
        reviewCount === 0 ? (
          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold text-[11px] ml-1">
            New
          </span>
        ) : (
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 ml-1">
            {rating.toFixed(1)}
            {typeof reviewCount === 'number' && (
              <span className="text-slate-500 dark:text-slate-400 font-normal ml-0.5">({reviewCount})</span>
            )}
          </span>
        )
      )}
    </div>
  );
};
