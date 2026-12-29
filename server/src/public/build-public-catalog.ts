import { mergeWorkspaceSettings } from "../settings/workspace-defaults.js";
import { isPropertyVisibleOnMarketplace } from "../tenancy/listing-status.js";
import { withoutAccessInstructions } from "./property-access.js";
import {
  loadOrganizationIds,
  loadPublicCatalogRows,
} from "../repositories/public-catalog.js";
import {
  type AppData,
  type Identified,
  upsertById,
} from "../snapshot/app-data.js";

function emptyCatalog(): AppData {
  return {
    properties: [],
    roomTypes: [],
    rooms: [],
    guests: [],
    registrations: [],
    reservations: [],
    payments: [],
    checkIns: [],
    checkOuts: [],
    activities: [],
    tasks: [],
    bookingHolds: [],
    roomBlocks: [],
    bookingAttempts: [],
    paymentTransactions: [],
    settings: {},
  };
}

export async function buildPublicCatalog(
  organizationId: string,
): Promise<AppData> {
  const orgId = organizationId;
  const snapshot = emptyCatalog();

  const {
    properties,
    roomTypes,
    rooms,
    roomBlocks,
    reservations,
    bookingHolds,
    settingsRows,
  } = await loadPublicCatalogRows(orgId);

  let next: AppData = { ...snapshot };
  next.roomBlocks = roomBlocks;

  next.roomTypes = roomTypes.map((row) => ({
    ...row.payload,
    id: row.id,
    propertyId: row.property_id,
  }));

  const publishedPropertyIds = new Set<string>();
  for (const row of properties) {
    if (!isPropertyVisibleOnMarketplace(row.payload)) {
      continue;
    }
    publishedPropertyIds.add(row.id);
    next.properties = upsertById(next.properties as Identified[], {
      id: row.id,
      ...withoutAccessInstructions(row.payload),
    });
  }

  next.roomTypes = (next.roomTypes as Array<{ propertyId?: string }>).filter(
    (roomType) => publishedPropertyIds.has(String(roomType.propertyId)),
  ) as typeof next.roomTypes;

  for (const row of rooms) {
    if (!publishedPropertyIds.has(row.property_id)) {
      continue;
    }
    next.rooms = upsertById(next.rooms as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  const publishedRoomIds = new Set(next.rooms.map((room) => room.id));
  next.roomBlocks = next.roomBlocks.filter((block) => {
    const record = block as Identified & { roomId?: string };
    const roomId = typeof record.roomId === "string" ? record.roomId : "";
    return publishedRoomIds.has(roomId);
  });
  next.reservations = reservations.filter((row) => {
    const record = row as Identified & { roomId?: string };
    return publishedRoomIds.has(String(record.roomId ?? ""));
  });
  next.bookingHolds = bookingHolds.filter((row) => {
    const record = row as Identified & { roomId?: string };
    return publishedRoomIds.has(String(record.roomId ?? ""));
  });

  const settingsPayload = settingsRows[0]?.payload;
  next.settings = mergeWorkspaceSettings(settingsPayload);

  return next;
}

/**
 * Platform-level catalog for pages with no host in the route (landing,
 * root search/booking): every organization's approved listings merged into
 * one AppData-shaped payload. Per-host settings are meaningless across
 * tenants, so settings fall back to workspace defaults; booking pricing is
 * always computed server-side from the owning host's settings.
 */
export async function buildMarketplaceCatalog(): Promise<AppData> {
  const orgIds = await loadOrganizationIds();
  const merged = emptyCatalog();
  merged.settings = mergeWorkspaceSettings(undefined);
  const seen = new Set<string>();
  const collections = [
    "properties",
    "roomTypes",
    "rooms",
    "roomBlocks",
    "reservations",
    "bookingHolds",
  ] as const;
  type CollectionKey = (typeof collections)[number];
  const mergeCollection = <K extends CollectionKey>(
    key: K,
    catalog: AppData,
  ) => {
    const target = merged[key];
    for (const entry of catalog[key]) {
      const dedupeKey = `${key}:${entry.id}`;
      if (seen.has(dedupeKey)) {
        continue;
      }
      seen.add(dedupeKey);
      target.push(entry);
    }
  };
  for (const orgId of orgIds) {
    const catalog = await buildPublicCatalog(orgId);
    for (const key of collections) {
      mergeCollection(key, catalog);
    }
  }
  return merged;
}
