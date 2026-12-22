import { Router, type Response } from "express";
import { asyncRoute } from "../async-route.js";
import { withTransaction } from "../db/with-transaction.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import { requireOrganizationRole } from "../tenancy/roles.js";
import { applyStaffCheckout } from "../staff/apply-checkout.js";
import {
  loadStaffReservation,
  type StaffReservationRow,
} from "../staff/reservation-query.js";
import {
  evaluateAccessEligibility,
  loadPropertyPayload,
} from "../staff/access-eligibility.js";
import {
  createRegistrationDownloadUrl,
  isRegistrationDocumentKeyForToken,
} from "../storage.js";
import { isReservationExpired } from "./booking-errors.js";

export const staffReservationsRouter = Router();

staffReservationsRouter.use(requireAdminAuth);
staffReservationsRouter.use(requireOrganization());
staffReservationsRouter.use(requireOrganizationMembership());
staffReservationsRouter.use(requireOrganizationRole("staff"));

function staffError(message: string) {
  return { error: { message } };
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
          input.row.registration_status ??
            registrationStatus(input.row),
        ],
      );
      if (registration.rowCount === 0) {
        throw new ReservationTransitionConflict();
      }
    }
  });
}

function handleTransitionConflict(
  error: unknown,
  res: Response,
): boolean {
  if (!(error instanceof ReservationTransitionConflict)) {
    return false;
  }
  res
    .status(409)
    .json(staffError("This reservation changed. Reload it and try again."));
  return true;
}

staffReservationsRouter.post(
  "/reservations/:id/under-review",
  asyncRoute(async (req, res) => {
    const reservationId = String(req.params.id ?? "");
    try {
      const row = await loadStaffReservation(
        reservationId,
        req.organization!.id,
      );
      if (!row) {
        return res.status(404).json(staffError("Reservation not found."));
      }
      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(staffError("This reservation has expired."));
      }
      if (registrationStatus(row) !== "submitted") {
        return res
          .status(409)
          .json(staffError("Only submitted registrations can enter review."));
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

      return res.json({
        reservation,
        registration,
      });
    } catch (error) {
      if (handleTransitionConflict(error, res)) {
        return;
      }
      console.error("staff under-review failed", error);
      return res
        .status(500)
        .json(staffError("Unable to update this reservation right now."));
    }
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/approve",
  asyncRoute(async (req, res) => {
    const reservationId = String(req.params.id ?? "");
    try {
      const row = await loadStaffReservation(
        reservationId,
        req.organization!.id,
      );
      if (!row) {
        return res.status(404).json(staffError("Reservation not found."));
      }
      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(staffError("This reservation has expired."));
      }
      if (registrationStatus(row) !== "under_review") {
        return res
          .status(409)
          .json(staffError("Only registrations under review can be approved."));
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

      return res.json({
        reservation,
        registration,
      });
    } catch (error) {
      if (handleTransitionConflict(error, res)) {
        return;
      }
      console.error("staff approve failed", error);
      return res
        .status(500)
        .json(staffError("Unable to approve identification right now."));
    }
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/release-access",
  asyncRoute(async (req, res) => {
    const reservationId = String(req.params.id ?? "");
    try {
      const row = await loadStaffReservation(
        reservationId,
        req.organization!.id,
      );
      if (!row) {
        return res.status(404).json(staffError("Reservation not found."));
      }
      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(staffError("This reservation has expired."));
      }
      if (registrationStatus(row) !== "approved") {
        return res
          .status(409)
          .json(
            staffError(
              "Identification must be approved before access can be released.",
            ),
          );
      }
      if (row.operational_status !== "under_review") {
        return res
          .status(409)
          .json(
            staffError(
              "Access can only be released for registrations awaiting release.",
            ),
          );
      }

      const propertyId = String(row.reservation_payload.propertyId ?? "");
      const propertyPayload =
        propertyId && req.organization
          ? await loadPropertyPayload(propertyId, req.organization.id)
          : null;
      if (!propertyPayload) {
        return res
          .status(500)
          .json(staffError("Property details are unavailable."));
      }

      const eligibility = evaluateAccessEligibility({
        propertyPayload,
        reservationPayload: {
          ...row.reservation_payload,
          registrationStatus: "approved",
        },
      });
      if (!eligibility.allowed) {
        return res
          .status(409)
          .json(
            staffError(
              eligibility.reasons.join(" ") || "Access cannot be released yet.",
            ),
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

      return res.json({
        reservation,
        registration: row.registration_payload,
      });
    } catch (error) {
      if (handleTransitionConflict(error, res)) {
        return;
      }
      console.error("staff release-access failed", error);
      return res
        .status(500)
        .json(staffError("Unable to release access right now."));
    }
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/reject-identity",
  asyncRoute(async (req, res) => {
    const reservationId = String(req.params.id ?? "");
    const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    if (note.length < 10) {
      return res
        .status(400)
        .json(
          staffError(
            "Add a short note (at least 10 characters) so the guest knows what to fix.",
          ),
        );
    }
    try {
      const row = await loadStaffReservation(
        reservationId,
        req.organization!.id,
      );
      if (!row) {
        return res.status(404).json(staffError("Reservation not found."));
      }
      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(staffError("This reservation has expired."));
      }
      if (registrationStatus(row) !== "under_review") {
        return res
          .status(409)
          .json(
            staffError("Only registrations under review can be sent back."),
          );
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

      return res.json({
        reservation,
        registration,
      });
    } catch (error) {
      if (handleTransitionConflict(error, res)) {
        return;
      }
      console.error("staff reject-identity failed", error);
      return res
        .status(500)
        .json(staffError("Unable to return this registration right now."));
    }
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/confirm-arrival",
  asyncRoute(async (req, res) => {
    const reservationId = String(req.params.id ?? "");
    try {
      const row = await loadStaffReservation(
        reservationId,
        req.organization!.id,
      );
      if (!row) {
        return res.status(404).json(staffError("Reservation not found."));
      }
      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(staffError("This reservation has expired."));
      }
      if (row.operational_status !== "ready_for_arrival") {
        return res
          .status(409)
          .json(
            staffError("Arrival can only be confirmed when access is ready."),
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
        await client.query(
          `UPDATE rooms SET payload = $1::jsonb WHERE id = $2`,
          [JSON.stringify(roomPayload), row.room_id],
        );
      });

      return res.json({ reservation, checkIn });
    } catch (error) {
      if (handleTransitionConflict(error, res)) {
        return;
      }
      console.error("staff confirm-arrival failed", error);
      return res
        .status(500)
        .json(staffError("Unable to confirm arrival right now."));
    }
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/checkout",
  asyncRoute(async (req, res) => {
    const reservationId = String(req.params.id ?? "");
    try {
      const row = await loadStaffReservation(
        reservationId,
        req.organization!.id,
      );
      if (!row) {
        return res.status(404).json(staffError("Reservation not found."));
      }
      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(staffError("This reservation has expired."));
      }
      if (row.operational_status !== "checked_in") {
        return res
          .status(409)
          .json(
            staffError("Check-out is only available for checked-in guests."),
          );
      }

      const { reservation, checkOut } = await applyStaffCheckout(row);
      return res.json({ reservation, checkOut });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "RESERVATION_TRANSITION_CONFLICT"
      ) {
        return res
          .status(409)
          .json(
            staffError("This reservation changed. Reload it and try again."),
          );
      }
      console.error("staff checkout failed", error);
      return res
        .status(500)
        .json(staffError("Unable to complete check-out right now."));
    }
  }),
);

staffReservationsRouter.get(
  "/reservations/:id/id-document",
  asyncRoute(async (req, res) => {
    const reservationId = String(req.params.id ?? "");
    try {
      const row = await loadStaffReservation(
        reservationId,
        req.organization!.id,
      );
      if (!row?.registration_payload) {
        return res
          .status(404)
          .json(staffError("Registration not found for this reservation."));
      }
      const identification = identificationPayload(row);
      const documentKey = identification?.documentKey;
      if (typeof documentKey !== "string" || !documentKey) {
        return res
          .status(404)
          .json(staffError("No uploaded ID document for this registration."));
      }
      const documentName =
        typeof identification?.documentName === "string" &&
        identification.documentName.length > 0
          ? identification.documentName
          : "guest-id";
      if (
        !isRegistrationDocumentKeyForToken(
          documentKey,
          row.reservation_token,
        )
      ) {
        return res
          .status(404)
          .json(staffError("No uploaded ID document for this registration."));
      }
      const downloadUrl = await createRegistrationDownloadUrl(
        documentKey,
        row.reservation_token,
      );
      return res.json({ downloadUrl, documentName });
    } catch (error) {
      console.error("staff id-document download failed", error);
      return res
        .status(500)
        .json(staffError("Unable to prepare ID document download."));
    }
  }),
);
