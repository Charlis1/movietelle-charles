import { asRecord } from "../lib/unknown.js";
import {
  fetchMarketplaceHostRowBySlug,
  fetchMarketplaceHostRows,
  type MarketplaceHostRow,
} from "../repositories/public-tenant-profiles.js";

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

function mapMarketplaceHostRow(row: MarketplaceHostRow): MarketplaceHost {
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
}

export async function listMarketplaceHosts(): Promise<MarketplaceHost[]> {
  const result = await fetchMarketplaceHostRows();
  return result.map(mapMarketplaceHostRow);
}

export async function getMarketplaceHostBySlug(
  slug: string,
): Promise<MarketplaceHost | null> {
  const row = await fetchMarketplaceHostRowBySlug(slug);
  return row ? mapMarketplaceHostRow(row) : null;
}
