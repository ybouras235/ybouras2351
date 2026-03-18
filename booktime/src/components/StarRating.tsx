import { useState } from 'react';
import { Star } from 'lucide-react';

interface StarRatingProps {
  rating: number;
  maxStars?: number;
  interactive?: boolean;
  size?: number;
  onRate?: (rating: number) => void;
}

export default function StarRating({
  rating,
  maxStars = 5,
  interactive = false,
  size = 16,
  onRate,
}: StarRatingProps) {
  const [hovered, setHovered] = useState(0);

  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: maxStars }, (_, i) => {
        const starValue = i + 1;
        const filled = interactive ? starValue <= (hovered || rating) : starValue <= rating;
        const partial = !interactive && starValue === Math.ceil(rating) && rating % 1 !== 0;
        return (
          <button
            key={i}
            disabled={!interactive}
            className={interactive ? 'cursor-pointer hover:scale-110 transition-transform' : 'cursor-default'}
            onMouseEnter={() => interactive && setHovered(starValue)}
            onMouseLeave={() => interactive && setHovered(0)}
            onClick={() => interactive && onRate?.(starValue)}
          >
            <Star
              size={size}
              className={filled
                ? 'fill-amber-400 text-amber-400'
                : partial
                  ? 'fill-amber-200 text-amber-400'
                  : 'text-gray-300 dark:text-gray-600'
              }
            />
          </button>
        );
      })}
    </div>
  );
}
