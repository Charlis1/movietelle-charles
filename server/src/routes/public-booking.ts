import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import {
  beginPublicBooking,
  getPublicBookingConfirmation,
  processPublicBookingPayment,
  releasePublicHold,
} from "../booking/checkout-service.js";
import type { BeginBookingInput } from "../booking/types.js";
import { buildPublicCatalog } from "../public/build-public-catalog.js";
import { requireOrganization } from "../tenancy/organization.js";

export const publicBookingRouter = Router();

function badRequest(message: string) {
  return { error: { message } };
}

publicBookingRouter.get(
  "/catalog",
  requireOrganization(),
  asyncRoute(async (req, res) => {
    try {
      const data = await buildPublicCatalog(req.organization!.id);
      return res.json(data);
    } catch (error) {
      console.error("public catalog failed", error);
      return res
        .status(500)
        .json(badRequest("Unable to load booking catalog right now."));
    }
  }),
);

publicBookingRouter.get(
  "/booking/confirmation/:token",
  requireOrganization({ required: false }),
  asyncRoute(async (req, res) => {
    const token = String(req.params.token ?? "");
    try {
      const result = await getPublicBookingConfirmation(
        token,
        req.organization?.id,
      );
      if (!result.ok) {
        return res.status(404).json(badRequest(result.message));
      }
      return res.json({
        reservation: result.reservation,
        guest: result.guest,
        property: result.property,
        room: result.room,
        payment: result.payment,
        cancellationPolicy: result.cancellationPolicy,
      });
    } catch (error) {
      console.error("confirmation lookup failed", error);
      return res
        .status(500)
        .json(badRequest("Unable to load confirmation right now."));
    }
  }),
);

publicBookingRouter.post(
  "/booking/begin",
  requireOrganization(),
  asyncRoute(async (req, res) => {
    const body = req.body as Partial<BeginBookingInput>;
    if (
      !body.roomTypeId ||
      !body.checkIn ||
      !body.checkOut ||
      !body.guest?.email
    ) {
      return res.status(400).json(badRequest("Missing booking details."));
    }
    try {
      const result = await beginPublicBooking(
        body as BeginBookingInput,
        req.organization!.id,
      );
      if (!result.ok) {
        return res.status(409).json(badRequest(result.message));
      }
      return res.status(201).json({
        attempt: result.attempt,
        hold: result.hold,
      });
    } catch (error) {
      console.error("booking begin failed", error);
      return res
        .status(500)
        .json(badRequest("Unable to start checkout right now."));
    }
  }),
);

publicBookingRouter.post(
  "/booking/attempts/:attemptId/payment",
  requireOrganization(),
  asyncRoute(async (req, res) => {
    const attemptId = String(req.params.attemptId ?? "");
    const outcome = req.body?.outcome;
    if (
      outcome !== "success" &&
      outcome !== "failure" &&
      outcome !== "cancelled"
    ) {
      return res.status(400).json(badRequest("Invalid payment outcome."));
    }
    try {
      const result = await processPublicBookingPayment(
        attemptId,
        outcome,
        req.organization!.id,
      );
      if (!result.ok) {
        return res.status(409).json({
          error: { message: result.message },
          attempt: "attempt" in result ? result.attempt : undefined,
          hold: "hold" in result ? result.hold : undefined,
          transaction: "transaction" in result ? result.transaction : undefined,
        });
      }
      return res.json(result);
    } catch (error) {
      console.error("booking payment failed", error);
      return res
        .status(500)
        .json(badRequest("Unable to process payment right now."));
    }
  }),
);

publicBookingRouter.post(
  "/booking/holds/:holdId/release",
  requireOrganization(),
  asyncRoute(async (req, res) => {
    const holdId = String(req.params.holdId ?? "");
    try {
      const result = await releasePublicHold(holdId, req.organization!.id);
      if (!result.ok) {
        return res.status(404).json(badRequest(result.message));
      }
      return res.json({ hold: result.hold });
    } catch (error) {
      console.error("hold release failed", error);
      return res.status(500).json(badRequest("Unable to release hold."));
    }
  }),
);
