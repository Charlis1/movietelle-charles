import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { adminOrgCreateRateLimit } from "../middleware/public-rate-limit.js";
import { createOrganization } from "../tenancy/organizations.js";
import { isPlatformAdminUser } from "../tenancy/platform-admin.js";
import { asRecord } from "../lib/unknown.js";

export const adminOrganizationsRouter = Router();

adminOrganizationsRouter.use(requireAdminAuth);

adminOrganizationsRouter.post(
  "/",
  adminOrgCreateRateLimit(),
  asyncRoute(async (req, res) => {
    const body = asRecord(req.body);
    const result = await createOrganization({
      slugRaw: String(body.slug ?? ""),
      nameRaw: String(body.name ?? ""),
      taglineRaw: body.tagline,
      requestedListingStatus: body.listingStatus,
      listedRequested: body.listed,
      creatorIsPlatformAdmin:
        Boolean(req.adminUser) && isPlatformAdminUser(req.adminUser!.userId),
      creatorUserId: req.adminUser?.userId ?? null,
    });
    switch (result.kind) {
      case "created":
        return res.status(201).json({ organization: result.organization });
      case "invalid_slug":
        return res
          .status(400)
          .json(
            errorMessage(
              "Use a host slug with lowercase letters, numbers, and hyphens (2–48 characters).",
            ),
          );
      case "invalid_name":
        return res.status(400).json(errorMessage("Host name is required."));
      case "slug_taken":
        return res
          .status(409)
          .json(errorMessage("That host slug is already taken."));
      case "workspace_limit_reached":
        return res
          .status(409)
          .json(
            errorMessage(
              "Each account can only have one workspace. Add properties under your existing workspace instead.",
            ),
          );
    }
  }),
);
