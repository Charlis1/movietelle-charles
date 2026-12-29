import { asRecord } from "../lib/unknown.js";
import { loadSnapshotRows } from "../repositories/snapshot-rows.js";
import { mergeWorkspaceSettings } from "../settings/workspace-defaults.js";
import type { AppData, Identified } from "./app-data.js";

function emptySnapshot(): AppData {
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

function dedupeIdentified(entries: Identified[]): Identified[] {
  const byId = new Map<string, Identified>();
  for (const entry of entries) {
    byId.set(entry.id, entry);
  }
  return Array.from(byId.values());
}

export async function buildAppSnapshot(
  organizationId: string,
): Promise<AppData> {
  const {
    properties,
    roomTypes,
    rooms,
    roomBlocks,
    guests,
    reservations,
    registrations,
    payments,
    bookingHolds,
    bookingAttempts,
    paymentTransactions,
    tasks,
    activities,
    settingsRows,
  } = await loadSnapshotRows(organizationId);

  const next = emptySnapshot();
  next.roomBlocks = roomBlocks;
  next.roomTypes = roomTypes.map((row) => ({
    ...row.payload,
    id: row.id,
    propertyId: row.property_id,
  }));
  next.properties = dedupeIdentified(
    properties.map((row) => ({ ...row.payload, id: row.id })),
  );
  next.rooms = dedupeIdentified(
    rooms.map((row) => ({ ...row.payload, id: row.id })),
  );
  next.guests = dedupeIdentified(
    guests.map((row) => ({ ...row.payload, id: row.id })),
  );
  next.reservations = dedupeIdentified(
    reservations.map((row) => {
      const payload = asRecord(row.payload);
      return {
        ...payload,
        id: row.id,
        bookingStatus: payload.bookingStatus ?? row.booking_status,
        operationalStatus: payload.operationalStatus ?? row.operational_status,
      };
    }),
  );
  next.registrations = dedupeIdentified(
    registrations.flatMap((row) => {
      const payload = asRecord(row.payload);
      const id = typeof payload.id === "string" ? payload.id : null;
      return id ? [{ ...payload, id }] : [];
    }),
  );
  next.payments = dedupeIdentified(
    payments.map((row) => ({ ...row.payload, id: row.id })),
  );
  next.bookingHolds = dedupeIdentified(
    bookingHolds.map((row) => ({ ...row.payload, id: row.id })),
  );
  next.bookingAttempts = dedupeIdentified(
    bookingAttempts.map((row) => ({ ...row.payload, id: row.id })),
  );
  next.paymentTransactions = dedupeIdentified(
    paymentTransactions.map((row) => ({ ...row.payload, id: row.id })),
  );
  next.tasks = dedupeIdentified(
    tasks.map((row) => ({ ...row.payload, id: row.id })),
  );
  next.activities = dedupeIdentified(
    activities.map((row) => ({ ...row.payload, id: row.id })),
  );

  const settingsPayload = settingsRows[0]?.payload;
  next.settings = mergeWorkspaceSettings(
    settingsPayload && typeof settingsPayload === "object"
      ? asRecord(settingsPayload)
      : undefined,
  ) as AppData["settings"];

  return next;
}
