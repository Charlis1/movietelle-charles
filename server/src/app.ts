import cors from "cors";
import express from "express";
import { asyncRoute } from "./async-route.js";
import { adminMarketplaceListingsRouter } from "./routes/admin-marketplace-listings.js";
import { adminMembershipsRouter } from "./routes/admin-memberships.js";
import { adminOrganizationListingRouter } from "./routes/admin-organization-listing.js";
import { adminOrganizationMembersRouter } from "./routes/admin-organization-members.js";
import { adminPropertyListingRouter } from "./routes/admin-property-listing.js";
import { adminOrganizationsRouter } from "./routes/admin-organizations.js";
import { adminListsRouter } from "./routes/admin-lists.js";
import { adminResourcesRouter } from "./routes/admin-resources.js";
import { adminRealtimeRouter } from "./routes/admin-realtime.js";
import { envInt } from "./lib/env-int.js";
import { requireAdminAuth } from "./middleware/admin-auth.js";
import {
  adminApiRateLimit,
  bookingBeginRateLimit,
  bookingRateLimit,
  guestGuessRateLimit,
  guestRateLimit,
  guestUploadRateLimit,
  hitpayRateLimit,
  neonDiagnosticsRateLimit,
  publicBrowseRateLimit,
} from "./middleware/public-rate-limit.js";
import { requirePlatformAdmin } from "./middleware/require-platform-admin.js";
import { guestBookingsRouter } from "./routes/guest-bookings.js";
import { guestCheckInRouter } from "./routes/guest-check-in.js";
import { internalAuthRateLimitRouter } from "./routes/internal-auth-rate-limit.js";
import { publicBookingRouter } from "./routes/public-booking.js";
import { publicHitpayRouter } from "./routes/public-hitpay.js";
import { publicMarketplaceRouter } from "./routes/public-marketplace.js";
import { snapshotRouter } from "./routes/snapshot.js";
import { staffProfileRouter } from "./routes/staff-profile.js";
import { staffReservationsRouter } from "./routes/staff-reservations.js";
import { authConfig, runNeonSmokeTests } from "./neon-services.js";

const app = express();
app.disable("x-powered-by");

// Per-IP limits use req.ip. Only trust X-Forwarded-For from known proxies, or
// a visitor could send a new fake address with every request.
app.set("trust proxy", envInt("TRUST_PROXY_HOPS", 0, 0));

const securityHeaders: express.RequestHandler = (_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  res.setHeader("X-Frame-Options", "DENY");
  if (process.env.NODE_ENV === "production") {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
  next();
};
app.use(securityHeaders);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
  }),
);
app.use(
  express.json({
    limit: "100kb",
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody =
        buf.toString("utf8");
    },
  }),
);

// Prevent browsers or proxies from caching authenticated or tenant-scoped
// responses across accounts or organizations.
const noStoreAuthenticated: express.RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.vary("Authorization");
  res.vary("X-Organization-Slug");
  next();
};
app.use(
  ["/api/admin", "/api/snapshot", "/api/staff", "/api/neon"],
  noStoreAuthenticated,
);

app.use("/api/internal/auth-rate-limit", internalAuthRateLimitRouter);
app.use("/api/guest", guestRateLimit(), guestGuessRateLimit());
app.post("/api/guest/check-in/:token/id-upload", guestUploadRateLimit());
app.use("/api/guest", guestCheckInRouter);
app.use("/api/guest", guestBookingsRouter);
app.use("/api/public/catalog", publicBrowseRateLimit());
app.use("/api/public/marketplace", publicBrowseRateLimit());
app.use("/api/public/booking", bookingRateLimit());
app.use("/api/public/booking/confirmation", guestGuessRateLimit());
app.post("/api/public/booking/holds/:holdId/release", guestGuessRateLimit());
app.post("/api/public/booking/begin", bookingBeginRateLimit());
app.use("/api/public", publicBookingRouter);
app.use("/api/public/payments/hitpay", hitpayRateLimit(), publicHitpayRouter);
app.use("/api/public", publicMarketplaceRouter);
app.use(["/api/admin", "/api/staff", "/api/snapshot"], adminApiRateLimit());
app.use("/api/neon", neonDiagnosticsRateLimit());
app.use("/api/admin/memberships", adminMembershipsRouter);
app.use("/api/admin/organization", adminOrganizationListingRouter);
app.use("/api/admin/organization", adminOrganizationMembersRouter);
app.use("/api/admin/organizations", adminOrganizationsRouter);
app.use("/api/admin/marketplace", adminMarketplaceListingsRouter);
app.use("/api", snapshotRouter);
// Mounted before the generic /api/admin routers below so each request runs
// auth, organization, and membership middleware once instead of 2-3x.
app.use("/api/admin/staff-profile", staffProfileRouter);
app.use("/api/admin/lists", adminListsRouter);
app.use("/api/admin/realtime", adminRealtimeRouter);
app.use("/api/admin", adminPropertyListingRouter);
app.use("/api/admin", adminResourcesRouter);
app.use("/api/staff", staffReservationsRouter);

app.get("/", (_req, res) => {
  res.json({ message: "Movietelle self check-in API" });
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get(
  "/api/neon/config",
  requireAdminAuth,
  requirePlatformAdmin(),
  (_req, res) => {
    res.json({
      auth: authConfig(),
      uploadsBucket: "uploads",
      realtimeUrl: process.env.NEON_REALTIME_URL,
    });
  },
);

app.get(
  "/api/neon/smoke",
  requireAdminAuth,
  requirePlatformAdmin(),
  asyncRoute(async (_req, res) => {
    const services = await runNeonSmokeTests();
    const ok = Object.values(services).every((entry) => entry.ok);
    res.status(ok ? 200 : 503).json({ ok, services });
  }),
);

app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    const status =
      typeof (error as { status?: unknown })?.status === "number"
        ? (error as { status: number }).status
        : typeof (error as { statusCode?: unknown })?.statusCode === "number"
          ? (error as { statusCode: number }).statusCode
          : 500;

    if (status >= 400 && status < 500) {
      const message =
        status === 413 ? "Request body is too large." : "Invalid request body.";
      if (!res.headersSent) {
        res.status(status).json({ error: { message } });
      }
      return;
    }

    console.error("request failed", error);
    if (!res.headersSent) {
      res.status(500).json({ error: { message: "Internal server error." } });
    }
  },
);

export default app;
