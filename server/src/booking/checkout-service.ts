import { DEFAULT_MINIMUM_BOOKING_HOURS, todayISO } from "../lib/dates.js";
import { withoutAccessInstructions } from "../public/property-access.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";
import { isPhysicalRoomAvailable, validateStayWindow } from "./availability.js";
import { asArray, asRecord } from "../lib/unknown.js";
import {
  cancelPendingAttemptsForHold,
  claimAttemptForProcessing as claimAttemptForProcessingRow,
  claimChargeTransaction,
  findAttemptPayloadForOrganization,
  findChargeTransaction,
  findConfirmationByToken,
  findLatestPaymentForReservation,
  findOrganizationIdForAttempt,
  findOrganizationIdForHold,
  findOrganizationIdForRoomType,
  findReservationPayloadForOrganization,
  findSettingsPayload,
  finalizeAttemptIfOwned,
  lockRoomForUpdate,
  patchChargeTransaction,
  upsertActivityPayload,
  upsertAttemptPayload,
  upsertGuestWithMerge,
  upsertHoldPayload,
  upsertPaymentPayload,
  upsertPaymentTransactionPayload,
  upsertReservationPayload,
  type JsonRecord,
} from "../repositories/booking-checkout.js";
import {
  convertHoldLockToReservation,
  countActiveHoldsForHolder,
  expireActiveHoldLock,
  expireStaleHoldLocks,
  extendActiveHoldLock,
  releaseActiveHoldLock,
  roomPassesInventorySoftChecks,
  tryInsertActiveHoldLock,
} from "../repositories/booking-room-locks.js";
import { runInTransaction } from "../repositories/shared-transaction.js";
import { isReservationExpired } from "../guest/booking-errors.js";
import { holdHolder, holdLimitReached } from "./hold-limits.js";
import { processSimulatedPayment, type PaymentResult } from "./payment.js";
import {
  calculateStayPricing,
  depositIsAvailable,
  toPricingSnapshot,
} from "./pricing.js";
import {
  bookingId,
  bookingReference,
  confirmationToken,
  guestPortalToken,
} from "./records.js";
import { assertHostAndPropertyBookable } from "../tenancy/property-marketplace-access.js";
import type { BeginBookingInput, SimulatedPaymentOutcome } from "./types.js";

const PROCESSING_TIMEOUT_MS = 2 * 60_000;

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
  return findAttemptPayloadForOrganization(attemptId, organizationId);
}

/**
 * Platform booking routes (`/book/:roomTypeId`) carry no host slug, so the
 * organization is derived from the record being booked/paid/released. When
 * a host storefront slug is sent it must match the derived organization.
 */
export async function organizationIdForRoomType(
  roomTypeId: string,
): Promise<string | null> {
  return findOrganizationIdForRoomType(roomTypeId);
}

export async function organizationIdForAttempt(
  attemptId: string,
): Promise<string | null> {
  return findOrganizationIdForAttempt(attemptId);
}

export async function getPublicBookingAttempt(
  attemptId: string,
  organizationId: string,
): Promise<JsonRecord | null> {
  return loadAttemptForOrganization(attemptId, organizationId);
}

export async function organizationIdForHold(
  holdId: string,
): Promise<string | null> {
  return findOrganizationIdForHold(holdId);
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
  const reservation = await findReservationPayloadForOrganization(
    reservationId,
    organizationId,
  );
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
  return claimAttemptForProcessingRow(
    attemptId,
    startedAt,
    processingToken,
    staleBefore,
  );
}

export async function beginPublicBooking(
  input: BeginBookingInput,
  organizationId: string,
  clientIpKey: string,
) {
  const data = await buildAppSnapshot(organizationId);
  const settings = asRecord(data.settings);
  const startedAt = new Date().toISOString();
  const currentDate = todayISO();
  const minimumHours = Number(
    settings.minimumHours ?? DEFAULT_MINIMUM_BOOKING_HOURS,
  );
  const dates = validateStayWindow(
    input.checkIn,
    input.checkOut,
    currentDate,
    minimumHours,
  );
  if (!dates.valid) {
    return {
      ok: false as const,
      message: dates.message ?? "Invalid stay times.",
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

  const hourlyRate = Number(roomType.baseRate ?? 0);
  const pricingSettings = {
    taxRatePercent: Number(settings.taxRatePercent ?? 0),
    depositPolicy: (settings.depositPolicy === "fixed"
      ? "fixed"
      : "percentage") as "fixed" | "percentage",
    depositValue: Number(settings.depositValue ?? 0),
  };
  const pricing = calculateStayPricing({
    hourlyRate,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    settings: pricingSettings,
    paymentOption: input.paymentOption,
  });
  if (
    input.paymentOption === "deposit" &&
    !depositIsAvailable(pricing.total, pricingSettings)
  ) {
    return {
      ok: false as const,
      message: "A deposit is not available for this stay. Choose full payment.",
    };
  }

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

  const holder = holdHolder(input.guest.email, clientIpKey);
  const acquired = await runInTransaction(async (client) => {
    const activeHolds = await countActiveHoldsForHolder(client, holder);
    if (holdLimitReached(activeHolds)) {
      return "hold_limit" as const;
    }
    await expireStaleHoldLocks(client);
    for (const candidate of candidateRooms) {
      await lockRoomForUpdate(client, candidate.id);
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
        holder,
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
      await upsertHoldPayload(client, hold);
      await upsertAttemptPayload(client, attempt);
      return { attempt, hold };
    }
    return null;
  });

  if (acquired === "hold_limit") {
    return {
      ok: false as const,
      reason: "hold_limit" as const,
      message: `You already have the most rooms you can hold at once. Finish or cancel a checkout, or try again in ${holdMinutes} minutes.`,
    };
  }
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
  const now = new Date().toISOString();
  const next = { ...hold, status: "released" };
  await runInTransaction(async (client) => {
    await releaseActiveHoldLock(client, holdId);
    await upsertHoldPayload(client, next);
    await cancelPendingAttemptsForHold(client, holdId, now);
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
  return findChargeTransaction(chargeTransactionId(attemptId));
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
    const expiredHold = hold ? { ...hold, status: "expired" } : undefined;
    const finalized = await runInTransaction(async (client) => {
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
      if (hold) {
        await expireActiveHoldLock(client, String(hold.id));
        await upsertHoldPayload(client, { ...hold, status: "expired" });
      }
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
        "Your room hold has expired. Choose your room again to restart the booking.",
      attempt: finalized ?? undefined,
      hold: expiredHold,
    };
  }

  // Pin the active hold through the payment processing window so an in-flight
  // gateway call cannot race with hold expiration after capturing funds.
  const extendedExpiresAt = new Date(
    Math.max(
      Date.parse(String(hold.expiresAt)),
      Date.now() + PROCESSING_TIMEOUT_MS,
    ),
  ).toISOString();
  const holdExtended = await runInTransaction((client) =>
    extendActiveHoldLock(client, String(hold.id), extendedExpiresAt),
  );
  if (!holdExtended) {
    const expiredAt = new Date().toISOString();
    const expiredHold = { ...hold, status: "expired" };
    const finalized = await runInTransaction(async (client) => {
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
      await upsertHoldPayload(client, expiredHold);
      return owned;
    });
    return {
      ok: false as const,
      message:
        "Your room hold has expired. Choose your room again to restart the booking.",
      attempt: finalized ?? undefined,
      hold: expiredHold,
    };
  }
  const activeHold: JsonRecord = { ...hold, expiresAt: extendedExpiresAt };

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
    const claimedCharge = await claimChargeTransaction(intent);
    if (!claimedCharge) {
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
    await patchChargeTransaction(chargeId, {
      state: result.state,
      reference: result.reference,
      processedAt: result.processedAt,
      note:
        result.state === "SUCCEEDED"
          ? "Charge captured."
          : "Simulated payment did not complete.",
    });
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
    const failedAttempt = await runInTransaction(async (client) => {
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
      await upsertHoldPayload(client, { ...hold, status: "released" });
      await upsertPaymentTransactionPayload(client, transaction);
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
    String(activeHold.expiresAt) > confirmedAt &&
    isPhysicalRoomAvailable(
      availabilityData,
      String(activeHold.roomId),
      String(attempt.checkIn),
      String(attempt.checkOut),
      confirmedAt,
      String(activeHold.id),
    );

  if (!roomStillAvailable) {
    const expiredAt = new Date().toISOString();
    const expiredHold = { ...activeHold, status: "expired" };
    const refundTransaction = {
      id: bookingId("txn"),
      attemptId: attempt.id,
      reservationId: null,
      kind: "refund",
      state: "REFUND_PENDING",
      amount: dueNow,
      method: attempt.method,
      reference: `RF-${result.reference || String(attempt.id).slice(-6)}`,
      createdAt: expiredAt,
      note: "Automatic refund pending because the room became unavailable before confirmation.",
    };
    const finalized = await runInTransaction(async (client) => {
      const owned = await finalizeAttemptIfOwned(
        client,
        attempt,
        processingToken,
        {
          status: "EXPIRED",
          paymentState: "REFUND_PENDING",
          updatedAt: expiredAt,
        },
      );
      if (!owned) {
        return null;
      }
      await expireActiveHoldLock(client, String(activeHold.id));
      await upsertHoldPayload(client, expiredHold);
      await upsertPaymentTransactionPayload(client, refundTransaction);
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
        "The room became unavailable before confirmation. No booking was created and a refund has been queued.",
      attempt: finalized ?? undefined,
      hold: expiredHold,
      transaction: refundTransaction,
    };
  }

  // Always create an isolated guest record for unauthenticated public checkouts
  // so unverified email addresses can never read or overwrite another guest's profile.
  const guestInput = asRecord(attempt.guest);
  const guest = {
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
  const portalToken = guestPortalToken();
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
    await runInTransaction(async (client) => {
      await expireStaleHoldLocks(client);
      const lockConverted = await convertHoldLockToReservation(client, {
        holdId: String(hold.id),
        reservationId: String(reservation.id),
      });
      if (!lockConverted) {
        throw new Error("ROOM_INVENTORY_CONFLICT");
      }
      await upsertGuestWithMerge(client, guest, organizationId);
      await upsertReservationPayload(client, reservation);
      await upsertPaymentPayload(client, payment);
      await upsertPaymentTransactionPayload(client, transaction);
      const finalized = await finalizeAttemptIfOwned(
        client,
        attempt,
        processingToken,
        confirmedAttempt,
      );
      if (!finalized) {
        throw new Error("ATTEMPT_ALREADY_FINALIZED");
      }
      confirmedAttempt = finalized;
      await upsertHoldPayload(client, convertedHold);
      await upsertActivityPayload(client, activityItem);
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
        const expiredHold = { ...activeHold, status: "expired" };
        const refundTransaction = {
          id: bookingId("txn"),
          attemptId: attempt.id,
          reservationId: null,
          kind: "refund",
          state: "REFUND_PENDING",
          amount: dueNow,
          method: attempt.method,
          reference: `RF-${result.reference || String(attempt.id).slice(-6)}`,
          createdAt: expiredAt,
          note: "Automatic refund pending because room inventory lock conversion failed.",
        };
        const finalized = await runInTransaction(async (client) => {
          const owned = await finalizeAttemptIfOwned(
            client,
            attempt,
            processingToken,
            {
              status: "EXPIRED",
              paymentState: "REFUND_PENDING",
              updatedAt: expiredAt,
            },
          );
          if (!owned) {
            return null;
          }
          await expireActiveHoldLock(client, String(activeHold.id));
          await upsertHoldPayload(client, expiredHold);
          await upsertPaymentTransactionPayload(client, refundTransaction);
          return owned;
        });
        return {
          ok: false as const,
          message:
            "The room became unavailable before confirmation. No booking was created and a refund has been queued.",
          attempt: finalized ?? undefined,
          hold: expiredHold,
          transaction: refundTransaction,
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

  const row = await findConfirmationByToken(trimmed);
  if (
    !row ||
    isReservationExpired(row.booking_status, row.operational_status)
  ) {
    return { ok: false as const, message: "Confirmation not found." };
  }

  const { notes: _internalNotes, ...safeReservationPayload } =
    row.reservation_payload;
  const reservation = {
    ...safeReservationPayload,
    id: row.reservation_id,
  };
  const {
    idType: _idType,
    idNumber: _idNumber,
    idSubmittedAt: _idSubmittedAt,
    tags: _tags,
    ...guest
  } = row.guest_payload;
  const property = withoutAccessInstructions(row.property_payload);
  const room = row.room_payload;

  const payment = await findLatestPaymentForReservation(row.reservation_id);
  const settings = asRecord(await findSettingsPayload(row.organization_id));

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
