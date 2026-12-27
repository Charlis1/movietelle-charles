import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { applyPendingMemberInvites } from "../tenancy/member-invites.js";
import { listUserMemberships } from "../tenancy/organization-members.js";

export const adminMembershipsRouter = Router();

adminMembershipsRouter.use(requireAdminAuth);

adminMembershipsRouter.get(
  "/",
  asyncRoute(async (req, res) => {
    if (!req.adminUser) {
      return res.json({ memberships: [] });
    }

    await applyPendingMemberInvites(
      req.adminUser.userId,
      req.adminUser.email,
      req.adminUser.emailVerified,
    );

    const memberships = await listUserMemberships(req.adminUser.userId);
    return res.json({ memberships });
  }),
);
