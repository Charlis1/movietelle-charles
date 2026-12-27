import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import { asRecord } from "../lib/unknown.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { requirePlatformAdmin } from "../middleware/require-platform-admin.js";
import {
  listOrganizationListings,
  listPropertyListings,
  updateOrganizationListingStatus,
  updatePropertyListingStatus,
} from "../tenancy/marketplace-listings.js";
import type { ListingStatus } from "../tenancy/listing-status.js";
import { isPlatformAdminUser } from "../tenancy/platform-admin.js";

export const adminMarketplaceListingsRouter = Router();

adminMarketplaceListingsRouter.use(requireAdminAuth);

function statusFilterFromQuery(value: unknown): ListingStatus {
  const statusParam = String(value ?? "pending").toLowerCase();
  return statusParam === "approved" ||
    statusParam === "rejected" ||
    statusParam === "pending"
    ? statusParam
    : "pending";
}

function reviewInput(body: Record<string, unknown>) {
  const nextStatus = body.listingStatus;
  if (nextStatus !== "approved" && nextStatus !== "rejected") {
    return null;
  }
  return {
    listingStatus: nextStatus as ListingStatus,
    reviewNote:
      typeof body.listingReviewNote === "string"
        ? body.listingReviewNote.trim().slice(0, 500)
        : "",
  };
}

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
  "/listings",
  asyncRoute(async (req, res) => {
    const listings = await listOrganizationListings(
      statusFilterFromQuery(req.query.status),
    );
    return res.json({ listings });
  }),
);

adminMarketplaceListingsRouter.patch(
  "/listings/:organizationId",
  asyncRoute(async (req, res) => {
    const organizationId = String(req.params.organizationId ?? "").trim();
    const input = reviewInput(asRecord(req.body));
    if (!input) {
      return res
        .status(400)
        .json(errorMessage("listingStatus must be approved or rejected."));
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
      statusFilterFromQuery(req.query.status),
    );
    return res.json({ listings });
  }),
);

adminMarketplaceListingsRouter.patch(
  "/property-listings/:propertyId",
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.propertyId ?? "").trim();
    const input = reviewInput(asRecord(req.body));
    if (!input) {
      return res
        .status(400)
        .json(errorMessage("listingStatus must be approved or rejected."));
    }
    const updated = await updatePropertyListingStatus({ propertyId, ...input });
    if (!updated) {
      return res
        .status(404)
        .json(
          errorMessage(
            "Property not found or not awaiting marketplace review.",
          ),
        );
    }
    return res.json({
      property: {
        propertyId,
        listingStatus: updated.listingStatus,
      },
    });
  }),
);
