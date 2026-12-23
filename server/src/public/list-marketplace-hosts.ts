import { pool } from "../db.js";
import { marketplaceListingSqlClause } from "../tenancy/listing-status.js";

export type MarketplaceHost = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  propertyCount: number;
  startingRate: number | null;
  verified: boolean;
  reviewCount: number;
  averageRating: number | null;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function listMarketplaceHosts(): Promise<MarketplaceHost[]> {
  const result = await pool.query<{
    id: string;
    slug: string;
    payload: Record<string, unknown>;
    property_count: string;
    starting_rate: string | null;
    review_count: string;
    average_rating: string | null;
  }>(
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

  return result.rows.map((row) => {
    const payload = asRecord(row.payload);
    const name =
      typeof payload.name === "string" && payload.name.trim()
        ? payload.name.trim()
        : row.slug;
    const tagline =
      typeof payload.tagline === "string" ? payload.tagline.trim() : "";
    const propertyCount = Number.parseInt(row.property_count, 10) || 0;
    const startingRate =
      row.starting_rate !== null && row.starting_rate !== ""
        ? Number(row.starting_rate)
        : null;
    const reviewCount = Number.parseInt(row.review_count, 10) || 0;
    const averageRaw =
      row.average_rating !== null && row.average_rating !== ""
        ? Number(row.average_rating)
        : null;
    return {
      id: row.id,
      slug: row.slug,
      name,
      tagline,
      propertyCount,
      startingRate: Number.isFinite(startingRate) ? startingRate : null,
      verified:
        reviewCount >= 3 &&
        averageRaw !== null &&
        Number.isFinite(averageRaw) &&
        averageRaw >= 4,
      reviewCount,
      averageRating:
        averageRaw !== null && Number.isFinite(averageRaw)
          ? Math.round(averageRaw * 10) / 10
          : null,
    };
  });
}
