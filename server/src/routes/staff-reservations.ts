import { Router, type Response } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import { requireOrganizationRole } from "../tenancy/roles.js";
import {
  approveIdentification,
  checkoutReservation,
  confirmArrival,
  getIdDocumentDownloadUrl,
  markUnderReview,
  rejectIdentity,
  releaseAccess,
  updateStaffRoomReadiness,
  type TransitionResult,
} from "../staff/reservation-transitions.js";

export const staffReservationsRouter = Router();

staffReservationsRouter.use(requireAdminAuth);
staffReservationsRouter.use(requireOrganization());
staffReservationsRouter.use(requireOrganizationMembership());
staffReservationsRouter.use(requireOrganizationRole("staff"));

function sendTransitionResult<T>(res: Response, result: TransitionResult<T>) {
  if (!result.ok) {
    return res.status(result.status).json(errorMessage(result.error.message));
  }
  return res.json(result.data);
}

staffReservationsRouter.post(
  "/reservations/:id/under-review",
  asyncRoute(async (req, res) => {
    const result = await markUnderReview(
      String(req.params.id ?? ""),
      req.organization!.id,
    );
    return sendTransitionResult(res, result);
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/approve",
  asyncRoute(async (req, res) => {
    const result = await approveIdentification(
      String(req.params.id ?? ""),
      req.organization!.id,
    );
    return sendTransitionResult(res, result);
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/release-access",
  asyncRoute(async (req, res) => {
    const result = await releaseAccess(
      String(req.params.id ?? ""),
      req.organization!.id,
    );
    return sendTransitionResult(res, result);
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/reject-identity",
  asyncRoute(async (req, res) => {
    const result = await rejectIdentity(
      String(req.params.id ?? ""),
      req.organization!.id,
      req.body?.note,
    );
    return sendTransitionResult(res, result);
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/confirm-arrival",
  asyncRoute(async (req, res) => {
    const result = await confirmArrival(
      String(req.params.id ?? ""),
      req.organization!.id,
    );
    return sendTransitionResult(res, result);
  }),
);

staffReservationsRouter.post(
  "/reservations/:id/checkout",
  asyncRoute(async (req, res) => {
    const result = await checkoutReservation(
      String(req.params.id ?? ""),
      req.organization!.id,
    );
    return sendTransitionResult(res, result);
  }),
);

staffReservationsRouter.get(
  "/reservations/:id/id-document",
  asyncRoute(async (req, res) => {
    const result = await getIdDocumentDownloadUrl(
      String(req.params.id ?? ""),
      req.organization!.id,
    );
    return sendTransitionResult(res, result);
  }),
);

staffReservationsRouter.patch(
  "/rooms/:id/readiness",
  asyncRoute(async (req, res) => {
    const result = await updateStaffRoomReadiness({
      roomId: String(req.params.id ?? ""),
      organizationId: req.organization!.id,
      status: req.body?.status,
      readinessNote: req.body?.readinessNote,
    });
    return sendTransitionResult(res, result);
  }),
);
