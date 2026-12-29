import { todayISO } from "../lib/dates.js";
import {
  loadMarketplaceCatalogRows,
  loadPublicCatalogRows,
  type PublicCatalogRows,
} from "../repositories/public-catalog.js";
import { mergeWorkspaceSettings } from "../settings/workspace-defaults.js";
import type { AppData, Identified } from "../snapshot/app-data.js";
import { isPropertyVisibleOnMarketplace } from "../tenancy/listing-status.js";
import { withoutAccessInstructions } from "./property-access.js";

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

function assembleCatalogFromRows(
  rows: Omit<PublicCatalogRows, "organizationApproved" | "settingsRows">,
  settingsPayload: Record<string, unknown> | undefined,
): AppData {
  const next = emptyCatalog();

  const publishedProperties = new Map<string, Identified>();
  for (const row of rows.properties) {
    if (!isPropertyVisibleOnMarketplace(row.payload)) {
      continue;
    }
    publishedProperties.set(row.id, {
      ...withoutAccessInstructions(row.payload),
      id: row.id,
    });
  }
  next.properties = Array.from(publishedProperties.values());

  const roomTypesById = new Map<string, Identified>();
  for (const row of rows.roomTypes) {
    if (!publishedProperties.has(row.property_id)) {
      continue;
    }
    roomTypesById.set(row.id, {
      ...row.payload,
      id: row.id,
      propertyId: row.property_id,
    } as Identified);
  }
  next.roomTypes = Array.from(roomTypesById.values());

  const roomsById = new Map<string, Identified>();
  for (const row of rows.rooms) {
    if (!publishedProperties.has(row.property_id)) {
      continue;
    }
    roomsById.set(row.id, {
      ...row.payload,
      id: row.id,
    });
  }
  next.rooms = Array.from(roomsById.values());

  next.roomBlocks = rows.roomBlocks.filter((block) => {
    const record = block as Identified & { roomId?: string };
    return typeof record.roomId === "string" && roomsById.has(record.roomId);
  });

  next.reservations = rows.reservations.filter((row) => {
    const record = row as Identified & { roomId?: string };
    return roomsById.has(String(record.roomId ?? ""));
  });

  next.bookingHolds = rows.bookingHolds.filter((row) => {
    const record = row as Identified & { roomId?: string };
    return roomsById.has(String(record.roomId ?? ""));
  });

  next.settings = mergeWorkspaceSettings(settingsPayload);
  return next;
}

export async function buildPublicCatalog(
  organizationId: string,
): Promise<AppData | null> {
  const rows = await loadPublicCatalogRows(organizationId, todayISO());
  if (!rows.organizationApproved) {
    return null;
  }
  return assembleCatalogFromRows(rows, rows.settingsRows[0]?.payload);
}

/**
 * Platform-level catalog for pages with no host in the route (landing,
 * root search/booking): every approved organization's approved listings loaded
 * in one SQL batch.
 */
export async function buildMarketplaceCatalog(): Promise<AppData> {
  const rows = await loadMarketplaceCatalogRows(todayISO());
  return assembleCatalogFromRows(rows, undefined);
}
