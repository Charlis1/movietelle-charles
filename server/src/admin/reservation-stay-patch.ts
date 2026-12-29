import type { PoolClient } from "pg";
import { asArray, asRecord } from "../lib/unknown.js";
import {
  isPhysicalRoomAvailable,
  validateStayDates,
  type SnapshotForAvailability,
} from "../booking/availability.js";
import { calculateStayPricing } from "../booking/pricing.js";
import { syncReservationStayLock } from "../booking/room-stay-locks.js";
import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";
import { todayISO } from "../lib/dates.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";
import { netPaid, summarizePaidAmount } from "./payment-summary.js";

function snapshotForAvailability(
  data: Awaited<ReturnType<typeof buildAppSnapshot>>,
) {
  return {
    rooms: asArray<Record<string, unknown>>(data.rooms).map((room) => ({
      id: String(room.id),
      roomTypeId: String(room.roomTypeId),
      status: String(room.status),
    })),
    reservations: asArray<Record<string, unknown>>(data.reservations).map(
      (reservation) => ({
        id: String(reservation.id),
        roomId: String(reservation.roomId),
        checkIn: String(reservation.checkIn),
        checkOut: String(reservation.checkOut),
        operationalStatus: String(
          reservation.operationalStatus ?? "not_started",
        ),
      }),
    ),
    bookingHolds: asArray<Record<string, unknown>>(data.bookingHolds).map(
      (hold) => ({
        id: String(hold.id),
        roomId: String(hold.roomId),
        checkIn: String(hold.checkIn),
        checkOut: String(hold.checkOut),
        status: String(hold.status),
        expiresAt: String(hold.expiresAt),
      }),
    ),
    roomBlocks: asArray<Record<string, unknown>>(data.roomBlocks ?? []).map(
      (block) => ({
        roomId: String(block.roomId),
        from: String(block.from),
        to: String(block.to),
      }),
    ),
  } satisfies SnapshotForAvailability;
}

const LOCKED_OPERATIONAL = new Set([
  "checked_in",
  "checked_out",
  "cancelled",
  "expired",
]);

// Fields an admin may edit through PATCH /api/admin/reservations/:id.
// Identity (id, propertyId, guestId), inventory keys, and guarded lifecycle
// fields (bookingStatus, lifecycleStatus, accessReleasedAt) are never taken
// directly from the request body.
const PATCHABLE_FIELDS = new Set([
  "checkIn",
  "checkOut",
  "roomId",
  "notes",
  "specialRequests",
  "additionalGuests",
  "adults",
  "children",
  "operationalStatus",
]);

// Operational states an admin may set directly; everything else (arrival,
// check-in, check-out) belongs to the guarded staff desk routes.
const ADMIN_SETTABLE_OPERATIONAL = new Set(["cancelled", "expired"]);

function sanitizePatch(
  patch: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(patch).filter(([key]) => PATCHABLE_FIELDS.has(key)),
  );
}

export async function mergeReservationStayPatch(
  reservationId: string,
  rawPatch: Record<string, unknown>,
  organizationId: string,
): Promise<
  | { ok: true; reservation: Record<string, unknown> }
  | { ok: false; status: number; message: string }
> {
  const row = await pool.query<{
    payload: Record<string, unknown>;
    booking_status: string;
    operational_status: string;
    property_id: string;
    room_id: string;
    check_in: string;
    check_out: string;
  }>(
    `SELECT r.payload, r.booking_status, r.operational_status,
            r.property_id, r.room_id, r.check_in, r.check_out
     FROM reservations r
     JOIN properties p ON p.id = r.property_id
     WHERE r.id = $1 AND p.organization_id = $2`,
    [reservationId, organizationId],
  );
  if (!row.rows[0]) {
    return { ok: false, status: 404, message: "Reservation not found." };
  }

  const currentPayload: Record<string, unknown> = {
    ...row.rows[0].payload,
    id: reservationId,
    propertyId: row.rows[0].payload.propertyId ?? row.rows[0].property_id,
    roomId: row.rows[0].payload.roomId ?? row.rows[0].room_id,
    checkIn: row.rows[0].payload.checkIn ?? row.rows[0].check_in,
    checkOut: row.rows[0].payload.checkOut ?? row.rows[0].check_out,
    operationalStatus:
      row.rows[0].payload.operationalStatus ?? row.rows[0].operational_status,
  };

  const operational = String(currentPayload.operationalStatus);
  const patch = sanitizePatch(rawPatch);
  const hasStayChange =
    patch.checkIn !== undefined ||
    patch.checkOut !== undefined ||
    patch.roomId !== undefined;

  const nextOperational =
    patch.operationalStatus === undefined
      ? operational
      : String(patch.operationalStatus);
  if (
    nextOperational !== operational &&
    !ADMIN_SETTABLE_OPERATIONAL.has(nextOperational)
  ) {
    return {
      ok: false,
      status: 409,
      message:
        "That status can only be changed through the staff check-in or check-out desk.",
    };
  }
  if (LOCKED_OPERATIONAL.has(operational) && nextOperational !== operational) {
    return {
      ok: false,
      status: 409,
      message:
        operational === "checked_in"
          ? "Check the guest out before changing this stay's status; a checked-in stay cannot be cancelled."
          : "Checked-out, cancelled, or expired stays cannot change status.",
    };
  }

  const isCancellingOrExpiring =
    nextOperational !== operational &&
    ADMIN_SETTABLE_OPERATIONAL.has(nextOperational);
  const derivedLifecyclePatch = isCancellingOrExpiring
    ? {
        bookingStatus: "cancelled",
        lifecycleStatus:
          nextOperational === "cancelled" ? "CANCELLED" : "EXPIRED",
        accessReleasedAt: null,
      }
    : {};

  if (!hasStayChange) {
    return {
      ok: true,
      reservation: {
        ...asRecord(currentPayload),
        ...patch,
        ...derivedLifecyclePatch,
        id: reservationId,
        propertyId: currentPayload.propertyId,
        roomId: currentPayload.roomId,
        guestId: currentPayload.guestId,
      },
    };
  }

  if (LOCKED_OPERATIONAL.has(operational)) {
    return {
      ok: false,
      status: 409,
      message:
        "Checked-in, completed, cancelled, or expired stays cannot be reassigned.",
    };
  }

  const checkIn = String(patch.checkIn ?? currentPayload.checkIn);
  const checkOut = String(patch.checkOut ?? currentPayload.checkOut);
  const roomId = String(patch.roomId ?? currentPayload.roomId);
  const propertyId = String(currentPayload.propertyId);

  const today = todayISO();
  const dates = validateStayDates(checkIn, checkOut, today);
  if (!dates.valid) {
    return {
      ok: false,
      status: 400,
      message: dates.message ?? "Invalid dates.",
    };
  }

  const roomRow = await pool.query<{
    property_id: string;
    payload: Record<string, unknown>;
  }>(`SELECT property_id, payload FROM rooms WHERE id = $1`, [roomId]);
  if (!roomRow.rows[0]) {
    return { ok: false, status: 400, message: "Room not found." };
  }
  if (roomRow.rows[0].property_id !== propertyId) {
    return {
      ok: false,
      status: 400,
      message: "Room must belong to the same property as the reservation.",
    };
  }

  const snapshot = await buildAppSnapshot(organizationId);
  const availability = snapshotForAvailability(snapshot);
  const now = new Date().toISOString();
  if (
    !isPhysicalRoomAvailable(
      availability,
      roomId,
      checkIn,
      checkOut,
      now,
      undefined,
      reservationId,
    )
  ) {
    return {
      ok: false,
      status: 409,
      message:
        "That room is not available for the selected dates. Check holds, blocks, or overlapping stays.",
    };
  }

  const roomPayload = roomRow.rows[0].payload;
  // The public checkout sells the room type, so stay edits must price from
  // the same rate instead of the physical room's override.
  const roomTypeRow = await pool.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM room_types WHERE id = $1`,
    [String(roomPayload.roomTypeId ?? "")],
  );
  const roomTypePayload = asRecord(roomTypeRow.rows[0]?.payload);
  const nightlyRate = Number(
    roomTypePayload.baseRate ?? roomPayload.ratePerNight ?? 0,
  );
  const settings = asRecord(snapshot.settings);
  // `paymentOption` is not stored at the top level on checkout-created
  // reservations; it lives in the pricing and payment snapshots.
  const currentRecord = asRecord(currentPayload);
  const paymentOption =
    currentRecord.paymentOption === "deposit" ||
    asRecord(currentRecord.pricingSnapshot).paymentOption === "deposit" ||
    asRecord(currentRecord.paymentSnapshot).option === "deposit"
      ? ("deposit" as const)
      : ("full" as const);
  const pricing = calculateStayPricing({
    nightlyRate,
    checkIn,
    checkOut,
    settings: {
      taxRatePercent: Number(settings.taxRatePercent ?? 12),
      depositPolicy:
        settings.depositPolicy === "fixed" ? "fixed" : "percentage",
      depositValue: Number(settings.depositValue ?? 30),
    },
    paymentOption,
  });

  // What the guest has actually paid carries over to the new total, so a
  // longer stay leaves a balance instead of staying "paid" for free. Stays
  // with no payment records fall back to the old total minus the old balance.
  const reservationPayments = asArray<unknown>(snapshot.payments)
    .map((payment) => asRecord(payment))
    .filter((payment) => payment.reservationId === reservationId);
  const paidAmount = reservationPayments.length
    ? netPaid(reservationPayments)
    : Math.max(
        0,
        Number(currentPayload.totalAmount ?? 0) -
          Number(currentPayload.balance ?? 0),
      );
  const { balance, paymentStatus } = summarizePaidAmount(
    pricing.total,
    paidAmount,
    String(currentPayload.paymentStatus ?? "pending"),
  );

  const pricingSnapshot = {
    nightlyRate: pricing.nightlyRate,
    nights: pricing.nights,
    subtotal: pricing.subtotal,
    taxRatePercent: pricing.taxRatePercent,
    taxAmount: pricing.taxAmount,
    total: pricing.total,
    paymentOption: pricing.paymentOption,
    depositPolicy: pricing.depositPolicy,
    depositValue: pricing.depositValue,
    dueNow: pricing.dueNow,
    remainingBalance: pricing.remainingBalance,
    capturedAt: now,
  };

  const reservation: Record<string, unknown> = {
    ...asRecord(currentPayload),
    ...patch,
    ...derivedLifecyclePatch,
    id: reservationId,
    propertyId,
    guestId: currentPayload.guestId,
    checkIn,
    checkOut,
    roomId,
    totalAmount: pricing.total,
    balance,
    paymentStatus,
    pricingSnapshot,
    notes:
      typeof patch.notes === "string"
        ? patch.notes
        : [
            typeof currentPayload.notes === "string"
              ? currentPayload.notes
              : "",
            `Stay reassigned on ${today} to ${roomPayload.name ?? roomId}.`,
          ]
            .filter(Boolean)
            .join(" "),
  };

  return { ok: true, reservation };
}

export async function persistReservationRow(
  client: PoolClient,
  reservation: Record<string, unknown>,
  bookingStatus: string,
  operationalStatus: string,
) {
  const id = String(reservation.id);
  await client.query(
    `UPDATE reservations
     SET booking_status = $1,
         operational_status = $2,
         check_in = $3::date,
         check_out = $4::date,
         room_id = $5,
         property_id = $6,
         payload = $7::jsonb
     WHERE id = $8`,
    [
      bookingStatus,
      operationalStatus,
      String(reservation.checkIn),
      String(reservation.checkOut),
      String(reservation.roomId),
      String(reservation.propertyId),
      JSON.stringify(reservation),
      id,
    ],
  );
}

export async function persistReservationStayUpdate(input: {
  reservationId: string;
  patch: Record<string, unknown>;
  organizationId: string;
}): Promise<
  | { ok: true; reservation: Record<string, unknown> }
  | { ok: false; status: number; message: string }
> {
  const { reservationId, patch, organizationId } = input;
  const merged = await mergeReservationStayPatch(
    reservationId,
    patch,
    organizationId,
  );
  if (!merged.ok) {
    return merged;
  }
  const reservation = merged.reservation;
  const bookingStatus = String(reservation.bookingStatus ?? "confirmed");
  const operationalStatus = String(
    reservation.operationalStatus ?? "not_started",
  );
  const affectsInventory =
    patch.checkIn !== undefined ||
    patch.checkOut !== undefined ||
    patch.roomId !== undefined ||
    operationalStatus === "cancelled" ||
    operationalStatus === "expired";
  try {
    await withTransaction(async (client) => {
      if (affectsInventory) {
        const lockOk = await syncReservationStayLock(client, {
          reservationId,
          roomId: String(reservation.roomId),
          checkIn: String(reservation.checkIn),
          checkOut: String(reservation.checkOut),
          active: !["cancelled", "expired"].includes(operationalStatus),
        });
        if (!lockOk) {
          throw new Error("ROOM_INVENTORY_CONFLICT");
        }
      }
      await persistReservationRow(
        client,
        reservation,
        bookingStatus,
        operationalStatus,
      );
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ROOM_INVENTORY_CONFLICT") {
      return {
        ok: false,
        status: 409,
        message: "That room is not available for the selected dates.",
      };
    }
    throw error;
  }
  return { ok: true, reservation };
}
