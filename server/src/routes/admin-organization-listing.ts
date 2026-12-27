import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import {
  getOrganizationListing,
  resubmitOrganizationListing,
} from "../tenancy/organization-listing.js";
import { requireOrganization } from "../tenancy/organization.js";
import { requireOrganizationRole } from "../tenancy/roles.js";

export const adminOrganizationListingRouter = Router();

adminOrganizationListingRouter.use(requireAdminAuth);
adminOrganizationListingRouter.use(requireOrganization());
adminOrganizationListingRouter.use(requireOrganizationMembership());

adminOrganizationListingRouter.get(
  "/listing",
  asyncRoute(async (req, res) => {
    const listing = await getOrganizationListing(req.organization!.id);
    if (!listing) {
      return res.status(404).json(errorMessage("Host not found."));
    }
    return res.json(listing);
  }),
);

adminOrganizationListingRouter.post(
  "/listing/resubmit",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const result = await resubmitOrganizationListing(req.organization!.id);
    switch (result.kind) {
      case "resubmitted":
        return res.json({
          listingStatus: result.listingStatus,
          marketplaceListed: result.marketplaceListed,
        });
      case "not_rejected":
        return res
          .status(409)
          .json(
            errorMessage(
              "Only rejected listings can be resubmitted for review.",
            ),
          );
    }
  }),
);
