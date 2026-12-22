import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import {
  bookingError,
  bookingErrorMessages,
  isReservationExpired,
} from "./booking-errors.js";

export const guestBookingsRouter = Router();

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeReference(reference: string): string {
  return reference.trim().toLowerCase();
}

guestBookingsRouter.post(
  "/bookings/verify",
  asyncRoute(async (req, res) => {
    const reference =
      typeof req.body?.reference === "string" ? req.body.reference : "";
    const email = typeof req.body?.email === "string" ? req.body.email : "";
    const propertyId =
      typeof req.body?.propertyId === "string" && req.body.propertyId.length > 0
        ? req.body.propertyId
        : undefined;

    if (!reference || !email) {
      return res
        .status(400)
        .json(bookingError("not_found", bookingErrorMessages.not_found));
    }

    try {
      const result = await pool.query<{
        payload: Record<string, unknown>;
        booking_status: string;
        operational_status: string;
      }>(
        `SELECT r.payload, r.booking_status, r.operational_status
       FROM reservations r
       JOIN guests g ON g.id = r.guest_id
       JOIN properties p ON p.id = r.property_id
         AND g.organization_id = p.organization_id
       WHERE lower(r.payload->>'code') = $1
         AND lower(g.payload->>'email') = $2
         AND ($3::text IS NULL OR r.property_id = $3)`,
        [
          normalizeReference(reference),
          normalizeEmail(email),
          propertyId ?? null,
        ],
      );

      const row = result.rows[0];
      if (!row) {
        return res
          .status(404)
          .json(bookingError("not_found", bookingErrorMessages.not_found));
      }

      if (isReservationExpired(row.booking_status, row.operational_status)) {
        return res
          .status(410)
          .json(bookingError("expired", bookingErrorMessages.expired));
      }

      return res.json(row.payload);
    } catch (error) {
      console.error("booking verify failed", error);
      return res.status(500).json({
        error: {
          code: "not_found",
          message: "Unable to verify this booking right now.",
        },
      });
    }
  }),
);
