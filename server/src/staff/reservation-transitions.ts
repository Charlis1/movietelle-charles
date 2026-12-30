import { STAFF_READINESS_STATUSES } from "../admin/resource-validation.js";
import { isReservationExpired } from "../guest/booking-errors.js";
import { updateRoomReadinessInOrganization } from "../repositories/admin-resources.js";
import { loadPropertyPayload } from "../repositories/staff-properties.js";
import {
  loadStaffReservation,
  ReservationTransitionConflict,
  saveConfirmArrival,
  saveReservationAndRegistration,
  type StaffReservationRow,
} from "../repositories/staff-reservations.js";
import {
  createRegistrationDownloadUrl,
  isRegistrationDocumentKeyForToken,
} from "../storage.js";
import { evaluateAccessEligibility } from "./access-eligibility.js";
import { applyStaffCheckout } from "./apply-checkout.js";
import {
  computePasscodeValidityWindow,
  generateNumericPasscode,
  getTtlockClient,
  parseTtlockLockId,
  TtlockApiError,
} from "../integrations/ttlock/index.js";

async function revokeReservationPasscode(
  row: StaffReservationRow,
): Promise<void> {
  const client = getTtlockClient();
  const lockId = parseTtlockLockId(row.room_payload?.ttlockLockId);
  const keyboardPwdId = row.reservation_payload.accessPasscodeId;
  if (
    !client ||
    lockId === null ||
    typeof keyboardPwdId !== "number" ||
    !Number.isInteger(keyboardPwdId)
  ) {
    return;
  }
  try {
    await client.deletePasscode({ lockId, keyboardPwdId });
  } catch (error) {
    console.warn("ttlock passcode revoke failed", {
      reservationId: row.reservation_id,
      lockId,
      keyboardPwdId,
      error,
    });
  }
}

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
  room: Record<string, unknown>;
};

type StaffCheckoutResult = {
  reservation: Record<string, unknown>;
  checkOut: Record<string, unknown>;
  room: Record<string, unknown>;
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

async function persistTransition(input: {
  row: StaffReservationRow;
  reservation: Record<string, unknown>;
  operationalStatus: string;
  registration?: Record<string, unknown> | null;
  registrationStatus?: string;
}) {
  await saveReservationAndRegistration({
    row: input.row,
    reservation: input.reservation,
    operationalStatus: input.operationalStatus,
    registration: input.registration,
    registrationStatusToSet: input.registrationStatus ?? "submitted",
    expectedRegistrationStatus:
      input.row.registration_status ?? registrationStatus(input.row),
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

    await persistTransition({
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

    await persistTransition({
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
    if (
      row.operational_status === "ready_for_arrival" ||
      row.operational_status === "checked_in" ||
      row.operational_status === "checked_out"
    ) {
      return failure(
        409,
        "Access has already been released or the guest has already arrived.",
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

    const releaseConditions =
      propertyPayload.releaseConditions &&
      typeof propertyPayload.releaseConditions === "object"
        ? (propertyPayload.releaseConditions as Record<string, unknown>)
        : {};
    const requireIdentityReviewed =
      releaseConditions.requireIdentityReviewed !== false;
    const currentRegStatus = registrationStatus(row);

    if (requireIdentityReviewed && currentRegStatus !== "approved") {
      return failure(
        409,
        "Identification must be approved before access can be released.",
      );
    }

    const eligibility = evaluateAccessEligibility({
      propertyPayload,
      reservationPayload: {
        ...row.reservation_payload,
        registrationStatus: currentRegStatus,
      },
    });
    if (!eligibility.allowed) {
      return failure(
        409,
        eligibility.reasons.join(" ") || "Access cannot be released yet.",
      );
    }

    const releasedAt = new Date().toISOString();
    let passcodeFields: Record<string, unknown> = {};
    const ttlockClient = getTtlockClient();
    const lockId = parseTtlockLockId(row.room_payload?.ttlockLockId);
    if (ttlockClient && lockId !== null) {
      let window;
      try {
        window = computePasscodeValidityWindow(
          row.reservation_payload.checkIn,
          row.reservation_payload.checkOut,
        );
      } catch (error) {
        return failure(
          400,
          error instanceof Error
            ? error.message
            : "Reservation booking hours are invalid for door lock access.",
        );
      }
      const passcode = generateNumericPasscode(6);
      const codeLabel = String(
        row.reservation_payload.code ?? row.reservation_id,
      );
      try {
        const created = await ttlockClient.createCustomPasscode({
          lockId,
          passcode,
          name: `Movietelle ${codeLabel}`.slice(0, 50),
          startDateMs: window.startDateMs,
          endDateMs: window.endDateMs,
        });
        passcodeFields = {
          accessPasscode: created.passcode,
          accessPasscodeId: created.keyboardPwdId,
          accessPasscodeValidFrom: new Date(created.startDateMs).toISOString(),
          accessPasscodeValidUntil: new Date(created.endDateMs).toISOString(),
          accessPasscodeProvider: "ttlock",
        };
      } catch (error) {
        console.error("ttlock passcode creation failed", error);
        const detail =
          error instanceof TtlockApiError ? ` (${error.message})` : "";
        return failure(
          502,
          `Unable to provision smart lock passcode via TTLock gateway${detail}.`,
        );
      }
    }

    const reservation = {
      ...row.reservation_payload,
      ...passcodeFields,
      registrationStatus: currentRegStatus,
      operationalStatus: "ready_for_arrival",
      accessReleasedAt: releasedAt,
    };

    await persistTransition({
      row,
      reservation,
      operationalStatus: "ready_for_arrival",
      registration: row.registration_payload,
      registrationStatus: currentRegStatus,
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

    await revokeReservationPasscode(row);

    const updatedAt = new Date().toISOString();
    const reservation = {
      ...row.reservation_payload,
      registrationStatus: "in_progress",
      operationalStatus: "in_progress",
      accessReleasedAt: null,
      accessPasscode: null,
      accessPasscodeId: null,
      accessPasscodeValidFrom: null,
      accessPasscodeValidUntil: null,
      accessPasscodeProvider: null,
    };
    const registration = row.registration_payload
      ? {
          ...row.registration_payload,
          status: "in_progress",
          reviewNote: note,
          updatedAt,
        }
      : null;

    await persistTransition({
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

    await saveConfirmArrival({
      row,
      operationalStatus: "checked_in",
      reservation,
      roomPayload,
    });

    return {
      ok: true,
      data: { reservation, checkIn, room: { ...roomPayload, id: row.room_id } },
    };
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

    const { reservation, checkOut, room } = await applyStaffCheckout(row);
    await revokeReservationPasscode(row);
    return { ok: true, data: { reservation, checkOut, room } };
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

export async function updateStaffRoomReadiness(input: {
  roomId: string;
  organizationId: string;
  status: unknown;
  readinessNote?: unknown;
}): Promise<TransitionResult<{ room: Record<string, unknown> }>> {
  if (
    typeof input.status !== "string" ||
    !STAFF_READINESS_STATUSES.has(input.status)
  ) {
    return failure(
      400,
      "Room readiness status must be ready, cleaning, maintenance, or occupied.",
    );
  }
  if (
    input.readinessNote !== undefined &&
    (typeof input.readinessNote !== "string" ||
      input.readinessNote.length > 300)
  ) {
    return failure(400, "Readiness note must be under 300 characters.");
  }
  try {
    const room = await updateRoomReadinessInOrganization({
      roomId: input.roomId,
      organizationId: input.organizationId,
      status: input.status,
      readinessNote:
        typeof input.readinessNote === "string"
          ? input.readinessNote.trim()
          : undefined,
    });
    if (!room) {
      return failure(404, "Room not found.");
    }
    return { ok: true, data: { room } };
  } catch (error) {
    console.error("staff room readiness update failed", error);
    return failure(500, "Unable to update room readiness right now.");
  }
}
