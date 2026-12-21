"use client";

import { HostRating } from "@/components/public/host-rating";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

type HostReviewSummary = {
  reviewCount: number;
  averageRating: number | null;
  reviews: Array<{
    id: string;
    guestName: string;
    rating: number;
    comment: string;
    createdAt: string;
  }>;
};

async function fetchHostReviews(slug: string): Promise<HostReviewSummary> {
  const response = await fetch(
    `${API_BASE}/api/public/marketplace/hosts/${encodeURIComponent(slug)}/reviews`,
  );
  if (!response.ok) {
    throw new Error("Unable to load guest reviews.");
  }
  return (await response.json()) as HostReviewSummary;
}

export function HostReviewsPanel({ slug }: { slug: string }) {
  const query = useQuery({
    queryKey: ["host-reviews", slug],
    queryFn: () => fetchHostReviews(slug),
  });

  if (query.isPending) {
    return <Skeleton className="mt-8 h-24 w-full max-w-3xl rounded-card" />;
  }

  if (query.isError || !query.data?.reviewCount) {
    return null;
  }

  return (
    <section className="mt-10 max-w-3xl">
      <h2 className="text-lg font-semibold text-ink">Guest reviews</h2>
      <HostRating
        averageRating={query.data.averageRating}
        reviewCount={query.data.reviewCount}
        className="mt-2"
      />
      <ul className="mt-4 flex flex-col gap-3">
        {query.data.reviews.map((review) => (
          <li
            key={review.id}
            className="rounded-card border border-line bg-surface px-4 py-3 text-sm"
          >
            <p className="font-medium text-ink">{review.guestName}</p>
            <p className="text-xs text-muted">
              {review.rating}/5 ·{" "}
              {new Date(review.createdAt).toLocaleDateString()}
            </p>
            {review.comment ? (
              <p className="mt-2 leading-6 text-muted">{review.comment}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
