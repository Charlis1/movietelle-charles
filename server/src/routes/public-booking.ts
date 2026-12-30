import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { parseBeginBookingInput } from "../booking/begin-input.js";
import { isSimulatedPaymentSuccessAllowed } from "../booking/payment-policy.js";
import {
  beginPublicBooking,
  getPublicBookingConfirmation,
  organizationIdForAttempt,
  organizationIdForHold,
  organizationIdForRoomType,
  processPublicBookingPayment,
  releasePublicHold,
} from "../booking/checkout-service.js";
import { errorMessage } from "../http-error.js";
import { clientIpKey } from "../middleware/public-rate-limit.js";
import {
  buildMarketplaceCatalog,
  buildPublicCatalog,
} from "../public/build-public-catalog.js";
import {
  organizationSlugFromRequest,
  requireOrganization,
} from "../tenancy/organization.js";

export const publicBookingRouter = Router();

publicBookingRouter.get(
  "/catalog",
  requireOrganization({ required: false }),
  asyncRoute(async (req, res) => {
    try {
      // No host slug header = platform-level page (landing, root search):
      // aggregate every host's approved listings. An explicit slug scopes
      // the catalog to that host's storefront; an unknown slug is a 404.
      if (req.organization) {
        const catalog = await buildPublicCatalog(req.organization.id);
        if (!catalog) {
          return res
            .status(404)
            .json(errorMessage("Host is not listed on the marketplace."));
        }
        return res.json(catalog);
      }
      if (organizationSlugFromRequest(req)) {
        return res.status(404).json(errorMessage("Organization not found."));
      }
      return res.json(await buildMarketplaceCatalog());
    } catch (error) {
      console.error("public catalog failed", error);
      return res
        .status(500)
        .json(errorMessage("Unable to load booking catalog right now."));
    }
  }),
);

publicBookingRouter.get(
  "/booking/confirmation/:token",
  requireOrganization({ required: false }),
  asyncRoute(async (req, res) => {
    const token = String(req.params.token ?? "");
    try {
      const result = await getPublicBookingConfirmation(token);
      if (!result.ok) {
        return res.status(404).json(errorMessage(result.message));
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
        .json(errorMessage("Unable to load confirmation right now."));
    }
  }),
);

publicBookingRouter.post(
  "/booking/begin",
  requireOrganization({ required: false }),
  asyncRoute(async (req, res) => {
    const parsed = parseBeginBookingInput(req.body);
    if (!parsed.ok) {
      return res.status(400).json(errorMessage(parsed.message));
    }
    try {
      const organizationId = await organizationIdForRoomType(
        parsed.value.roomTypeId,
      );
      if (!organizationId) {
        return res
          .status(409)
          .json(errorMessage("This room type is no longer available."));
      }
      if (req.organization && req.organization.id !== organizationId) {
        return res
          .status(404)
          .json(errorMessage("This room type is not part of this host."));
      }
      const result = await beginPublicBooking(
        parsed.value,
        organizationId,
        clientIpKey(req),
      );
      if (!result.ok) {
        const status = "reason" in result ? 429 : 409;
        return res.status(status).json(errorMessage(result.message));
      }
      return res.status(201).json({
        attempt: result.attempt,
        hold: result.hold,
      });
    } catch (error) {
      console.error("booking begin failed", error);
      return res
        .status(500)
        .json(errorMessage("Unable to start checkout right now."));
    }
  }),
);

publicBookingRouter.post(
  "/booking/attempts/:attemptId/payment",
  requireOrganization({ required: false }),
  asyncRoute(async (req, res) => {
    const attemptId = String(req.params.attemptId ?? "");
    const outcome = req.body?.outcome;
    if (
      outcome !== "success" &&
      outcome !== "failure" &&
      outcome !== "cancelled"
    ) {
      return res.status(400).json(errorMessage("Invalid payment outcome."));
    }
    if (outcome === "success" && !isSimulatedPaymentSuccessAllowed()) {
      return res
        .status(403)
        .json(
          errorMessage(
            "Direct client payment confirmation is disabled in production. Complete payment through HitPay.",
          ),
        );
    }
    try {
      const organizationId = await organizationIdForAttempt(attemptId);
      if (
        !organizationId ||
        (req.organization && req.organization.id !== organizationId)
      ) {
        return res
          .status(404)
          .json(errorMessage("This payment session was not found."));
      }
      const result = await processPublicBookingPayment(
        attemptId,
        outcome,
        organizationId,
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
        .json(errorMessage("Unable to process payment right now."));
    }
  }),
);

publicBookingRouter.post(
  "/booking/holds/:holdId/release",
  requireOrganization({ required: false }),
  asyncRoute(async (req, res) => {
    const holdId = String(req.params.holdId ?? "");
    try {
      const organizationId = await organizationIdForHold(holdId);
      if (
        !organizationId ||
        (req.organization && req.organization.id !== organizationId)
      ) {
        return res.status(404).json(errorMessage("Hold not found."));
      }
      const result = await releasePublicHold(holdId, organizationId);
      if (!result.ok) {
        return res.status(404).json(errorMessage(result.message));
      }
      return res.json({ hold: result.hold });
    } catch (error) {
      console.error("hold release failed", error);
      return res.status(500).json(errorMessage("Unable to release hold."));
    }
  }),
);
