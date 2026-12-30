import {
  type CatalogProperty,
  type CatalogRoom,
  type CatalogRoomType,
  searchCatalogAvailability,
} from "../booking/search-catalog-availability.js";
import { loadMarketplaceCatalogRows } from "../repositories/public-catalog.js";
import { isPropertyVisibleOnMarketplace } from "../tenancy/listing-status.js";
import { listMarketplaceHosts } from "./list-marketplace-hosts.js";

export type MarketplaceStayResult = {
  host: {
    id: string;
    slug: string;
    name: string;
    reviewCount: number;
    averageRating: number | null;
    verified: boolean;
  };
  property: CatalogProperty;
  roomType: CatalogRoomType;
  availableCount: number;
  hourlyRate: number;
  hours: number;
  total: number;
};

function asProperty(
  id: string,
  row: Record<string, unknown>,
): CatalogProperty | null {
  if (typeof row.name !== "string" || typeof row.slug !== "string") {
    return null;
  }
  return {
    id,
    slug: row.slug,
    name: row.name,
    city: typeof row.city === "string" ? row.city : "",
    province: typeof row.province === "string" ? row.province : "",
  };
}

function asRoomType(
  id: string,
  propertyId: string,
  row: Record<string, unknown>,
): CatalogRoomType | null {
  if (typeof row.name !== "string") {
    return null;
  }
  const capacity = Number(row.capacity);
  const baseRate = Number(row.baseRate);
  if (!Number.isFinite(capacity) || !Number.isFinite(baseRate)) {
    return null;
  }
  return {
    id,
    propertyId,
    name: row.name,
    capacity,
    baseRate,
  };
}

function asRoom(
  id: string,
  propertyId: string,
  row: Record<string, unknown>,
): CatalogRoom | null {
  if (typeof row.roomTypeId !== "string") {
    return null;
  }
  return {
    id,
    propertyId,
    roomTypeId: row.roomTypeId,
    status: typeof row.status === "string" ? row.status : "ready",
  };
}

/**
 * Searches availability across all marketplace-approved hosts using a single
 * batched public catalog load (zero PII tables, zero per-host N+1 loops).
 */
export async function searchMarketplaceStays(input: {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  locationQuery?: string;
  maxTotal?: number | null;
  minimumHours?: number;
  now: string;
}): Promise<MarketplaceStayResult[]> {
  if (!/^\d{4}-\d{2}-\d{2}/.test(input.checkIn)) {
    return [];
  }
  const [hosts, catalogRows] = await Promise.all([
    listMarketplaceHosts(),
    loadMarketplaceCatalogRows(input.checkIn.slice(0, 10)),
  ]);
  if (!hosts.length) {
    return [];
  }

  const hostsById = new Map(hosts.map((host) => [host.id, host]));
  const propertyHostById = new Map<string, (typeof hosts)[number]>();
  const properties: CatalogProperty[] = [];

  for (const row of catalogRows.properties) {
    if (!isPropertyVisibleOnMarketplace(row.payload)) {
      continue;
    }
    const host = row.organization_id
      ? hostsById.get(row.organization_id)
      : undefined;
    if (!host) {
      continue;
    }
    const prop = asProperty(row.id, row.payload);
    if (!prop) {
      continue;
    }
    propertyHostById.set(prop.id, host);
    properties.push(prop);
  }
  if (!properties.length) {
    return [];
  }

  const roomTypes: CatalogRoomType[] = [];
  for (const row of catalogRows.roomTypes) {
    if (!propertyHostById.has(row.property_id)) {
      continue;
    }
    const rt = asRoomType(row.id, row.property_id, row.payload);
    if (rt) {
      roomTypes.push(rt);
    }
  }

  const rooms: CatalogRoom[] = [];
  for (const row of catalogRows.rooms) {
    if (!propertyHostById.has(row.property_id)) {
      continue;
    }
    const room = asRoom(row.id, row.property_id, row.payload);
    if (room) {
      rooms.push(room);
    }
  }

  const hits = searchCatalogAvailability(
    {
      properties,
      roomTypes,
      rooms,
      reservations: catalogRows.reservations as never[],
      bookingHolds: catalogRows.bookingHolds as never[],
      roomBlocks: catalogRows.roomBlocks as never[],
    },
    {
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      adults: input.adults,
      children: input.children,
      locationQuery: input.locationQuery,
      minimumHours: input.minimumHours,
      now: input.now,
    },
  );

  const results: MarketplaceStayResult[] = [];
  for (const hit of hits) {
    if (
      input.maxTotal !== null &&
      input.maxTotal !== undefined &&
      hit.total > input.maxTotal
    ) {
      continue;
    }
    const host = propertyHostById.get(hit.property.id);
    if (!host) {
      continue;
    }
    results.push({
      host: {
        id: host.id,
        slug: host.slug,
        name: host.name,
        reviewCount: host.reviewCount,
        averageRating: host.averageRating,
        verified: host.verified,
      },
      ...hit,
    });
  }

  return results.toSorted(
    (a, b) => a.total - b.total || a.hourlyRate - b.hourlyRate,
  );
}
