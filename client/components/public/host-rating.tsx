import { Star } from "lucide-react";

export function HostRating({
  averageRating,
  reviewCount,
  className,
}: {
  averageRating: number | null;
  reviewCount: number;
  className?: string;
}) {
  if (!reviewCount || averageRating === null) {
    return (
      <p className={`text-xs text-muted ${className ?? ""}`}>
        No guest reviews yet
      </p>
    );
  }

  return (
    <p
      className={`flex items-center gap-1 text-xs text-muted ${className ?? ""}`}
    >
      <Star className="size-3.5 fill-warning text-warning" aria-hidden />
      <span className="font-semibold text-ink">{averageRating.toFixed(1)}</span>
      <span>
        ({reviewCount} {reviewCount === 1 ? "review" : "reviews"})
      </span>
    </p>
  );
}
