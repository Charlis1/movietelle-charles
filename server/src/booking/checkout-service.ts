import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";
import { todayISO } from "../lib/dates.js";
import { withoutAccessInstructions } from "../public/property-access.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";
import { isPhysicalRoomAvailable, validateStayDates } from "./availability.js";
import {
  convertHoldLockToReservation,
  expireActiveHoldLock,
  expireStaleHoldLocks,
  releaseActiveHoldLock,
  roomPassesInventorySoftChecks,
  tryInsertActiveHoldLock,
} from "./room-stay-locks.js";
import { processSimulatedPayment, type PaymentResult } from "./payment.js";
import { calculateStayPricing, toPricingSnapshot } from "./pricing.js";
import {
  bookingId,
  bookingReference,
  confirmationToken,
  guestPortalToken,
} from "./records.js";
import { assertHostAndPropertyBookable } from "../tenancy/property-marketplace-access.js";
import type { BeginBookingInput, SimulatedPaymentOutcome } from "./types.js";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

const PROCESSING_TIMEOUT_MS = 2 * 60_000;

type Queryable = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
};

function attemptProcessingIsFresh(attempt: JsonRecord): boolean {
  const raw = attempt.processingStartedAt;
  if (typeof raw !== "string") {
    return false;
  }
  const startedAt = Date.parse(raw);
  return (
    Number.isFinite(startedAt) && Date.now() - startedAt < PROCESSING_TIMEOUT_MS
  );
}

function endedAttemptMessage(attempt: JsonRecord): string {
  if (attempt.status === "EXPIRED") {
    return "Your room hold has expired. Choose your room again to restart the booking.";
  }
  if (attempt.status === "PAYMENT_FAILED") {
    return "Payment failed. No booking was created. Start a new booking to try again.";
  }
  if (attempt.status === "CANCELLED") {
    return "Payment was cancelled. No booking was created.";
  }
  return "This payment session has already been completed.";
}

async function loadAttemptForOrganization(
  attemptId: string,
  organizationId: string,
): Promise<JsonRecord | null> {
  const result = await pool.query<{ payload: JsonRecord }>(
    `SELECT ba.payload
     FROM booking_attempts ba
     JOIN properties p ON p.id = ba.payload->>'propertyId'
     WHERE ba.id = $1 AND p.organization_id = $2`,
    [attemptId, organizationId],
  );
  return result.rows[0]?.payload ?? null;
}

/**
 * Platform booking routes (`/book/:roomTypeId`) carry no host slug, so the
 * organization is derived from the record being booked/paid/released. When
 * a host storefront slug is sent it must match the derived organization.
 */
export async function organizationIdForRoomType(
  roomTypeId: string,
): Promise<string | null> {
  const result = await pool.query<{ organization_id: string }>(
    `SELECT p.organization_id
     FROM room_types rt
     JOIN properties p ON p.id = rt.property_id
     WHERE rt.id = $1`,
    [roomTypeId],
  );
  return result.rows[0]?.organization_id ?? null;
}

export async function organizationIdForAttempt(
  attemptId: string,
): Promise<string | null> {
  const result = await pool.query<{ organization_id: string }>(
    `SELECT p.organization_id
     FROM booking_attempts ba
     JOIN properties p ON p.id = ba.payload->>'propertyId'
     WHERE ba.id = $1`,
    [attemptId],
  );
  return result.rows[0]?.organization_id ?? null;
}

export async function organizationIdForHold(
  holdId: string,
): Promise<string | null> {
  const result = await pool.query<{ organization_id: string }>(
    `SELECT p.organization_id
     FROM booking_holds bh
     JOIN properties p ON p.id = bh.payload->>'propertyId'
     WHERE bh.id = $1`,
    [holdId],
  );
  return result.rows[0]?.organization_id ?? null;
}

/** Returns the already-committed booking for an attempt, if there is one. */
async function loadConfirmedAttemptResult(
  attempt: JsonRecord,
  organizationId: string,
): Promise<{
  ok: true;
  reservation: JsonRecord;
  confirmationToken: string;
} | null> {
  const reservationId =
    typeof attempt.reservationId === "string" ? attempt.reservationId : "";
  if (attempt.paymentState !== "SUCCEEDED" || !reservationId) {
    return null;
  }
  const result = await pool.query<{ payload: JsonRecord }>(
    `SELECT r.payload
     FROM reservations r
     JOIN properties p ON p.id = r.property_id
     WHERE r.id = $1 AND p.organization_id = $2`,
    [reservationId, organizationId],
  );
  const reservation = result.rows[0]?.payload;
  if (!reservation) {
    return null;
  }
  const token =
    typeof reservation.confirmationToken === "string"
      ? reservation.confirmationToken
      : typeof attempt.confirmationToken === "string"
        ? attempt.confirmationToken
        : "";
  if (!token) {
    return null;
  }
  return { ok: true, reservation, confirmationToken: token };
}

/**
 * Atomically claims an attempt. A stale PROCESSING claim (crashed request) is
 * reclaimable after PROCESSING_TIMEOUT_MS; a fresh one is not.
 */
async function claimAttemptForProcessing(
  attemptId: string,
  processingToken: string,
  startedAt: string,
): Promise<JsonRecord | null> {
  const staleBefore = new Date(
    Date.now() - PROCESSING_TIMEOUT_MS,
  ).toISOString();
  const result = await pool.query<{ payload: JsonRecord }>(
    `UPDATE booking_attempts
     SET payload = payload || jsonb_build_object(
       'paymentState', 'PROCESSING',
       'processingStartedAt', $2::text,
       'processingToken', $3::text,
       'updatedAt', $2::text
     )
     WHERE id = $1
       AND payload->>'status' = 'PENDING_PAYMENT'
       AND (
         COALESCE(payload->>'paymentState', 'PENDING') IN ('PENDING', 'FAILED')
         OR (
           payload->>'paymentState' = 'PROCESSING'
           AND COALESCE(payload->>'processingStartedAt', '') < $4
         )
       )
     RETURNING payload`,
    [attemptId, startedAt, processingToken, staleBefore],
  );
  return result.rows[0]?.payload ?? null;
}

/**
 * Writes an attempt result only while this request still owns the PROCESSING
 * claim. Returns null when another request has taken over or finalized it.
 */
async function finalizeAttemptIfOwned(
  queryable: Queryable,
  attempt: JsonRecord,
  processingToken: string,
  patch: JsonRecord,
): Promise<JsonRecord | null> {
  const next = { ...attempt, ...patch };
  const result = await queryable.query(
    `UPDATE booking_attempts
     SET payload = $2::jsonb
     WHERE id = $1
       AND payload->>'processingToken' = $3
       AND payload->>'paymentState' = 'PROCESSING'
     RETURNING payload`,
    [String(attempt.id), JSON.stringify(next), processingToken],
  );
  const row = result.rows[0] as { payload: JsonRecord } | undefined;
  return row?.payload ?? null;
}

export async function beginPublicBooking(
  input: BeginBookingInput,
  organizationId: string,
) {
  const data = await buildAppSnapshot(organizationId);
  const settings = asRecord(data.settings);
  const startedAt = new Date().toISOString();
  const currentDate = todayISO();
  const dates = validateStayDates(input.checkIn, input.checkOut, currentDate);
  if (!dates.valid) {
    return {
      ok: false as const,
      message: dates.message ?? "Invalid stay dates.",
    };
  }

  const roomTypes = asArray<JsonRecord>(data.roomTypes);
  const roomType = roomTypes.find((item) => item.id === input.roomTypeId);
  if (!roomType) {
    return {
      ok: false as const,
      message: "This room type is no longer available.",
    };
  }
  const propertyId = String(roomType.propertyId ?? "");
  const publication = await assertHostAndPropertyBookable(
    organizationId,
    propertyId,
  );
  if (!publication.ok) {
    return { ok: false as const, message: publication.message };
  }
  const capacity = Number(roomType.capacity ?? 0);
  if (capacity < input.adults + input.children) {
    return {
      ok: false as const,
      message: `This room type sleeps up to ${capacity} guests.`,
    };
  }

  const nightlyRate = Number(roomType.baseRate ?? 0);
  const pricing = calculateStayPricing({
    nightlyRate,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    settings: {
      taxRatePercent: Number(settings.taxRatePercent ?? 0),
      depositPolicy:
        settings.depositPolicy === "fixed" ? "fixed" : "percentage",
      depositValue: Number(settings.depositValue ?? 0),
    },
    paymentOption: input.paymentOption,
  });

  const availabilityData = {
    rooms: asArray<JsonRecord>(data.rooms).map((room) => ({
      id: String(room.id),
      roomTypeId: String(room.roomTypeId),
      status: String(room.status),
    })),
    reservations: asArray<JsonRecord>(data.reservations).map((reservation) => ({
      id: String(reservation.id),
      roomId: String(reservation.roomId),
      checkIn: String(reservation.checkIn),
      checkOut: String(reservation.checkOut),
      operationalStatus: String(reservation.operationalStatus ?? "not_started"),
    })),
    bookingHolds: asArray<JsonRecord>(data.bookingHolds).map((hold) => ({
      id: String(hold.id),
      roomId: String(hold.roomId),
      checkIn: String(hold.checkIn),
      checkOut: String(hold.checkOut),
      status: String(hold.status),
      expiresAt: String(hold.expiresAt),
    })),
    roomBlocks: asArray<JsonRecord>(data.roomBlocks ?? []).map((block) => ({
      roomId: String(block.roomId),
      from: String(block.from),
      to: String(block.to),
    })),
  };

  const candidateRooms = availabilityData.rooms.filter(
    (room) => room.roomTypeId === input.roomTypeId,
  );
  if (!candidateRooms.length) {
    return {
      ok: false as const,
      message:
        "No physical room is available for these dates. Another guest may have just booked it.",
    };
  }

  const holdMinutes = Math.max(1, Number(settings.holdMinutes ?? 15));
  const expiresAt = new Date(Date.now() + holdMinutes * 60_000).toISOString();
  const holdId = bookingId("hold");
  const attemptId = bookingId("attempt");
  const attemptTemplate = {
    id: attemptId,
    holdId,
    roomTypeId: roomType.id,
    propertyId: roomType.propertyId,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    adults: input.adults,
    children: input.children,
    guest: input.guest,
    additionalGuests: input.additionalGuests,
    specialRequests: input.specialRequests,
    paymentOption: input.paymentOption,
    method: input.method,
    pricing: toPricingSnapshot(pricing, startedAt),
    status: "PENDING_PAYMENT",
    paymentState: "PENDING",
    reservationId: null,
    confirmationToken: null,
    createdAt: startedAt,
    updatedAt: startedAt,
  };

  const acquired = await withTransaction(async (client) => {
    await expireStaleHoldLocks(client);
    for (const candidate of candidateRooms) {
      await client.query(`SELECT id FROM rooms WHERE id = $1 FOR UPDATE`, [
        candidate.id,
      ]);
      const softOk = await roomPassesInventorySoftChecks(
        client,
        candidate.id,
        input.checkIn,
        input.checkOut,
      );
      if (!softOk) {
        continue;
      }
      if (
        !isPhysicalRoomAvailable(
          availabilityData,
          candidate.id,
          input.checkIn,
          input.checkOut,
          startedAt,
        )
      ) {
        continue;
      }
      const lockInserted = await tryInsertActiveHoldLock(client, {
        roomId: candidate.id,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        holdId,
        expiresAt,
      });
      if (!lockInserted) {
        continue;
      }
      const hold = {
        id: holdId,
        roomTypeId: roomType.id,
        propertyId: roomType.propertyId,
        roomId: candidate.id,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        createdAt: startedAt,
        expiresAt,
        status: "active",
      };
      const attempt = { ...attemptTemplate };
      await client.query(
        `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [hold.id, JSON.stringify(hold)],
      );
      await client.query(
        `INSERT INTO booking_attempts (id, payload) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [attempt.id, JSON.stringify(attempt)],
      );
      return { attempt, hold };
    }
    return null;
  });

  if (!acquired) {
    return {
      ok: false as const,
      message:
        "No physical room is available for these dates. Another guest may have just booked it.",
    };
  }

  return { ok: true as const, ...acquired };
}

export async function releasePublicHold(
  holdId: string,
  organizationId: string,
) {
  const data = await buildAppSnapshot(organizationId);
  const hold = asArray<JsonRecord>(data.bookingHolds).find(
    (item) => item.id === holdId,
  );
  if (!hold || hold.status !== "active") {
    return { ok: false as const, message: "Hold not found." };
  }
  const next = { ...hold, status: "released" };
  await withTransaction(async (client) => {
    await releaseActiveHoldLock(client, holdId);
    await client.query(
      `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
      [holdId, JSON.stringify(next)],
    );
  });
  return { ok: true as const, hold: next };
}

function chargeTransactionId(attemptId: string): string {
  return `txn_attempt_${attemptId}`;
}

/**
 * One durable charge record per attempt. It is written before the gateway
 * call, so a reclaimed stale attempt can never charge the guest twice.
 */
async function loadChargeTransaction(
  attemptId: string,
): Promise<JsonRecord | null> {
  const result = await pool.query<{ payload: JsonRecord }>(
    `SELECT payload FROM payment_transactions WHERE id = $1`,
    [chargeTransactionId(attemptId)],
  );
  return result.rows[0]?.payload ?? null;
}

export interface BookingConfirmPayload {
  guest: JsonRecord;
  reservation: JsonRecord;
  payment: JsonRecord;
  transaction: JsonRecord;
  attemptId: string;
  holdId: string;
  now: string;
}

export async function processPublicBookingPayment(
  attemptId: string,
  outcome: SimulatedPaymentOutcome,
  organizationId: string,
) {
  const storedAttempt = await loadAttemptForOrganization(
    attemptId,
    organizationId,
  );
  if (!storedAttempt) {
    return {
      ok: false as const,
      message: "This payment session was not found.",
    };
  }

  const existingResult = await loadConfirmedAttemptResult(
    storedAttempt,
    organizationId,
  );
  if (existingResult) {
    return existingResult;
  }
  if (
    storedAttempt.paymentState === "PROCESSING" &&
    attemptProcessingIsFresh(storedAttempt)
  ) {
    return {
      ok: false as const,
      message: "This payment is already being processed. Please wait.",
    };
  }
  if (storedAttempt.status !== "PENDING_PAYMENT") {
    return {
      ok: false as const,
      message: endedAttemptMessage(storedAttempt),
    };
  }

  const data = await buildAppSnapshot(organizationId);
  const holds = asArray<JsonRecord>(data.bookingHolds);
  const hold = holds.find((item) => item.id === storedAttempt.holdId);

  const processingAt = new Date().toISOString();
  const processingToken = crypto.randomUUID();
  const claimedAttempt = await claimAttemptForProcessing(
    attemptId,
    processingToken,
    processingAt,
  );
  if (!claimedAttempt) {
    const current = await loadAttemptForOrganization(attemptId, organizationId);
    const raced = current
      ? await loadConfirmedAttemptResult(current, organizationId)
      : null;
    if (raced) {
      return raced;
    }
    if (current?.paymentState === "PROCESSING") {
      return {
        ok: false as const,
        message: "This payment is already being processed. Please wait.",
      };
    }
    return {
      ok: false as const,
      message: current
        ? endedAttemptMessage(current)
        : "This payment session was not found.",
    };
  }

  const attempt = claimedAttempt;
  const holdActive =
    hold && hold.status === "active" && String(hold.expiresAt) > processingAt;

  if (!hold || !holdActive) {
    const expiredAt = new Date().toISOString();
    const finalized = await withTransaction(async (client) => {
      const owned = await finalizeAttemptIfOwned(
        client,
        attempt,
        processingToken,
        {
          status: "EXPIRED",
          paymentState: "FAILED",
          updatedAt: expiredAt,
        },
      );
      if (!owned) {
        return false;
      }
      if (hold) {
        await expireActiveHoldLock(client, String(hold.id));
        await client.query(
          `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)
           ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
          [hold.id, JSON.stringify({ ...hold, status: "expired" })],
        );
      }
      return true;
    });
    if (!finalized) {
      const current = await loadAttemptForOrganization(
        attemptId,
        organizationId,
      );
      const raced = current
        ? await loadConfirmedAttemptResult(current, organizationId)
        : null;
      if (raced) {
        return raced;
      }
    }
    return {
      ok: false as const,
      message:
        "Your room hold has expired. Choose your room again to restart the booking.",
    };
  }

  const pricing = asRecord(attempt.pricing);
  const dueNow = Number(pricing.dueNow ?? 0);
  const chargeId = chargeTransactionId(attemptId);
  const existingCharge = await loadChargeTransaction(attemptId);
  let result: PaymentResult;

  if (existingCharge) {
    const state = String(existingCharge.state ?? "");
    if (state === "PROCESSING") {
      return {
        ok: false as const,
        message:
          "This payment is still being reconciled. Please contact the property before trying again.",
      };
    }
    result = {
      state:
        state === "SUCCEEDED"
          ? "SUCCEEDED"
          : state === "CANCELLED"
            ? "CANCELLED"
            : "FAILED",
      reference: String(existingCharge.reference ?? ""),
      processedAt: String(
        existingCharge.processedAt ?? new Date().toISOString(),
      ),
    };
  } else {
    const intent = {
      id: chargeId,
      attemptId,
      reservationId: null,
      kind: "charge",
      state: "PROCESSING",
      amount: dueNow,
      method: attempt.method,
      reference: "",
      createdAt: new Date().toISOString(),
      note: "Charge in progress.",
    };
    const claimedCharge = await pool.query(
      `INSERT INTO payment_transactions (id, payload) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [chargeId, JSON.stringify(intent)],
    );
    if (!claimedCharge.rowCount) {
      return {
        ok: false as const,
        message: "This payment is already being processed. Please wait.",
      };
    }
    result = await processSimulatedPayment({
      attemptId,
      amount: dueNow,
      currency: "PHP",
      method: attempt.method as BeginBookingInput["method"],
      description: `Movietelle stay · ${attempt.checkIn} to ${attempt.checkOut}`,
      outcome,
    });
    await pool.query(
      `UPDATE payment_transactions
       SET payload = payload || $2::jsonb
       WHERE id = $1`,
      [
        chargeId,
        JSON.stringify({
          state: result.state,
          reference: result.reference,
          processedAt: result.processedAt,
          note:
            result.state === "SUCCEEDED"
              ? "Charge captured."
              : "Simulated payment did not complete.",
        }),
      ],
    );
  }

  if (result.state !== "SUCCEEDED") {
    const transaction = {
      id: chargeId,
      attemptId: attempt.id,
      reservationId: null,
      kind: "charge",
      state: result.state,
      amount: dueNow,
      method: attempt.method,
      reference: result.reference,
      createdAt: result.processedAt,
      note: "Simulated payment did not complete.",
    };
    const failedAttempt = await withTransaction(async (client) => {
      const owned = await finalizeAttemptIfOwned(
        client,
        attempt,
        processingToken,
        {
          status: result.state === "CANCELLED" ? "CANCELLED" : "PAYMENT_FAILED",
          paymentState: result.state,
          updatedAt: result.processedAt,
        },
      );
      if (!owned) {
        return null;
      }
      await releaseActiveHoldLock(client, String(hold.id));
      await client.query(
        `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [hold.id, JSON.stringify({ ...hold, status: "released" })],
      );
      await client.query(
        `INSERT INTO payment_transactions (id, payload) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [transaction.id, JSON.stringify(transaction)],
      );
      return owned;
    });
    if (!failedAttempt) {
      const current = await loadAttemptForOrganization(
        attemptId,
        organizationId,
      );
      const raced = current
        ? await loadConfirmedAttemptResult(current, organizationId)
        : null;
      if (raced) {
        return raced;
      }
      return {
        ok: false as const,
        message: current
          ? endedAttemptMessage(current)
          : "This payment session was not found.",
      };
    }
    return {
      ok: false as const,
      message:
        result.state === "CANCELLED"
          ? "Payment was cancelled. Your card was not charged and the room hold has been released."
          : "Payment failed. No booking was created and the room hold has been released. You can try again.",
      transaction,
      attempt: failedAttempt,
      hold: { ...hold, status: "released" },
    };
  }

  const confirmedAt = new Date().toISOString();
  const availabilityData = {
    rooms: asArray<JsonRecord>(data.rooms).map((room) => ({
      id: String(room.id),
      roomTypeId: String(room.roomTypeId),
      status: String(room.status),
    })),
    reservations: asArray<JsonRecord>(data.reservations).map((reservation) => ({
      id: String(reservation.id),
      roomId: String(reservation.roomId),
      checkIn: String(reservation.checkIn),
      checkOut: String(reservation.checkOut),
      operationalStatus: String(reservation.operationalStatus ?? "not_started"),
    })),
    bookingHolds: holds.map((item) => ({
      id: String(item.id),
      roomId: String(item.roomId),
      checkIn: String(item.checkIn),
      checkOut: String(item.checkOut),
      status: String(item.status),
      expiresAt: String(item.expiresAt),
    })),
    roomBlocks: asArray<JsonRecord>(data.roomBlocks ?? []).map((block) => ({
      roomId: String(block.roomId),
      from: String(block.from),
      to: String(block.to),
    })),
  };

  const roomStillAvailable =
    String(hold.expiresAt) > confirmedAt &&
    isPhysicalRoomAvailable(
      availabilityData,
      String(hold.roomId),
      String(attempt.checkIn),
      String(attempt.checkOut),
      confirmedAt,
      String(hold.id),
    );

  if (!roomStillAvailable) {
    const expiredAt = new Date().toISOString();
    const finalized = await withTransaction(async (client) => {
      const owned = await finalizeAttemptIfOwned(
        client,
        attempt,
        processingToken,
        {
          status: "EXPIRED",
          paymentState: "FAILED",
          updatedAt: expiredAt,
        },
      );
      if (!owned) {
        return null;
      }
      await expireActiveHoldLock(client, String(hold.id));
      await client.query(
        `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [hold.id, JSON.stringify({ ...hold, status: "expired" })],
      );
      return owned;
    });
    if (!finalized) {
      const current = await loadAttemptForOrganization(
        attemptId,
        organizationId,
      );
      const raced = current
        ? await loadConfirmedAttemptResult(current, organizationId)
        : null;
      if (raced) {
        return raced;
      }
    }
    return {
      ok: false as const,
      message:
        "The room became unavailable before confirmation. No booking was created.",
    };
  }

  const guestInput = asRecord(attempt.guest);
  const normalizedEmail = String(guestInput.email ?? "")
    .trim()
    .toLowerCase();
  const guests = asArray<JsonRecord>(data.guests);
  const existingGuest = guests.find(
    (guest) =>
      String(guest.email ?? "")
        .trim()
        .toLowerCase() === normalizedEmail,
  );
  const guest = existingGuest
    ? {
        ...existingGuest,
        fullName: guestInput.fullName,
        phone: guestInput.phone,
        address: guestInput.address,
        city: guestInput.city,
        country: guestInput.country,
      }
    : {
        id: bookingId("guest"),
        fullName: guestInput.fullName,
        email: guestInput.email,
        phone: guestInput.phone,
        address: guestInput.address,
        city: guestInput.city,
        country: guestInput.country,
        idType: null,
        idNumber: null,
        idSubmittedAt: null,
        createdAt: confirmedAt,
        tags: ["Direct booking"],
      };

  const reservations = asArray<JsonRecord>(data.reservations);
  const code = bookingReference(reservations);
  const portalToken = guestPortalToken(reservations);
  const confirmation = confirmationToken(reservations);
  const paymentOption =
    attempt.paymentOption === "deposit" ? "deposit" : "full";
  const totalAmount = Number(pricing.total ?? 0);
  const remainingBalance = Number(pricing.remainingBalance ?? 0);
  // A deposit that covers the whole stay is a full payment.
  const paymentStatus =
    paymentOption === "deposit" && remainingBalance > 0 ? "partial" : "paid";

  const payment = {
    id: bookingId("pay"),
    reservationId: "",
    amount: dueNow,
    method: attempt.method,
    status: paymentStatus,
    paidAt: result.processedAt,
    reference: result.reference,
    refundedAmount: 0,
  };
  const reservation = {
    id: bookingId("res"),
    code,
    token: portalToken,
    guestId: guest.id,
    propertyId: attempt.propertyId,
    roomId: hold.roomId,
    checkIn: attempt.checkIn,
    checkOut: attempt.checkOut,
    adults: attempt.adults,
    children: attempt.children,
    bookingStatus: "confirmed",
    lifecycleStatus: "CONFIRMED",
    paymentStatus,
    totalAmount,
    balance: remainingBalance,
    confirmationToken: confirmation,
    pricingSnapshot: pricing,
    paymentSnapshot: {
      method: attempt.method,
      option: paymentOption,
      amountPaid: dueNow,
      remainingBalance,
      status: paymentStatus,
      reference: result.reference,
      paidAt: result.processedAt,
    },
    specialRequests: attempt.specialRequests,
    additionalGuests: attempt.additionalGuests,
    registrationStatus: "not_started",
    operationalStatus: "not_started",
    arrivalConfirmedAt: null,
    checkedInAt: null,
    checkedOutAt: null,
    accessReleasedAt: null,
    notes: attempt.specialRequests,
    createdAt: confirmedAt,
  };
  payment.reservationId = reservation.id;

  const transaction = {
    id: chargeId,
    attemptId: attempt.id,
    reservationId: reservation.id,
    kind: "charge",
    state: "SUCCEEDED",
    amount: dueNow,
    method: attempt.method,
    reference: result.reference,
    createdAt: result.processedAt,
    note:
      paymentOption === "deposit"
        ? "Deposit collected. Remaining balance due later."
        : "Full payment collected.",
  };

  let confirmedAttempt: JsonRecord = {
    ...attempt,
    status: "CONFIRMED",
    paymentState: "SUCCEEDED",
    reservationId: reservation.id,
    confirmationToken: confirmation,
    updatedAt: confirmedAt,
  };
  const convertedHold = { ...hold, status: "converted" };

  const activityItem = {
    id: bookingId("act"),
    type: "payment",
    title: "Direct booking confirmed",
    description: `${guest.fullName} booked ${code} · ${attempt.checkIn} to ${attempt.checkOut}.`,
    at: confirmedAt,
    reservationId: reservation.id,
  };

  try {
    await withTransaction(async (client) => {
      await expireStaleHoldLocks(client);
      const lockConverted = await convertHoldLockToReservation(client, {
        holdId: String(hold.id),
        reservationId: String(reservation.id),
      });
      if (!lockConverted) {
        throw new Error("ROOM_INVENTORY_CONFLICT");
      }
      const run = (text: string, params?: unknown[]) =>
        client.query(text, params);
      const saveGuestTx = async (row: JsonRecord) => {
        const guestId = String(row.id);
        await run(
          `INSERT INTO guests (id, organization_id, payload)
           VALUES ($1, $2, $3::jsonb)
           ON CONFLICT (id) DO UPDATE
           SET payload = guests.payload || EXCLUDED.payload
           WHERE guests.organization_id = EXCLUDED.organization_id`,
          [guestId, organizationId, JSON.stringify(row)],
        );
      };
      const saveReservationTx = async (row: JsonRecord) => {
        await run(
          `INSERT INTO reservations (
       id, token, guest_id, property_id, room_id, check_in, check_out,
       booking_status, operational_status, payload
     ) VALUES ($1, $2, $3, $4, $5, $6::date, $7::date, $8, $9, $10::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       token = EXCLUDED.token,
       booking_status = EXCLUDED.booking_status,
       operational_status = EXCLUDED.operational_status,
       payload = EXCLUDED.payload`,
          [
            row.id,
            row.token,
            row.guestId,
            row.propertyId,
            row.roomId,
            row.checkIn,
            row.checkOut,
            row.bookingStatus,
            row.operationalStatus,
            JSON.stringify(row),
          ],
        );
      };
      const savePaymentTx = async (row: JsonRecord) => {
        await run(
          `INSERT INTO payments (id, reservation_id, payload) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       reservation_id = EXCLUDED.reservation_id,
       payload = EXCLUDED.payload`,
          [row.id, row.reservationId, JSON.stringify(row)],
        );
      };
      const saveTransactionTx = async (row: JsonRecord) => {
        await run(
          `INSERT INTO payment_transactions (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
          [row.id, JSON.stringify(row)],
        );
      };
      const saveAttemptTx = async (row: JsonRecord) => {
        const finalized = await finalizeAttemptIfOwned(
          client,
          attempt,
          processingToken,
          row,
        );
        if (!finalized) {
          throw new Error("ATTEMPT_ALREADY_FINALIZED");
        }
        confirmedAttempt = finalized;
      };
      const saveHoldTx = async (row: JsonRecord) => {
        await run(
          `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
          [row.id, JSON.stringify(row)],
        );
      };
      const saveActivityTx = async (row: JsonRecord) => {
        await run(
          `INSERT INTO activities (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
          [row.id, JSON.stringify(row)],
        );
      };

      await saveGuestTx(guest);
      await saveReservationTx(reservation);
      await savePaymentTx(payment);
      await saveTransactionTx(transaction);
      await saveAttemptTx(confirmedAttempt);
      await saveHoldTx(convertedHold);
      await saveActivityTx(activityItem);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (
      message === "ROOM_INVENTORY_CONFLICT" ||
      message === "ATTEMPT_ALREADY_FINALIZED"
    ) {
      const current = await loadAttemptForOrganization(
        attemptId,
        organizationId,
      );
      const raced = current
        ? await loadConfirmedAttemptResult(current, organizationId)
        : null;
      if (raced) {
        return raced;
      }
      if (message === "ROOM_INVENTORY_CONFLICT") {
        const expiredAt = new Date().toISOString();
        await withTransaction(async (client) => {
          const owned = await finalizeAttemptIfOwned(
            client,
            attempt,
            processingToken,
            {
              status: "EXPIRED",
              paymentState: "FAILED",
              updatedAt: expiredAt,
            },
          );
          if (!owned) {
            return;
          }
          await expireActiveHoldLock(client, String(hold.id));
          await client.query(
            `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)
             ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
            [hold.id, JSON.stringify({ ...hold, status: "expired" })],
          );
        });
        return {
          ok: false as const,
          message:
            "The room became unavailable before confirmation. No booking was created.",
        };
      }
      return {
        ok: false as const,
        message:
          current?.paymentState === "PROCESSING"
            ? "This payment is already being processed. Please wait."
            : current
              ? endedAttemptMessage(current)
              : "This payment session was not found.",
      };
    }
    throw error;
  }

  const payload: BookingConfirmPayload = {
    guest,
    reservation,
    payment,
    transaction,
    attemptId: String(attempt.id),
    holdId: String(hold.id),
    now: confirmedAt,
  };

  return {
    ok: true as const,
    reservation,
    confirmationToken: confirmation,
    confirm: payload,
    attempt: confirmedAttempt,
    hold: convertedHold,
  };
}

export async function getPublicBookingConfirmation(token: string) {
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false as const, message: "Invalid confirmation link." };
  }

  const reservationRow = await pool.query<{
    reservation_payload: Record<string, unknown>;
    guest_payload: Record<string, unknown>;
    property_payload: Record<string, unknown>;
    room_payload: Record<string, unknown>;
    reservation_id: string;
    organization_id: string;
  }>(
    `SELECT
       r.id AS reservation_id,
       r.payload AS reservation_payload,
       g.payload AS guest_payload,
       p.payload AS property_payload,
       rm.payload AS room_payload,
       p.organization_id
     FROM reservations r
     JOIN guests g ON g.id = r.guest_id
     JOIN properties p ON p.id = r.property_id
       AND g.organization_id = p.organization_id
     JOIN rooms rm ON rm.id = r.room_id
     WHERE r.payload->>'confirmationToken' = $1`,
    [trimmed],
  );

  const row = reservationRow.rows[0];
  if (!row) {
    return { ok: false as const, message: "Confirmation not found." };
  }

  const reservation = {
    ...row.reservation_payload,
    id: row.reservation_id,
  };
  const guest = row.guest_payload;
  const property = withoutAccessInstructions(row.property_payload);
  const room = row.room_payload;

  const paymentRow = await pool.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM payments
     WHERE reservation_id = $1
     ORDER BY (payload->>'paidAt') DESC NULLS LAST, id DESC
     LIMIT 1`,
    [row.reservation_id],
  );
  const payment = paymentRow.rows[0]?.payload ?? null;

  const settingsRow = await pool.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM app_settings WHERE id = $1`,
    [row.organization_id],
  );
  const settings = asRecord(settingsRow.rows[0]?.payload);

  return {
    ok: true as const,
    reservation,
    guest,
    property,
    room,
    payment,
    cancellationPolicy: String(settings.cancellationPolicy ?? ""),
  };
}
