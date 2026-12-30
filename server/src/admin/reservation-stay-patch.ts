import type { PoolClient } from "pg";
import { asArray, asRecord } from "../lib/unknown.js";
import {
  isPhysicalRoomAvailable,
  validateStayWindow,
  type SnapshotForAvailability,
} from "../booking/availability.js";
import { calculateStayPricing } from "../booking/pricing.js";
import { DEFAULT_MINIMUM_BOOKING_HOURS, todayISO } from "../lib/dates.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";
import { netPaid, summarizePaidAmount } from "./payment-summary.js";
import {
  findReservationStayForOrganization,
  findRoomForStay,
  findRoomTypePayload,
  updateReservationRow,
} from "../repositories/admin-reservation-stay.js";
import {
  expireStaleHoldLocks,
  syncReservationStayLock,
} from "../repositories/booking-room-locks.js";
import { runInTransaction } from "../repositories/shared-transaction.js";
import { loadStaffReservation } from "../repositories/staff-reservations.js";
import {
  getTtlockClient,
  parseTtlockLockId,
} from "../integrations/ttlock/index.js";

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
  const row = await findReservationStayForOrganization(
    reservationId,
    organizationId,
  );
  if (!row) {
    return { ok: false, status: 404, message: "Reservation not found." };
  }

  const currentPayload: Record<string, unknown> = {
    ...row.payload,
    id: reservationId,
    propertyId: row.payload.propertyId ?? row.property_id,
    roomId: row.payload.roomId ?? row.room_id,
    checkIn: row.payload.checkIn ?? row.check_in,
    checkOut: row.payload.checkOut ?? row.check_out,
    operationalStatus: row.payload.operationalStatus ?? row.operational_status,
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
        accessPasscode: null,
        accessPasscodeId: null,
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
  const checkInChanged = checkIn !== String(currentPayload.checkIn);
  const snapshot = await buildAppSnapshot(organizationId);
  const minimumHours = Number(
    (snapshot.settings as Record<string, unknown> | undefined)?.minimumHours ??
      DEFAULT_MINIMUM_BOOKING_HOURS,
  );
  // Allow reassigning room or extending check-out on a late-arriving stay whose
  // original check-in time is already in the past, while still blocking past
  // check-outs and any new check-in moved into the past.
  const dates = validateStayWindow(
    checkIn,
    checkOut,
    checkInChanged ? today : undefined,
    minimumHours,
  );
  if (!dates.valid) {
    return {
      ok: false,
      status: 400,
      message: dates.message ?? "Invalid stay times.",
    };
  }
  if (!checkInChanged && checkOut < today) {
    return {
      ok: false,
      status: 400,
      message: "Check-out cannot be in the past.",
    };
  }

  const roomRow = await findRoomForStay(roomId);
  if (!roomRow) {
    return { ok: false, status: 400, message: "Room not found." };
  }
  if (roomRow.property_id !== propertyId) {
    return {
      ok: false,
      status: 400,
      message: "Room must belong to the same property as the reservation.",
    };
  }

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

  const roomPayload = roomRow.payload;
  // The public checkout sells the room type, so stay edits must price from
  // the same rate instead of the physical room's override.
  const roomTypePayload = asRecord(
    await findRoomTypePayload(String(roomPayload.roomTypeId ?? "")),
  );
  const hourlyRate = Number(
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
    hourlyRate,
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
    hourlyRate: pricing.hourlyRate,
    hours: pricing.hours,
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

  if (
    previousRow &&
    (operationalStatus === "cancelled" || operationalStatus === "expired")
  ) {
    const ttlockClient = getTtlockClient();
    const lockId = parseTtlockLockId(previousRow.room_payload?.ttlockLockId);
    const keyboardPwdId = previousRow.reservation_payload.accessPasscodeId;
    if (
      ttlockClient &&
      lockId !== null &&
      typeof keyboardPwdId === "number" &&
      Number.isInteger(keyboardPwdId) &&
      keyboardPwdId > 0
    ) {
      try {
        await ttlockClient.deletePasscode(lockId, keyboardPwdId);
      } catch (error) {
        console.error(
          "ttlock passcode revocation failed on admin cancel/expire",
          error,
        );
      }
    }
  }
  return { ok: true, reservation };
}

export async function persistReservationRow(
  client: PoolClient,
  reservation: Record<string, unknown>,
  bookingStatus: string,
  operationalStatus: string,
) {
  await updateReservationRow(
    client,
    reservation,
    bookingStatus,
    operationalStatus,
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
  const previousRow =
    patch.operationalStatus === "cancelled" ||
    patch.operationalStatus === "expired"
      ? await loadStaffReservation(reservationId, organizationId)
      : null;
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
    await runInTransaction(async (client) => {
      if (affectsInventory) {
        await expireStaleHoldLocks(client);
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
  if (
    previousRow &&
    (operationalStatus === "cancelled" || operationalStatus === "expired")
  ) {
    const ttlockClient = getTtlockClient();
    const lockId = parseTtlockLockId(previousRow.room_payload?.ttlockLockId);
    const keyboardPwdId = previousRow.reservation_payload.accessPasscodeId;
    if (
      ttlockClient &&
      lockId !== null &&
      typeof keyboardPwdId === "number" &&
      Number.isInteger(keyboardPwdId) &&
      keyboardPwdId > 0
    ) {
      try {
        await ttlockClient.deletePasscode(lockId, keyboardPwdId);
      } catch (error) {
        console.error(
          "ttlock passcode revocation failed on admin cancel/expire",
          error,
        );
      }
    }
  }
  return { ok: true, reservation };
}
