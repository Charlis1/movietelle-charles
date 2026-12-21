import { randomUUID } from "node:crypto";
import { pool } from "../db.js";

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
  await pool.query(
    `INSERT INTO host_reviews (id, organization_id, reservation_id, guest_name, rating, comment)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (reservation_id) DO NOTHING`,
    [
      `hrev_${randomUUID()}`,
      input.organizationId,
      input.reservationId,
      input.guestName,
      input.rating,
      input.comment.slice(0, 500),
    ],
  );
}

export async function getHostReviewSummary(
  organizationId: string,
  limit = 6,
): Promise<HostReviewSummary> {
  const stats = await pool.query<{
    review_count: string;
    average_rating: string | null;
  }>(
    `SELECT COUNT(*)::text AS review_count, AVG(rating)::text AS average_rating
     FROM host_reviews
     WHERE organization_id = $1`,
    [organizationId],
  );
  const reviewCount = Number.parseInt(stats.rows[0]?.review_count ?? "0", 10);
  const averageRaw = stats.rows[0]?.average_rating;
  const averageRating =
    averageRaw !== null && averageRaw !== undefined ? Number(averageRaw) : null;

  const rows = await pool.query<{
    id: string;
    guest_name: string;
    rating: number;
    comment: string;
    created_at: Date;
  }>(
    `SELECT id, guest_name, rating, comment, created_at
     FROM host_reviews
     WHERE organization_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [organizationId, limit],
  );

  return {
    reviewCount,
    averageRating:
      averageRating !== null && Number.isFinite(averageRating)
        ? Math.round(averageRating * 10) / 10
        : null,
    reviews: rows.rows.map((row) => ({
      id: row.id,
      guestName: row.guest_name,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.created_at.toISOString(),
    })),
  };
}
