import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import { asRecord } from "../lib/unknown.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { requirePlatformAdmin } from "../middleware/require-platform-admin.js";
import {
  listOrganizationListings,
  listPropertyListings,
  parseListingReviewInput,
  parseListingStatusFilter,
  updateOrganizationListingStatus,
  updatePropertyListingStatus,
} from "../tenancy/marketplace-listings.js";
import { isPlatformAdminUser } from "../tenancy/platform-admin.js";
import { getPlatformOverview } from "../tenancy/platform-overview.js";

export const adminMarketplaceListingsRouter = Router();

adminMarketplaceListingsRouter.use(requireAdminAuth);

adminMarketplaceListingsRouter.get(
  "/session",
  asyncRoute(async (req, res) => {
    const platformAdmin = req.adminUser
      ? isPlatformAdminUser(req.adminUser.userId)
      : false;
    return res.json({ platformAdmin });
  }),
);

adminMarketplaceListingsRouter.use(requirePlatformAdmin());

adminMarketplaceListingsRouter.get(
  "/overview",
  asyncRoute(async (_req, res) => {
    const overview = await getPlatformOverview();
    return res.json(overview);
  }),
);

adminMarketplaceListingsRouter.get(
  "/listings",
  asyncRoute(async (req, res) => {
    const listings = await listOrganizationListings(
      parseListingStatusFilter(req.query.status),
    );
    return res.json({ listings });
  }),
);

adminMarketplaceListingsRouter.patch(
  "/listings/:organizationId",
  asyncRoute(async (req, res) => {
    const organizationId = String(req.params.organizationId ?? "").trim();
    const input = parseListingReviewInput(asRecord(req.body));
    if (!input) {
      return res
        .status(400)
        .json(
          errorMessage("listingStatus must be approved, rejected, or pending."),
        );
    }
    const updated = await updateOrganizationListingStatus({
      organizationId,
      ...input,
    });
    if (!updated) {
      return res.status(404).json(errorMessage("Organization not found."));
    }
    return res.json({
      organization: {
        organizationId,
        slug: updated.slug,
        listingStatus: updated.listingStatus,
      },
    });
  }),
);

adminMarketplaceListingsRouter.get(
  "/property-listings",
  asyncRoute(async (req, res) => {
    const listings = await listPropertyListings(
      parseListingStatusFilter(req.query.status),
    );
    return res.json({ listings });
  }),
);

adminMarketplaceListingsRouter.patch(
  "/property-listings/:propertyId",
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.propertyId ?? "").trim();
    const input = parseListingReviewInput(asRecord(req.body));
    if (!input) {
      return res
        .status(400)
        .json(
          errorMessage("listingStatus must be approved, rejected, or pending."),
        );
    }
    const updated = await updatePropertyListingStatus({ propertyId, ...input });
    if (!updated) {
      return res
        .status(404)
        .json(errorMessage("Property not found or still in draft state."));
    }
    return res.json({
      property: {
        propertyId,
        listingStatus: updated.listingStatus,
      },
    });
  }),
);
