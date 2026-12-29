import { isReservationExpired } from "../guest/booking-errors.js";
import { withTransaction } from "../db/with-transaction.js";
import {
  createRegistrationDownloadUrl,
  isRegistrationDocumentKeyForToken,
} from "../storage.js";
import {
  evaluateAccessEligibility,
  loadPropertyPayload,
} from "./access-eligibility.js";
import { applyStaffCheckout } from "./apply-checkout.js";
import {
  loadStaffReservation,
  type StaffReservationRow,
} from "./reservation-query.js";

export type TransitionResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: { message: string } };

type ReservationRegistrationResult = {
  reservation: Record<string, unknown>;
  registration: Record<string, unknown> | null;
};

type ConfirmArrivalResult = {
  reservation: Record<string, unknown>;
  checkIn: Record<string, unknown>;
};

type StaffCheckoutResult = {
  reservation: Record<string, unknown>;
  checkOut: Record<string, unknown>;
};

type IdDocumentResult = {
  downloadUrl: string;
  documentName: string;
};

function failure(status: number, message: string): TransitionResult<never> {
  return { ok: false, status, error: { message } };
}

function identificationPayload(
  row: StaffReservationRow,
): Record<string, unknown> | null {
  const payload = row.registration_payload;
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const identification = payload.identification;
  return identification && typeof identification === "object"
    ? (identification as Record<string, unknown>)
    : null;
}

function registrationStatus(row: StaffReservationRow): string {
  const fromReservation = row.reservation_payload.registrationStatus;
  return typeof fromReservation === "string"
    ? fromReservation
    : (row.registration_status ?? "not_started");
}

class ReservationTransitionConflict extends Error {}

async function saveReservationAndRegistration(input: {
  row: StaffReservationRow;
  reservation: Record<string, unknown>;
  operationalStatus: string;
  registration?: Record<string, unknown> | null;
  registrationStatus?: string;
}) {
  await withTransaction(async (client) => {
    // Optimistic guard: only apply the transition if the row is still in the
    // state this request loaded. Concurrent desk actions otherwise overwrite
    // each other.
    const updated = await client.query(
      `UPDATE reservations
       SET operational_status = $1, payload = $2::jsonb
       WHERE id = $3 AND operational_status = $4
       RETURNING id`,
      [
        input.operationalStatus,
        JSON.stringify(input.reservation),
        input.row.reservation_id,
        input.row.operational_status,
      ],
    );
    if (updated.rowCount === 0) {
      throw new ReservationTransitionConflict();
    }
    if (input.registration && input.row.registration_id) {
      const registration = await client.query(
        `UPDATE registrations
         SET status = $1, payload = $2::jsonb, updated_at = now()
         WHERE id = $3 AND status = $4
         RETURNING id`,
        [
          input.registrationStatus ?? "submitted",
          JSON.stringify(input.registration),
          input.row.registration_id,
          input.row.registration_status ?? registrationStatus(input.row),
        ],
      );
      if (registration.rowCount === 0) {
        throw new ReservationTransitionConflict();
      }
    }
  });
}

export async function markUnderReview(
  reservationId: string,
  organizationId: string,
): Promise<TransitionResult<ReservationRegistrationResult>> {
  try {
    const row = await loadStaffReservation(reservationId, organizationId);
    if (!row) {
      return failure(404, "Reservation not found.");
    }
    if (isReservationExpired(row.booking_status, row.operational_status)) {
      return failure(410, "This reservation has expired.");
    }
    if (registrationStatus(row) !== "submitted") {
      return failure(409, "Only submitted registrations can enter review.");
    }

    const updatedAt = new Date().toISOString();
    const reservation = {
      ...row.reservation_payload,
      registrationStatus: "under_review",
      operationalStatus: "under_review",
    };
    const registration = row.registration_payload
      ? {
          ...row.registration_payload,
          status: "under_review",
          reviewNote: "Pending staff verification.",
          updatedAt,
        }
      : null;

    await saveReservationAndRegistration({
      row,
      reservation,
      operationalStatus: "under_review",
      registration,
      registrationStatus: "under_review",
    });

    return { ok: true, data: { reservation, registration } };
  } catch (error) {
    if (error instanceof ReservationTransitionConflict) {
      return failure(409, "This reservation changed. Reload it and try again.");
    }
    console.error("staff under-review failed", error);
    return failure(500, "Unable to update this reservation right now.");
  }
}

export async function approveIdentification(
  reservationId: string,
  organizationId: string,
): Promise<TransitionResult<ReservationRegistrationResult>> {
  try {
    const row = await loadStaffReservation(reservationId, organizationId);
    if (!row) {
      return failure(404, "Reservation not found.");
    }
    if (isReservationExpired(row.booking_status, row.operational_status)) {
      return failure(410, "This reservation has expired.");
    }
    if (registrationStatus(row) !== "under_review") {
      return failure(409, "Only registrations under review can be approved.");
    }

    const approvedAt = new Date().toISOString();
    const reservation = {
      ...row.reservation_payload,
      registrationStatus: "approved",
      operationalStatus: "under_review",
    };
    const registration = row.registration_payload
      ? {
          ...row.registration_payload,
          status: "approved",
          reviewNote: null,
          identityReviewedAt: approvedAt,
          updatedAt: approvedAt,
        }
      : null;

    await saveReservationAndRegistration({
      row,
      reservation,
      operationalStatus: "under_review",
      registration,
      registrationStatus: "approved",
    });

    return { ok: true, data: { reservation, registration } };
  } catch (error) {
    if (error instanceof ReservationTransitionConflict) {
      return failure(409, "This reservation changed. Reload it and try again.");
    }
    console.error("staff approve failed", error);
    return failure(500, "Unable to approve identification right now.");
  }
}

export async function releaseAccess(
  reservationId: string,
  organizationId: string,
): Promise<TransitionResult<ReservationRegistrationResult>> {
  try {
    const row = await loadStaffReservation(reservationId, organizationId);
    if (!row) {
      return failure(404, "Reservation not found.");
    }
    if (isReservationExpired(row.booking_status, row.operational_status)) {
      return failure(410, "This reservation has expired.");
    }
    if (registrationStatus(row) !== "approved") {
      return failure(
        409,
        "Identification must be approved before access can be released.",
      );
    }
    if (row.operational_status !== "under_review") {
      return failure(
        409,
        "Access can only be released for registrations awaiting release.",
      );
    }

    const propertyId = String(row.reservation_payload.propertyId ?? "");
    const propertyPayload =
      propertyId && organizationId
        ? await loadPropertyPayload(propertyId, organizationId)
        : null;
    if (!propertyPayload) {
      return failure(500, "Property details are unavailable.");
    }

    const eligibility = evaluateAccessEligibility({
      propertyPayload,
      reservationPayload: {
        ...row.reservation_payload,
        registrationStatus: "approved",
      },
    });
    if (!eligibility.allowed) {
      return failure(
        409,
        eligibility.reasons.join(" ") || "Access cannot be released yet.",
      );
    }

    const releasedAt = new Date().toISOString();
    const reservation = {
      ...row.reservation_payload,
      registrationStatus: "approved",
      operationalStatus: "ready_for_arrival",
      accessReleasedAt: releasedAt,
    };

    await saveReservationAndRegistration({
      row,
      reservation,
      operationalStatus: "ready_for_arrival",
      registration: row.registration_payload,
      registrationStatus: "approved",
    });

    return {
      ok: true,
      data: { reservation, registration: row.registration_payload },
    };
  } catch (error) {
    if (error instanceof ReservationTransitionConflict) {
      return failure(409, "This reservation changed. Reload it and try again.");
    }
    console.error("staff release-access failed", error);
    return failure(500, "Unable to release access right now.");
  }
}

export async function rejectIdentity(
  reservationId: string,
  organizationId: string,
  noteInput: unknown,
): Promise<TransitionResult<ReservationRegistrationResult>> {
  const note = typeof noteInput === "string" ? noteInput.trim() : "";
  if (note.length < 10) {
    return failure(
      400,
      "Add a short note (at least 10 characters) so the guest knows what to fix.",
    );
  }
  try {
    const row = await loadStaffReservation(reservationId, organizationId);
    if (!row) {
      return failure(404, "Reservation not found.");
    }
    if (isReservationExpired(row.booking_status, row.operational_status)) {
      return failure(410, "This reservation has expired.");
    }
    if (registrationStatus(row) !== "under_review") {
      return failure(409, "Only registrations under review can be sent back.");
    }

    const updatedAt = new Date().toISOString();
    const reservation = {
      ...row.reservation_payload,
      registrationStatus: "in_progress",
      operationalStatus: "in_progress",
      accessReleasedAt: null,
    };
    const registration = row.registration_payload
      ? {
          ...row.registration_payload,
          status: "in_progress",
          reviewNote: note,
          updatedAt,
        }
      : null;

    await saveReservationAndRegistration({
      row,
      reservation,
      operationalStatus: "in_progress",
      registration,
      registrationStatus: "in_progress",
    });

    return { ok: true, data: { reservation, registration } };
  } catch (error) {
    if (error instanceof ReservationTransitionConflict) {
      return failure(409, "This reservation changed. Reload it and try again.");
    }
    console.error("staff reject-identity failed", error);
    return failure(500, "Unable to return this registration right now.");
  }
}

export async function confirmArrival(
  reservationId: string,
  organizationId: string,
): Promise<TransitionResult<ConfirmArrivalResult>> {
  try {
    const row = await loadStaffReservation(reservationId, organizationId);
    if (!row) {
      return failure(404, "Reservation not found.");
    }
    if (isReservationExpired(row.booking_status, row.operational_status)) {
      return failure(410, "This reservation has expired.");
    }
    if (row.operational_status !== "ready_for_arrival") {
      return failure(
        409,
        "Arrival can only be confirmed when access is ready.",
      );
    }

    const confirmedAt = new Date().toISOString();
    const reservation = {
      ...row.reservation_payload,
      operationalStatus: "checked_in",
      lifecycleStatus: "CHECKED_IN",
      arrivalConfirmedAt: confirmedAt,
      checkedInAt: confirmedAt,
    };
    const roomPayload = {
      ...row.room_payload,
      status: "occupied",
      readinessNote: "Guest in house",
    };
    const checkIn = {
      id: `cin-${row.reservation_id}-${Date.now()}`,
      reservationId: row.reservation_id,
      confirmedAt,
      confirmedBy: "Front desk · You",
      method: "Mobile link",
      accessReleased: true,
      notes: "Arrival confirmed from the operations queue.",
    };

    await withTransaction(async (client) => {
      const updated = await client.query(
        `UPDATE reservations
         SET operational_status = $1, payload = $2::jsonb
         WHERE id = $3 AND operational_status = $4
         RETURNING id`,
        [
          "checked_in",
          JSON.stringify(reservation),
          row.reservation_id,
          row.operational_status,
        ],
      );
      if (updated.rowCount === 0) {
        throw new ReservationTransitionConflict();
      }
      await client.query(`UPDATE rooms SET payload = $1::jsonb WHERE id = $2`, [
        JSON.stringify(roomPayload),
        row.room_id,
      ]);
    });

    return { ok: true, data: { reservation, checkIn } };
  } catch (error) {
    if (error instanceof ReservationTransitionConflict) {
      return failure(409, "This reservation changed. Reload it and try again.");
    }
    console.error("staff confirm-arrival failed", error);
    return failure(500, "Unable to confirm arrival right now.");
  }
}

export async function checkoutReservation(
  reservationId: string,
  organizationId: string,
): Promise<TransitionResult<StaffCheckoutResult>> {
  try {
    const row = await loadStaffReservation(reservationId, organizationId);
    if (!row) {
      return failure(404, "Reservation not found.");
    }
    if (isReservationExpired(row.booking_status, row.operational_status)) {
      return failure(410, "This reservation has expired.");
    }
    if (row.operational_status !== "checked_in") {
      return failure(409, "Check-out is only available for checked-in guests.");
    }

    const { reservation, checkOut } = await applyStaffCheckout(row);
    return { ok: true, data: { reservation, checkOut } };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "RESERVATION_TRANSITION_CONFLICT"
    ) {
      return failure(409, "This reservation changed. Reload it and try again.");
    }
    console.error("staff checkout failed", error);
    return failure(500, "Unable to complete check-out right now.");
  }
}

export async function getIdDocumentDownloadUrl(
  reservationId: string,
  organizationId: string,
): Promise<TransitionResult<IdDocumentResult>> {
  try {
    const row = await loadStaffReservation(reservationId, organizationId);
    if (!row?.registration_payload) {
      return failure(404, "Registration not found for this reservation.");
    }
    const identification = identificationPayload(row);
    const documentKey = identification?.documentKey;
    if (typeof documentKey !== "string" || !documentKey) {
      return failure(404, "No uploaded ID document for this registration.");
    }
    const documentName =
      typeof identification?.documentName === "string" &&
      identification.documentName.length > 0
        ? identification.documentName
        : "guest-id";
    if (
      !isRegistrationDocumentKeyForToken(documentKey, row.reservation_token)
    ) {
      return failure(404, "No uploaded ID document for this registration.");
    }
    const downloadUrl = await createRegistrationDownloadUrl(
      documentKey,
      row.reservation_token,
    );
    return { ok: true, data: { downloadUrl, documentName } };
  } catch (error) {
    console.error("staff id-document download failed", error);
    return failure(500, "Unable to prepare ID document download.");
  }
}
