import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import {
  realtimeAdminEnabled,
  sealAdminQueueLiveQuery,
} from "../realtime/admin-queues.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import { requireOrganizationRole } from "../tenancy/roles.js";

export const adminRealtimeRouter = Router();
adminRealtimeRouter.use(requireAdminAuth);
adminRealtimeRouter.use(requireOrganization());
adminRealtimeRouter.use(requireOrganizationMembership());
adminRealtimeRouter.use(requireOrganizationRole("staff"));

function errorMessage(message: string) {
  return { error: { message } };
}

adminRealtimeRouter.post(
  "/admin-queues/seal",
  asyncRoute(async (req, res) => {
    if (!realtimeAdminEnabled()) {
      return res
        .status(503)
        .json(errorMessage("Neon Realtime is not configured on this API."));
    }

    const body =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? (req.body as { propertyId?: unknown })
        : {};
    const rawPropertyId = body.propertyId;
    const propertyId =
      typeof rawPropertyId === "string" &&
      rawPropertyId.length > 0 &&
      rawPropertyId !== "all"
        ? rawPropertyId
        : undefined;

    const sealed = await sealAdminQueueLiveQuery(
      req.organization!.id,
      propertyId,
    );
    res.json(sealed);
  }),
);
