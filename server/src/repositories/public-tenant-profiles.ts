import { pool } from "../db.js";
import {
  marketplaceListingSqlClause,
  propertyMarketplaceListingSqlClause,
} from "../tenancy/listing-status.js";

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

function marketplaceHostSelect(whereClause: string): string {
  const approvedProperty = propertyMarketplaceListingSqlClause("p");
  return `SELECT
       o.id,
       o.slug,
       o.payload,
       COUNT(DISTINCT p.id) FILTER (WHERE ${approvedProperty})::text AS property_count,
       COALESCE(
         MIN(
           CASE
             WHEN ${approvedProperty}
               AND COALESCE(r.payload->>'status', 'ready')
                 NOT IN ('blocked', 'maintenance')
               AND COALESCE(rt.payload->>'baseRate', '') ~ '^[0-9]+(\\.[0-9]+)?$'
             THEN (rt.payload->>'baseRate')::numeric
           END
         ),
         MIN(
           CASE
             WHEN ${approvedProperty}
               AND COALESCE(r.payload->>'status', 'ready')
                 NOT IN ('blocked', 'maintenance')
               AND COALESCE(r.payload->>'ratePerNight', '') ~ '^[0-9]+(\\.[0-9]+)?$'
             THEN (r.payload->>'ratePerNight')::numeric
           END
         )
       )::text AS starting_rate,
       COALESCE(hr.review_count, 0)::text AS review_count,
       hr.average_rating::text AS average_rating
     FROM organizations o
     LEFT JOIN properties p ON p.organization_id = o.id
     LEFT JOIN rooms r ON r.property_id = p.id
     LEFT JOIN room_types rt ON rt.id = r.payload->>'roomTypeId'
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS review_count, AVG(rating) AS average_rating
       FROM host_reviews
       WHERE organization_id = o.id
     ) hr ON true
     WHERE ${whereClause}
     GROUP BY o.id, o.slug, o.payload, hr.review_count, hr.average_rating
     ORDER BY o.slug`;
}

export async function fetchMarketplaceHostRows(): Promise<
  MarketplaceHostRow[]
> {
  const result = await pool.query<MarketplaceHostRow>(
    marketplaceHostSelect(marketplaceListingSqlClause("o")),
  );
  return result.rows;
}

export async function fetchMarketplaceHostRowBySlug(
  slug: string,
): Promise<MarketplaceHostRow | null> {
  const result = await pool.query<MarketplaceHostRow>(
    marketplaceHostSelect(
      `o.slug = $1 AND ${marketplaceListingSqlClause("o")}`,
    ),
    [slug],
  );
  return result.rows[0] ?? null;
}
