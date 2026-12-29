import { pool } from "../db.js";
import { marketplaceListingSqlClause } from "../tenancy/listing-status.js";

export type MarketplaceHostRow = {
  id: string;
  slug: string;
  payload: Record<string, unknown>;
  property_count: string;
  starting_rate: string | null;
  review_count: string;
  average_rating: string | null;
};

export async function fetchOrganizationPayload(
  id: string,
): Promise<Record<string, unknown> | null> {
  const row = await pool.query<{ payload: Record<string, unknown> }>(
    "SELECT payload FROM organizations WHERE id = $1",
    [id],
  );
  return row.rows[0]?.payload ?? null;
}

export async function fetchMarketplaceHostRows(): Promise<
  MarketplaceHostRow[]
> {
  const result = await pool.query<MarketplaceHostRow>(
    `SELECT
       o.id,
       o.slug,
       o.payload,
       COUNT(DISTINCT p.id)::text AS property_count,
       (MIN((r.payload->>'ratePerNight')::numeric) FILTER (
         WHERE p.payload->>'listingStatus' = 'approved'
           AND COALESCE(r.payload->>'status', 'available')
             NOT IN ('blocked', 'maintenance')
       ))::text AS starting_rate,
       COALESCE(hr.review_count, 0)::text AS review_count,
       hr.average_rating::text AS average_rating
     FROM organizations o
     LEFT JOIN properties p ON p.organization_id = o.id
     LEFT JOIN rooms r ON r.property_id = p.id
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS review_count, AVG(rating) AS average_rating
       FROM host_reviews
       WHERE organization_id = o.id
     ) hr ON true
     WHERE ${marketplaceListingSqlClause("o")}
     GROUP BY o.id, o.slug, o.payload, hr.review_count, hr.average_rating
     ORDER BY o.slug`,
  );
  return result.rows;
}
