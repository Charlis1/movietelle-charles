import { randomUUID } from "node:crypto";
import { pool } from "../db.js";

export type HostReviewRow = {
  id: string;
  guest_name: string;
  rating: number;
  comment: string;
  created_at: Date;
};

export async function insertHostReviewRow(input: {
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

export async function fetchHostReviewStats(
  organizationId: string,
): Promise<
  { review_count: string; average_rating: string | null } | undefined
> {
  const stats = await pool.query<{
    review_count: string;
    average_rating: string | null;
  }>(
    `SELECT COUNT(*)::text AS review_count, AVG(rating)::text AS average_rating
     FROM host_reviews
     WHERE organization_id = $1`,
    [organizationId],
  );
  return stats.rows[0];
}

export async function fetchHostReviewRows(
  organizationId: string,
  limit: number,
): Promise<HostReviewRow[]> {
  const rows = await pool.query<HostReviewRow>(
    `SELECT id, guest_name, rating, comment, created_at
     FROM host_reviews
     WHERE organization_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [organizationId, limit],
  );
  return rows.rows;
}
