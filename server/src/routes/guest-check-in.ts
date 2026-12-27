import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { syncReservationStayLock } from "../booking/room-stay-locks.js";
import { withTransaction } from "../db/with-transaction.js";
import { loadCheckInRow } from "../guest/check-in-query.js";
import { parseRegistrationInput } from "../guest/registration-input.js";
import { insertHostReview } from "../public/host-reviews.js";
import { propertyForGuest } from "../public/property-access.js";
import {
  createRegistrationUploadUrl,
  registrationDocumentKey,
} from "../storage.js";
import {
  bookingError,
  bookingErrorMessages,
  isReservationExpired,
  normalizeToken,
} from "../guest/booking-errors.js";

const allowedUploadTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

export const guestCheckInRouter = Router();

const EDITABLE_REGISTRATION_STATUSES = new Set(["not_started", "in_progress"]);
const LOCKED_OPERATIONAL_STATUSES = new Set([
  "under_review",
  "ready_for_arrival",
  "checked_in",
  "checked_out",
]);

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

guestCheckInRouter.get(
  "/check-in/:token",
  asyncRoute(async (req, res) => {
    const token = normalizeToken(String(req.params.token ?? ""));
    if (!token) {
      return res
        .status(400)
        .json(bookingError("invalid", bookingErrorMessages.invalid));
    }

    try {
      const row = await loadCheckInRow(token);
      if (!row) {
        return res
          .status(404)
          .json(bookingError("invalid", bookingErrorMessages.invalid));
      }

      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(bookingError("expired", bookingErrorMessages.expired));
      }

      return res.json({
        reservation: row.reservation_payload,
        guest: row.guest_payload,
        property: propertyForGuest(
          row.property_payload,
          row.reservation_payload,
        ),
        room: row.room_payload,
        registration: row.registration_payload,
      });
    } catch (error) {
      console.error("check-in context failed", error);
      return res.status(500).json({
        error: {
          code: "invalid",
          message: "Unable to load this check-in link.",
        },
      });
    }
  }),
);

guestCheckInRouter.post(
  "/check-in/:token/registration",
  asyncRoute(async (req, res) => {
    const token = normalizeToken(String(req.params.token ?? ""));
    if (!token) {
      return res
        .status(400)
        .json(bookingError("invalid", bookingErrorMessages.invalid));
    }

    const registration = (req.body ?? {}) as Record<string, unknown>;
    const parsed = parseRegistrationInput(registration, token);

    if (!parsed.ok || typeof registration.reservationId !== "string") {
      return res
        .status(400)
        .json(bookingError("invalid", bookingErrorMessages.invalid));
    }

    if (normalizeToken(String(registration.token ?? "")) !== token) {
      return res
        .status(400)
        .json(bookingError("invalid", bookingErrorMessages.invalid));
    }

    try {
      const row = await loadCheckInRow(token);
      if (!row) {
        return res
          .status(404)
          .json(bookingError("invalid", bookingErrorMessages.invalid));
      }

      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(bookingError("expired", bookingErrorMessages.expired));
      }

      if (!registrationIsEditable(row)) {
        return res
          .status(409)
          .json(
            bookingError(
              "invalid",
              "This registration can no longer be changed. Contact the property for help.",
            ),
          );
      }

      if (registration.reservationId !== row.reservation_id) {
        return res
          .status(400)
          .json(bookingError("invalid", bookingErrorMessages.invalid));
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

      await withTransaction(async (client) => {
        await client.query(
          `INSERT INTO registrations (
           id, reservation_id, token, status, payload, submitted_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5::jsonb, $6::timestamptz, $7::timestamptz)
         ON CONFLICT (reservation_id) DO UPDATE SET
           token = EXCLUDED.token,
           status = EXCLUDED.status,
           payload = EXCLUDED.payload,
           submitted_at = EXCLUDED.submitted_at,
           updated_at = EXCLUDED.updated_at`,
          [
            registrationId,
            row.reservation_id,
            token,
            "submitted",
            JSON.stringify(confirmed),
            submittedAt,
            submittedAt,
          ],
        );
        await client.query(
          `UPDATE reservations
         SET operational_status = $1, payload = $2::jsonb
         WHERE id = $3`,
          ["submitted", JSON.stringify(updatedReservation), row.reservation_id],
        );
        await client.query(
          `UPDATE guests
         SET payload = payload || $1::jsonb
         WHERE id = (SELECT guest_id FROM reservations WHERE id = $2)
           AND organization_id = $3`,
          [
            JSON.stringify({
              fullName: input.primaryGuest.fullName,
              email: input.primaryGuest.email,
              phone: input.primaryGuest.phone,
              address: input.primaryGuest.address,
              city: input.primaryGuest.city,
              country: input.primaryGuest.country,
            }),
            row.reservation_id,
            row.organization_id,
          ],
        );
      });

      return res.status(201).json(confirmed);
    } catch (error) {
      console.error("registration submit failed", error);
      return res.status(500).json({
        error: {
          code: "invalid",
          message: "Unable to submit registration right now.",
        },
      });
    }
  }),
);

guestCheckInRouter.post(
  "/check-in/:token/id-upload",
  asyncRoute(async (req, res) => {
    const token = normalizeToken(String(req.params.token ?? ""));
    if (!token) {
      return res
        .status(400)
        .json(bookingError("invalid", bookingErrorMessages.invalid));
    }

    const body = req.body as { contentType?: string; fileName?: string };
    const contentType =
      typeof body.contentType === "string" ? body.contentType.trim() : "";
    const fileName =
      typeof body.fileName === "string" ? body.fileName.trim() : "";

    if (!fileName) {
      return res
        .status(400)
        .json(bookingError("invalid", "Please choose an ID file to upload."));
    }

    if (!allowedUploadTypes.has(contentType)) {
      return res
        .status(400)
        .json(bookingError("invalid", "Upload a PDF, JPEG, or PNG image."));
    }

    try {
      const row = await loadCheckInRow(token);
      if (!row) {
        return res
          .status(404)
          .json(bookingError("invalid", bookingErrorMessages.invalid));
      }

      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(bookingError("expired", bookingErrorMessages.expired));
      }

      if (!registrationIsEditable(row)) {
        return res
          .status(409)
          .json(
            bookingError(
              "invalid",
              "This registration can no longer be changed. Contact the property for help.",
            ),
          );
      }

      const key = registrationDocumentKey(token, fileName);
      const uploadUrl = await createRegistrationUploadUrl({ key, contentType });

      return res.json({
        uploadUrl,
        key,
        documentName: fileName,
      });
    } catch (error) {
      console.error("id upload presign failed", error);
      return res.status(500).json({
        error: {
          code: "invalid",
          message: "Unable to prepare ID upload right now.",
        },
      });
    }
  }),
);

guestCheckInRouter.post(
  "/check-in/:token/checkout",
  asyncRoute(async (req, res) => {
    const token = normalizeToken(String(req.params.token ?? ""));
    if (!token) {
      return res
        .status(400)
        .json(bookingError("invalid", bookingErrorMessages.invalid));
    }

    const body = req.body as {
      notes?: string;
      inventoryConfirmed?: boolean;
      hostReview?: { rating?: number; comment?: string };
    };
    const notes =
      typeof body.notes === "string" ? body.notes.slice(0, 500) : "";
    const inventoryConfirmed = body.inventoryConfirmed === true;
    const reviewRating = Number(body.hostReview?.rating);
    const reviewComment =
      typeof body.hostReview?.comment === "string"
        ? body.hostReview.comment.trim().slice(0, 500)
        : "";

    try {
      const row = await loadCheckInRow(token);
      if (!row) {
        return res
          .status(404)
          .json(bookingError("invalid", bookingErrorMessages.invalid));
      }

      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(bookingError("expired", bookingErrorMessages.expired));
      }

      if (row.operational_status !== "checked_in") {
        return res
          .status(409)
          .json(
            bookingError(
              "invalid",
              "Check-out is only available after you have checked in.",
            ),
          );
      }

      const completedAt = new Date().toISOString();
      const updatedReservation = {
        ...row.reservation_payload,
        operationalStatus: "checked_out",
        lifecycleStatus: "CHECKED_OUT",
        checkedOutAt: completedAt,
      };
      const checkOut = {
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

      await withTransaction(async (client) => {
        await syncReservationStayLock(client, {
          reservationId: row.reservation_id,
          roomId: row.room_id,
          checkIn: String(row.reservation_payload.checkIn ?? ""),
          checkOut: String(row.reservation_payload.checkOut ?? ""),
          active: false,
        });
        const updated = await client.query(
          `UPDATE reservations
         SET operational_status = $1, payload = $2::jsonb
         WHERE id = $3 AND operational_status = $4
         RETURNING id`,
          [
            "checked_out",
            JSON.stringify(updatedReservation),
            row.reservation_id,
            "checked_in",
          ],
        );
        if (updated.rowCount === 0) {
          throw new Error("RESERVATION_TRANSITION_CONFLICT");
        }
        await client.query(
          `UPDATE rooms SET payload = $1::jsonb WHERE id = $2`,
          [JSON.stringify(roomPayload), row.room_id],
        );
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

      return res.json({
        reservation: updatedReservation,
        checkOut,
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "RESERVATION_TRANSITION_CONFLICT"
      ) {
        return res
          .status(409)
          .json(
            bookingError(
              "invalid",
              "This reservation changed. Reload it and try again.",
            ),
          );
      }
      console.error("guest checkout failed", error);
      return res.status(500).json({
        error: {
          code: "invalid",
          message: "Unable to complete check-out right now.",
        },
      });
    }
  }),
);
