import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";
import { filterAppDataForRole } from "../snapshot/filter-snapshot-for-role.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";

export const snapshotRouter = Router();

snapshotRouter.get(
  "/snapshot",
  requireAdminAuth,
  requireOrganization(),
  requireOrganizationMembership(),
  asyncRoute(async (req, res) => {
    try {
      const role = req.organizationMemberRole ?? "staff";
      const data = await buildAppSnapshot(req.organization!.id);
      return res.json(filterAppDataForRole(data, role));
    } catch (error) {
      console.error("snapshot failed", error);
      return res
        .status(500)
        .json(errorMessage("Unable to load application snapshot."));
    }
  }),
);
