import { pool } from "../db.js";
import { marketplaceListingSqlClause } from "../tenancy/listing-status.js";

export type MarketplaceHost = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  propertyCount: number;
  startingRate: number | null;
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
  }>(
    `SELECT
       o.id,
       o.slug,
       o.payload,
       COUNT(DISTINCT p.id)::text AS property_count,
       MIN((r.payload->>'ratePerNight')::numeric)::text AS starting_rate
     FROM organizations o
     LEFT JOIN properties p ON p.organization_id = o.id
     LEFT JOIN rooms r ON r.property_id = p.id
     WHERE ${marketplaceListingSqlClause("o")}
     GROUP BY o.id, o.slug, o.payload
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
    return {
      id: row.id,
      slug: row.slug,
      name,
      tagline,
      propertyCount,
      startingRate: Number.isFinite(startingRate) ? startingRate : null,
    };
  });
}
