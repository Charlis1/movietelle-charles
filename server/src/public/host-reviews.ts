import {
  fetchHostReviewRows,
  fetchHostReviewStats,
  insertHostReviewRow,
} from "../repositories/public-reviews.js";

export type HostReview = {
  id: string;
  guestName: string;
  rating: number;
  comment: string;
  createdAt: string;
};

export type HostReviewSummary = {
  reviewCount: number;
  averageRating: number | null;
  reviews: HostReview[];
};

export async function insertHostReview(input: {
  organizationId: string;
  reservationId: string;
  guestName: string;
  rating: number;
  comment: string;
}): Promise<void> {
  await insertHostReviewRow(input);
}

export async function getHostReviewSummary(
  organizationId: string,
  limit = 6,
): Promise<HostReviewSummary> {
  const [stats, rows] = await Promise.all([
    fetchHostReviewStats(organizationId),
    fetchHostReviewRows(organizationId, limit),
  ]);
  const reviewCount = Number.parseInt(stats?.review_count ?? "0", 10);
  const averageRaw = stats?.average_rating;
  const averageRating =
    averageRaw !== null && averageRaw !== undefined ? Number(averageRaw) : null;

  return {
    reviewCount,
    averageRating:
      averageRating !== null && Number.isFinite(averageRating)
        ? Math.round(averageRating * 10) / 10
        : null,
    reviews: rows.map((row) => ({
      id: row.id,
      guestName: row.guest_name,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.created_at.toISOString(),
    })),
  };
}
