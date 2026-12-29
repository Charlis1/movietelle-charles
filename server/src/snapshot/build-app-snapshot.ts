import { mergeWorkspaceSettings } from "../settings/workspace-defaults.js";
import { loadSnapshotRows } from "../repositories/snapshot-rows.js";
import { type AppData, type Identified, upsertById } from "./app-data.js";
import { asRecord } from "../lib/unknown.js";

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

export async function buildAppSnapshot(
  organizationId: string,
): Promise<AppData> {
  const snapshot = emptySnapshot();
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

  let next: AppData = { ...snapshot };
  next.roomBlocks = roomBlocks;

  next.roomTypes = roomTypes.map((row) => ({
    ...row.payload,
    id: row.id,
    propertyId: row.property_id,
  }));

  for (const row of properties) {
    next.properties = upsertById(next.properties as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of rooms) {
    next.rooms = upsertById(next.rooms as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of guests) {
    next.guests = upsertById(next.guests as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of reservations) {
    const payload = asRecord(row.payload);
    const merged = {
      ...payload,
      id: row.id,
      bookingStatus: payload.bookingStatus ?? row.booking_status,
      operationalStatus: payload.operationalStatus ?? row.operational_status,
    };
    next.reservations = upsertById(
      next.reservations as Identified[],
      merged as Identified,
    );
  }

  for (const row of registrations) {
    const payload = asRecord(row.payload);
    const id = typeof payload.id === "string" ? payload.id : null;
    if (!id) {
      continue;
    }
    next.registrations = upsertById(
      next.registrations as Identified[],
      {
        id,
        ...payload,
      } as Identified,
    );
  }

  for (const row of payments) {
    next.payments = upsertById(next.payments as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of bookingHolds) {
    next.bookingHolds = upsertById(next.bookingHolds as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of bookingAttempts) {
    next.bookingAttempts = upsertById(next.bookingAttempts as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of paymentTransactions) {
    next.paymentTransactions = upsertById(
      next.paymentTransactions as Identified[],
      { id: row.id, ...row.payload },
    );
  }

  for (const row of tasks) {
    next.tasks = upsertById(next.tasks as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of activities) {
    next.activities = upsertById(next.activities as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  const settingsPayload = settingsRows[0]?.payload;
  next.settings = mergeWorkspaceSettings(
    settingsPayload && typeof settingsPayload === "object"
      ? asRecord(settingsPayload)
      : undefined,
  ) as AppData["settings"];

  return next;
}
