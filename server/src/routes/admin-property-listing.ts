import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import {
  loadPropertyListingContext,
  resubmitPropertyListing,
  submitPropertyListing,
} from "../tenancy/property-listing.js";
import { requireOrganizationRole } from "../tenancy/roles.js";

export const adminPropertyListingRouter = Router();

adminPropertyListingRouter.use(requireAdminAuth);
adminPropertyListingRouter.use(requireOrganization());
adminPropertyListingRouter.use(requireOrganizationMembership());

adminPropertyListingRouter.get(
  "/properties/:propertyId/listing",
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.propertyId ?? "").trim();
    const context = await loadPropertyListingContext(
      req.organization!.id,
      propertyId,
    );
    if (!context) {
      return res.status(404).json(errorMessage("Property not found."));
    }
    return res.json(context);
  }),
);

adminPropertyListingRouter.post(
  "/properties/:propertyId/listing/submit",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.propertyId ?? "").trim();
    const result = await submitPropertyListing({
      organizationId: req.organization!.id,
      propertyId,
    });
    switch (result.kind) {
      case "submitted":
        return res.json({
          listingStatus: result.listingStatus,
          marketplaceListed: result.marketplaceListed,
        });
      case "not_found":
        return res.status(404).json(errorMessage("Property not found."));
      case "host_not_approved":
        return res.status(409).json({
          error: {
            message:
              "Your host workspace must be approved on the marketplace before properties can be submitted.",
          },
        });
      case "not_ready":
        return res.status(409).json({
          error: {
            message: "Complete the publication checklist before submitting.",
            issues: result.issues,
          },
        });
      case "already_pending":
        return res
          .status(409)
          .json(errorMessage("This property is already in review."));
      case "already_approved":
        return res
          .status(409)
          .json(errorMessage("This property is already published."));
      case "not_submittable":
        return res
          .status(409)
          .json(errorMessage("This property cannot be submitted right now."));
    }
  }),
);

adminPropertyListingRouter.post(
  "/properties/:propertyId/listing/resubmit",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.propertyId ?? "").trim();
    const result = await resubmitPropertyListing({
      organizationId: req.organization!.id,
      propertyId,
    });
    switch (result.kind) {
      case "resubmitted":
        return res.json({
          listingStatus: result.listingStatus,
          marketplaceListed: result.marketplaceListed,
        });
      case "not_found":
        return res.status(404).json(errorMessage("Property not found."));
      case "host_not_approved":
        return res.status(409).json({
          error: {
            message:
              "Your host workspace must be approved on the marketplace before properties can be resubmitted.",
          },
        });
      case "not_rejected":
        return res
          .status(409)
          .json(
            errorMessage(
              "Only rejected properties can be resubmitted for review.",
            ),
          );
      case "not_ready":
        return res.status(409).json({
          error: {
            message: "Fix the checklist items before resubmitting.",
            issues: result.issues,
          },
        });
    }
  }),
);
