import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { findReservationByCodeAndEmail } from "../guest/booking-lookup.js";
import { bookingError, bookingErrorMessages } from "../guest/booking-errors.js";
import { asRecord } from "../lib/unknown.js";

export const guestBookingsRouter = Router();

guestBookingsRouter.post(
  "/bookings/verify",
  asyncRoute(async (req, res) => {
    const body = asRecord(req.body);
    const reference = typeof body.reference === "string" ? body.reference : "";
    const email = typeof body.email === "string" ? body.email : "";
    const propertyId =
      typeof body.propertyId === "string" && body.propertyId.length > 0
        ? body.propertyId
        : undefined;

    if (!reference || !email) {
      return res
        .status(400)
        .json(bookingError("not_found", bookingErrorMessages.not_found));
    }

    try {
      const result = await findReservationByCodeAndEmail({
        reference,
        email,
        propertyId,
      });
      switch (result.kind) {
        case "found":
          return res.json(result.payload);
        case "not_found":
          return res
            .status(404)
            .json(bookingError("not_found", bookingErrorMessages.not_found));
        case "expired":
          return res
            .status(410)
            .json(bookingError("expired", bookingErrorMessages.expired));
      }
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
