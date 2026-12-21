import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";
import {
  type CatalogProperty,
  type CatalogRoom,
  type CatalogRoomType,
  searchCatalogAvailability,
} from "../booking/search-catalog-availability.js";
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
  nightlyRate: number;
  nights: number;
  total: number;
};

function asProperty(value: unknown): CatalogProperty | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.name !== "string" ||
    typeof row.slug !== "string"
  ) {
    return null;
  }
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    city: typeof row.city === "string" ? row.city : "",
    province: typeof row.province === "string" ? row.province : "",
  };
}

function asRoomType(value: unknown): CatalogRoomType | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.propertyId !== "string" ||
    typeof row.name !== "string"
  ) {
    return null;
  }
  const capacity = Number(row.capacity);
  const baseRate = Number(row.baseRate);
  if (!Number.isFinite(capacity) || !Number.isFinite(baseRate)) {
    return null;
  }
  return {
    id: row.id,
    propertyId: row.propertyId,
    name: row.name,
    capacity,
    baseRate,
  };
}

function asRoom(value: unknown): CatalogRoom | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.propertyId !== "string" ||
    typeof row.roomTypeId !== "string"
  ) {
    return null;
  }
  return {
    id: row.id,
    propertyId: row.propertyId,
    roomTypeId: row.roomTypeId,
    status: typeof row.status === "string" ? row.status : "available",
  };
}

export async function searchMarketplaceStays(input: {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  locationQuery?: string;
  maxTotal?: number | null;
  now: string;
}): Promise<MarketplaceStayResult[]> {
  const hosts = await listMarketplaceHosts();
  const results: MarketplaceStayResult[] = [];

  for (const host of hosts) {
    const snapshot = await buildAppSnapshot(host.id);
    const properties = snapshot.properties
      .filter((row) =>
        isPropertyVisibleOnMarketplace(
          row as unknown as Record<string, unknown>,
        ),
      )
      .map(asProperty)
      .filter((entry): entry is CatalogProperty => entry !== null);
    if (!properties.length) {
      continue;
    }
    const roomTypes = snapshot.roomTypes
      .map(asRoomType)
      .filter((entry): entry is CatalogRoomType => entry !== null);
    const rooms = snapshot.rooms
      .map(asRoom)
      .filter((entry): entry is CatalogRoom => entry !== null);

    const hits = searchCatalogAvailability(
      {
        properties,
        roomTypes,
        rooms,
        reservations: snapshot.reservations as never[],
        bookingHolds: snapshot.bookingHolds as never[],
        roomBlocks: snapshot.roomBlocks as never[],
      },
      {
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        adults: input.adults,
        children: input.children,
        locationQuery: input.locationQuery,
        now: input.now,
      },
    );

    for (const hit of hits) {
      if (
        input.maxTotal !== null &&
        input.maxTotal !== undefined &&
        hit.total > input.maxTotal
      ) {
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
  }

  return results.toSorted(
    (a, b) => a.total - b.total || a.nightlyRate - b.nightlyRate,
  );
}
