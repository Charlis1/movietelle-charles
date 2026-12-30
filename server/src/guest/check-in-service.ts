import { completeReservationCheckout } from "../repositories/shared-reservation-checkout.js";
import {
  loadCheckInRow,
  type CheckInRow,
} from "../repositories/guest-check-in.js";
import { saveSubmittedRegistration } from "../repositories/guest-registrations.js";
import { insertHostReview } from "../public/host-reviews.js";
import { propertyForGuest } from "../public/property-access.js";
import {
  createRegistrationUploadUrl,
  MAX_REGISTRATION_UPLOAD_BYTES,
  registrationDocumentKey,
} from "../storage.js";
import {
  bookingErrorMessages,
  isReservationExpired,
  normalizeToken,
  type BookingErrorCode,
} from "./booking-errors.js";
import { parseRegistrationInput } from "./registration-input.js";

export type ServiceResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      error: { code: BookingErrorCode; message: string };
    };

export type CheckInContext = {
  reservation: Record<string, unknown>;
  guest: unknown;
  property: Record<string, unknown>;
  room: unknown;
  registration: Record<string, unknown> | null;
};

export type IdUploadPresign = {
  uploadUrl: string;
  key: string;
  documentName: string;
};

export type GuestCheckOut = {
  id: string;
  reservationId: string;
  completedAt: string;
  completedBy: string;
  inventoryConfirmed: boolean;
  notes: string;
};

export type CheckOutResult = {
  reservation: Record<string, unknown>;
  checkOut: GuestCheckOut;
};

const allowedUploadTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const EDITABLE_REGISTRATION_STATUSES = new Set(["not_started", "in_progress"]);
const LOCKED_OPERATIONAL_STATUSES = new Set([
  "under_review",
  "ready_for_arrival",
  "checked_in",
  "checked_out",
]);

function failure<T>(
  status: number,
  code: BookingErrorCode,
  message: string,
): ServiceResult<T> {
  return { ok: false, status, error: { code, message } };
}

function registrationLifecycleStatus(row: {
  reservation_payload: Record<string, unknown>;
  registration_payload: Record<string, unknown> | null;
}): string {
  const fromReservation = row.reservation_payload.registrationStatus;
  if (typeof fromReservation === "string" && fromReservation) {
    return fromReservation;
  }
  const fromRegistration = row.registration_payload?.status;
  if (typeof fromRegistration === "string" && fromRegistration) {
    return fromRegistration;
  }
  return "not_started";
}

function registrationIsEditable(row: {
  reservation_payload: Record<string, unknown>;
  registration_payload: Record<string, unknown> | null;
  operational_status: string;
}): boolean {
  return (
    EDITABLE_REGISTRATION_STATUSES.has(registrationLifecycleStatus(row)) &&
    !LOCKED_OPERATIONAL_STATUSES.has(row.operational_status)
  );
}

async function loadActiveCheckInRow(
  rawToken: string,
): Promise<ServiceResult<CheckInRow>> {
  const token = normalizeToken(rawToken);
  if (!token) {
    return failure(400, "invalid", bookingErrorMessages.invalid);
  }

  const row = await loadCheckInRow(token);
  if (!row) {
    return failure(404, "invalid", bookingErrorMessages.invalid);
  }
  if (isReservationExpired(row.booking_status, row.operational_status)) {
    return failure(410, "expired", bookingErrorMessages.expired);
  }
  return { ok: true, data: row };
}

export async function getCheckInContext(
  rawToken: string,
): Promise<ServiceResult<CheckInContext>> {
  try {
    const rowResult = await loadActiveCheckInRow(rawToken);
    if (!rowResult.ok) {
      return rowResult;
    }
    const row = rowResult.data;
    const { notes: _internalNotes, ...safeReservation } =
      row.reservation_payload;
    const guestPayload =
      row.guest_payload && typeof row.guest_payload === "object"
        ? (row.guest_payload as Record<string, unknown>)
        : {};
    const {
      idType: _idType,
      idNumber: _idNumber,
      idSubmittedAt: _idSubmittedAt,
      tags: _tags,
      ...safeGuest
    } = guestPayload;
    return {
      ok: true,
      data: {
        reservation: safeReservation,
        guest: safeGuest,
        property: propertyForGuest(
          row.property_payload,
          row.reservation_payload,
        ),
        room: row.room_payload,
        registration: row.registration_payload,
      },
    };
  } catch (error) {
    console.error("check-in context failed", error);
    return failure(500, "invalid", "Unable to load this check-in link.");
  }
}

export async function submitRegistration(
  rawToken: string,
  body: unknown,
): Promise<ServiceResult<Record<string, unknown>>> {
  try {
    const token = normalizeToken(rawToken);
    if (!token) {
      return failure(400, "invalid", bookingErrorMessages.invalid);
    }

    const registration = (body ?? {}) as Record<string, unknown>;
    const parsed = parseRegistrationInput(registration, token);

    if (!parsed.ok) {
      return failure(
        400,
        "invalid",
        `Please check your registration details (${parsed.field}).`,
      );
    }
    if (typeof registration.reservationId !== "string") {
      return failure(400, "invalid", bookingErrorMessages.invalid);
    }

    if (normalizeToken(String(registration.token ?? "")) !== token) {
      return failure(400, "invalid", bookingErrorMessages.invalid);
    }

    const rowResult = await loadActiveCheckInRow(token);
    if (!rowResult.ok) {
      return rowResult;
    }
    const row = rowResult.data;

    if (!registrationIsEditable(row)) {
      return failure(
        409,
        "invalid",
        "This registration can no longer be changed. Contact the property for help.",
      );
    }

    if (registration.reservationId !== row.reservation_id) {
      return failure(400, "invalid", bookingErrorMessages.invalid);
    }

    const input = parsed.value;
    const submittedAt = new Date().toISOString();
    // Never let the body choose the row id: it could collide with another
    // reservation's registration.
    const registrationId =
      typeof row.registration_payload?.id === "string"
        ? row.registration_payload.id
        : `reg-${row.reservation_id}`;
    // Built only from validated fields: the browser can't set the id,
    // status or review note, or add fields staff pages don't expect.
    const confirmed: Record<string, unknown> = {
      id: registrationId,
      reservationId: row.reservation_id,
      token,
      primaryGuest: input.primaryGuest,
      occupants: input.occupants,
      identification: input.identification,
      agreements: input.agreements,
      status: "submitted",
      submittedAt,
      updatedAt: submittedAt,
      reviewNote: null,
    };

    const updatedReservation = {
      ...row.reservation_payload,
      registrationStatus: "submitted",
      operationalStatus: "submitted",
    };

    await saveSubmittedRegistration({
      registrationId,
      reservationId: row.reservation_id,
      token,
      registrationStatus: "submitted",
      registration: confirmed,
      submittedAt,
      reservationStatus: "submitted",
      reservation: updatedReservation,
      guestFields: {
        fullName: input.primaryGuest.fullName,
        email: input.primaryGuest.email,
        phone: input.primaryGuest.phone,
        address: input.primaryGuest.address,
        city: input.primaryGuest.city,
        country: input.primaryGuest.country,
        idType: input.identification.type,
        idNumber: input.identification.number,
        idSubmittedAt: submittedAt,
      },
      organizationId: row.organization_id,
    });

    return { ok: true, data: confirmed };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "RESERVATION_TRANSITION_CONFLICT"
    ) {
      return failure(
        409,
        "invalid",
        "This registration can no longer be changed. Contact the property for help.",
      );
    }
    console.error("registration submit failed", error);
    return failure(500, "invalid", "Unable to submit registration right now.");
  }
}

export async function prepareIdUpload(
  rawToken: string,
  body: unknown,
): Promise<ServiceResult<IdUploadPresign>> {
  try {
    const token = normalizeToken(rawToken);
    if (!token) {
      return failure(400, "invalid", bookingErrorMessages.invalid);
    }

    const uploadBody = (body ?? {}) as {
      contentType?: string;
      fileName?: string;
      contentLength?: unknown;
      sizeBytes?: unknown;
    };
    const contentType =
      typeof uploadBody.contentType === "string"
        ? uploadBody.contentType.trim()
        : "";
    const fileName =
      typeof uploadBody.fileName === "string" ? uploadBody.fileName.trim() : "";

    const rawLength = uploadBody.contentLength ?? uploadBody.sizeBytes;
    let contentLength: number | undefined;
    if (rawLength !== undefined && rawLength !== null) {
      const parsedLength = Number(rawLength);
      if (
        !Number.isSafeInteger(parsedLength) ||
        parsedLength <= 0 ||
        parsedLength > MAX_REGISTRATION_UPLOAD_BYTES
      ) {
        return failure(
          400,
          "invalid",
          "ID file must be between 1 byte and 10 MB.",
        );
      }
      contentLength = parsedLength;
    }

    if (!fileName) {
      return failure(400, "invalid", "Please choose an ID file to upload.");
    }

    if (!allowedUploadTypes.has(contentType)) {
      return failure(400, "invalid", "Upload a PDF, JPEG, or PNG image.");
    }

    const rowResult = await loadActiveCheckInRow(token);
    if (!rowResult.ok) {
      return rowResult;
    }
    const row = rowResult.data;

    if (!registrationIsEditable(row)) {
      return failure(
        409,
        "invalid",
        "This registration can no longer be changed. Contact the property for help.",
      );
    }

    const key = registrationDocumentKey(token, fileName);
    const uploadUrl = await createRegistrationUploadUrl({
      key,
      contentType,
      contentLength,
    });

    return {
      ok: true,
      data: {
        uploadUrl,
        key,
        documentName: fileName,
      },
    };
  } catch (error) {
    console.error("id upload presign failed", error);
    return failure(500, "invalid", "Unable to prepare ID upload right now.");
  }
}

export async function completeGuestCheckout(
  rawToken: string,
  body: unknown,
): Promise<ServiceResult<CheckOutResult>> {
  try {
    const token = normalizeToken(rawToken);
    if (!token) {
      return failure(400, "invalid", bookingErrorMessages.invalid);
    }

    const checkOutBody = (body ?? {}) as {
      notes?: string;
      inventoryConfirmed?: boolean;
      hostReview?: { rating?: number; comment?: string };
    };
    const notes =
      typeof checkOutBody.notes === "string"
        ? checkOutBody.notes.slice(0, 500)
        : "";
    const inventoryConfirmed = checkOutBody.inventoryConfirmed === true;
    const reviewRating = Number(checkOutBody.hostReview?.rating);
    const reviewComment =
      typeof checkOutBody.hostReview?.comment === "string"
        ? checkOutBody.hostReview.comment.trim().slice(0, 500)
        : "";

    const rowResult = await loadActiveCheckInRow(token);
    if (!rowResult.ok) {
      return rowResult;
    }
    const row = rowResult.data;

    if (row.operational_status !== "checked_in") {
      return failure(
        409,
        "invalid",
        "Check-out is only available after you have checked in.",
      );
    }

    const completedAt = new Date().toISOString();
    const updatedReservation: Record<string, unknown> = {
      ...row.reservation_payload,
      operationalStatus: "checked_out",
      lifecycleStatus: "CHECKED_OUT",
      checkedOutAt: completedAt,
    };
    const checkOut: GuestCheckOut = {
      id: `cout-${row.reservation_id}-${Date.now()}`,
      reservationId: row.reservation_id,
      completedAt,
      completedBy: "Guest portal",
      inventoryConfirmed,
      notes: notes || "Departure confirmed in the guest portal.",
    };

    const roomPayload = {
      ...(row.room_payload as Record<string, unknown>),
      status: "cleaning",
      readinessNote: "Awaiting housekeeping after guest departure",
    };

    await completeReservationCheckout({
      reservationId: row.reservation_id,
      roomId: row.room_id,
      expectedOperationalStatus: "checked_in",
      checkIn: String(row.reservation_payload.checkIn ?? ""),
      checkOut: String(row.reservation_payload.checkOut ?? ""),
      reservation: updatedReservation,
      roomPayload,
    });

    if (
      Number.isInteger(reviewRating) &&
      reviewRating >= 1 &&
      reviewRating <= 5
    ) {
      const guestPayload = row.guest_payload as Record<string, unknown>;
      const guestName =
        typeof guestPayload.fullName === "string" &&
        guestPayload.fullName.trim()
          ? guestPayload.fullName.trim()
          : "Guest";
      // Check-out is already committed; a review failure must not turn a
      // successful departure into an error response the guest will retry.
      try {
        await insertHostReview({
          organizationId: row.organization_id,
          reservationId: row.reservation_id,
          guestName,
          rating: reviewRating,
          comment: reviewComment,
        });
      } catch (reviewError) {
        console.error("host review insert failed", reviewError);
      }
    }

    const { notes: _internalNotes, ...safeUpdatedReservation } =
      updatedReservation;
    return {
      ok: true,
      data: {
        reservation: safeUpdatedReservation,
        checkOut,
      },
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "RESERVATION_TRANSITION_CONFLICT"
    ) {
      return failure(
        409,
        "invalid",
        "This reservation changed. Reload it and try again.",
      );
    }
    console.error("guest checkout failed", error);
    return failure(500, "invalid", "Unable to complete check-out right now.");
  }
}
