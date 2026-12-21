import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { after, before, describe, it } from "node:test";

const serverRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
config({ path: join(serverRoot, ".env.local") });

const databaseUrl = process.env.DATABASE_URL?.trim();
const requireDatabaseTests =
  process.env.CI === "true" || process.env.MOVIETELLE_REQUIRE_DB_TESTS === "1";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

if (!databaseUrl) {
  describe("HTTP tenancy security (integration)", () => {
    it("requires DATABASE_URL when CI or MOVIETELLE_REQUIRE_DB_TESTS is set", () => {
      if (requireDatabaseTests) {
        assert.fail(
          "DATABASE_URL must be set for HTTP integration tests in CI.",
        );
      }
    });
  });
} else {
  const { httpJson } = await import("./http-client.js");
  const { createHttpTestServer } = await import("./http-server.js");
  const { cleanupTenancyFixture, seedTenancyFixture } = await import(
    "./tenancy-fixture.js"
  );
  const { initHttpTestAuth, signTestAdminToken } = await import(
    "./test-jwt.js"
  );

  type TenancyFixture = Awaited<ReturnType<typeof seedTenancyFixture>>;

  let baseUrl = "";
  let closeServer: (() => Promise<void>) | undefined;
  let fixture: TenancyFixture;
  let tokenOwnerA = "";
  let tokenAdminA = "";
  let tokenStaffA = "";
  let tokenOwnerB = "";
  let tokenPlatform = "";
  let previousPlatformAdmins: string | undefined;

  before(async () => {
    await initHttpTestAuth();
    const { prepareDatabase } = await import("../db/prepare.js");
    await prepareDatabase();
    const { default: app } = await import("../app.js");
    const server = await createHttpTestServer(app);
    baseUrl = server.baseUrl;
    closeServer = server.close;

    fixture = await seedTenancyFixture();
    tokenOwnerA = await signTestAdminToken(fixture.users.ownerA);
    tokenAdminA = await signTestAdminToken(fixture.users.adminA);
    tokenStaffA = await signTestAdminToken(fixture.users.staffA);
    tokenOwnerB = await signTestAdminToken(fixture.users.ownerB);
    tokenPlatform = await signTestAdminToken(fixture.users.platform);

    previousPlatformAdmins = process.env.PLATFORM_ADMIN_USER_IDS;
    process.env.PLATFORM_ADMIN_USER_IDS = fixture.users.platform;
  });

  after(async () => {
    if (fixture) {
      await cleanupTenancyFixture(fixture);
    }
    process.env.PLATFORM_ADMIN_USER_IDS = previousPlatformAdmins;
    await closeServer?.();
  });

  describe("HTTP tenancy security (integration)", () => {
    it("rejects unauthenticated snapshot access", async () => {
      const res = await httpJson(baseUrl, "/api/snapshot", {
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(res.status, 401);
    });

    it("rejects cross-tenant organization context (GET snapshot)", async () => {
      const res = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenOwnerA,
        organizationSlug: fixture.orgB.slug,
      });
      assert.equal(res.status, 403);
    });

    it("scopes snapshot to organization via X-Organization-Slug", async () => {
      const resA = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenOwnerA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(resA.status, 200);
      const bodyA = asRecord(resA.body);
      const propertiesA = bodyA.properties as unknown[];
      assert.ok(
        propertiesA.some((row) => asRecord(row).id === fixture.propertyA),
      );
      assert.ok(
        !propertiesA.some((row) => asRecord(row).id === fixture.propertyB),
      );

      const resB = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenOwnerB,
        organizationSlug: fixture.orgB.slug,
      });
      assert.equal(resB.status, 200);
      const bodyB = asRecord(resB.body);
      const propertiesB = bodyB.properties as unknown[];
      assert.ok(
        propertiesB.some((row) => asRecord(row).id === fixture.propertyB),
      );
    });

    it("hides payment catalog from staff but not admin", async () => {
      const staffRes = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenStaffA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(staffRes.status, 200);
      const staffBody = asRecord(staffRes.body);
      assert.equal((staffBody.payments as unknown[]).length, 0);
      assert.equal((staffBody.paymentTransactions as unknown[]).length, 0);

      const adminRes = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenAdminA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(adminRes.status, 200);
      const adminBody = asRecord(adminRes.body);
      assert.ok((adminBody.payments as unknown[]).length >= 1);
    });

    it("restricts payments list to admin role", async () => {
      const staffRes = await httpJson(baseUrl, "/api/admin/lists/payments", {
        token: tokenStaffA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(staffRes.status, 403);

      const adminRes = await httpJson(baseUrl, "/api/admin/lists/payments", {
        token: tokenAdminA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(adminRes.status, 200);
    });

    it("allows staff to list guests for desk operations", async () => {
      const res = await httpJson(baseUrl, "/api/admin/lists/guests", {
        token: tokenStaffA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(res.status, 200);
    });

    it("rejects cross-tenant guest updates (PUT)", async () => {
      const res = await httpJson(
        baseUrl,
        `/api/admin/guests/${fixture.guestB}`,
        {
          method: "PUT",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: {
            id: fixture.guestB,
            fullName: "Hacked",
            email: "hacked@http-sec.test",
          },
        },
      );
      assert.equal(res.status, 404);
    });

    it("rejects cross-tenant payment patches (PATCH)", async () => {
      const crossOrgMembership = await httpJson(
        baseUrl,
        `/api/admin/payments/${fixture.paymentA}`,
        {
          method: "PATCH",
          token: tokenAdminA,
          organizationSlug: fixture.orgB.slug,
          body: { status: "paid" },
        },
      );
      assert.equal(crossOrgMembership.status, 403);

      const unknownPayment = await httpJson(
        baseUrl,
        `/api/admin/payments/${fixture.paymentA}_missing`,
        {
          method: "PATCH",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: { status: "paid" },
        },
      );
      assert.equal(unknownPayment.status, 404);

      const staffDenied = await httpJson(
        baseUrl,
        `/api/admin/payments/${fixture.paymentA}`,
        {
          method: "PATCH",
          token: tokenStaffA,
          organizationSlug: fixture.orgA.slug,
          body: { status: "paid" },
        },
      );
      assert.equal(staffDenied.status, 403);
    });

    it("blocks payment reservation reassignment in PATCH body", async () => {
      const res = await httpJson(
        baseUrl,
        `/api/admin/payments/${fixture.paymentA}`,
        {
          method: "PATCH",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: {
            status: "partial",
            reservationId: fixture.reservationB,
          },
        },
      );
      assert.equal(res.status, 400);
    });

    it("rejects cross-tenant room block delete (DELETE)", async () => {
      const res = await httpJson(
        baseUrl,
        `/api/admin/rooms/${fixture.roomB}/blocks/${fixture.blockB}`,
        {
          method: "DELETE",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.equal(res.status, 404);
    });

    it("rejects cross-tenant room block create (POST)", async () => {
      const res = await httpJson(
        baseUrl,
        `/api/admin/rooms/${fixture.roomB}/blocks`,
        {
          method: "POST",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: {
            from: "2030-10-01",
            to: "2030-10-05",
            reason: "cross-tenant attempt",
          },
        },
      );
      assert.equal(res.status, 404);
    });

    it("enforces owner-only settings and staff task room ownership", async () => {
      const staffSettings = await httpJson(baseUrl, "/api/admin/settings", {
        method: "PATCH",
        token: tokenStaffA,
        organizationSlug: fixture.orgA.slug,
        body: { propertyName: "Staff override" },
      });
      assert.equal(staffSettings.status, 403);

      const ownerSettings = await httpJson(baseUrl, "/api/admin/settings", {
        method: "PATCH",
        token: tokenOwnerA,
        organizationSlug: fixture.orgA.slug,
        body: { propertyName: "Owner override" },
      });
      assert.equal(ownerSettings.status, 200);

      const badTaskRoom = await httpJson(
        baseUrl,
        `/api/admin/tasks/${fixture.taskA}`,
        {
          method: "PATCH",
          token: tokenStaffA,
          organizationSlug: fixture.orgA.slug,
          body: { roomId: fixture.roomB },
        },
      );
      assert.equal(badTaskRoom.status, 400);

      const goodTask = await httpJson(
        baseUrl,
        `/api/admin/tasks/${fixture.taskA}`,
        {
          method: "PATCH",
          token: tokenStaffA,
          organizationSlug: fixture.orgA.slug,
          body: { status: "done" },
        },
      );
      assert.equal(goodTask.status, 200);
    });

    it("denies platform admin tenant snapshot without membership", async () => {
      const res = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenPlatform,
        organizationSlug: fixture.orgB.slug,
      });
      assert.equal(res.status, 403);
    });

    it("exposes platform session and marketplace routes only with platform role", async () => {
      const session = await httpJson(
        baseUrl,
        "/api/admin/marketplace/session",
        { token: tokenPlatform },
      );
      assert.equal(session.status, 200);
      assert.equal(asRecord(session.body).platformAdmin, true);

      const listings = await httpJson(
        baseUrl,
        "/api/admin/marketplace/listings",
        { token: tokenPlatform },
      );
      assert.equal(listings.status, 200);

      const deniedListings = await httpJson(
        baseUrl,
        "/api/admin/marketplace/listings",
        { token: tokenAdminA },
      );
      assert.equal(deniedListings.status, 403);
    });

    it("rejects cross-tenant property and room PUT", async () => {
      const crossProperty = await httpJson(
        baseUrl,
        `/api/admin/properties/${fixture.propertyB}`,
        {
          method: "PUT",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: {
            id: fixture.propertyB,
            name: "Hijacked B",
            slug: "prop-b-hijack",
          },
        },
      );
      assert.equal(crossProperty.status, 404);

      const inOrgProperty = await httpJson(
        baseUrl,
        `/api/admin/properties/${fixture.propertyA}`,
        {
          method: "PUT",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: {
            id: fixture.propertyA,
            name: "Property A updated",
            slug: "prop-a",
          },
        },
      );
      assert.equal(inOrgProperty.status, 200);

      const crossRoom = await httpJson(
        baseUrl,
        `/api/admin/rooms/${fixture.roomB}`,
        {
          method: "PUT",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: {
            id: fixture.roomB,
            propertyId: fixture.propertyB,
            roomTypeId: fixture.roomTypeB,
            status: "available",
          },
        },
      );
      assert.equal(crossRoom.status, 400);

      const staffProperty = await httpJson(
        baseUrl,
        `/api/admin/properties/${fixture.propertyA}`,
        {
          method: "PUT",
          token: tokenStaffA,
          organizationSlug: fixture.orgA.slug,
          body: {
            id: fixture.propertyA,
            name: "Staff edit",
            slug: "prop-a",
          },
        },
      );
      assert.equal(staffProperty.status, 403);
    });

    it("authorizes staff reservation routes and ID document access", async () => {
      const unauth = await httpJson(
        baseUrl,
        `/api/staff/reservations/${fixture.reservationA}/id-document`,
        { organizationSlug: fixture.orgA.slug },
      );
      assert.equal(unauth.status, 401);

      const crossOrg = await httpJson(
        baseUrl,
        `/api/staff/reservations/${fixture.reservationA}/id-document`,
        {
          token: tokenStaffA,
          organizationSlug: fixture.orgB.slug,
        },
      );
      assert.equal(crossOrg.status, 403);

      const foreignReservation = await httpJson(
        baseUrl,
        `/api/staff/reservations/${fixture.reservationB}/id-document`,
        {
          token: tokenStaffA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.equal(foreignReservation.status, 404);

      const allowed = await httpJson(
        baseUrl,
        `/api/staff/reservations/${fixture.reservationA}/id-document`,
        {
          token: tokenStaffA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.ok(
        allowed.status === 200 || allowed.status === 500,
        `expected 200 or 500 (storage), got ${allowed.status}`,
      );
      if (allowed.status === 200) {
        const body = asRecord(allowed.body);
        assert.equal(typeof body.downloadUrl, "string");
        assert.ok((body.downloadUrl as string).length > 0);
      }
    });

    it("authorizes realtime seal by membership and staff role", async () => {
      const unauth = await httpJson(
        baseUrl,
        "/api/admin/realtime/admin-queues/seal",
        { method: "POST", organizationSlug: fixture.orgA.slug, body: {} },
      );
      assert.equal(unauth.status, 401);

      const crossOrg = await httpJson(
        baseUrl,
        "/api/admin/realtime/admin-queues/seal",
        {
          method: "POST",
          token: tokenStaffA,
          organizationSlug: fixture.orgB.slug,
          body: {},
        },
      );
      assert.equal(crossOrg.status, 403);

      const allowed = await httpJson(
        baseUrl,
        "/api/admin/realtime/admin-queues/seal",
        {
          method: "POST",
          token: tokenStaffA,
          organizationSlug: fixture.orgA.slug,
          body: {},
        },
      );
      assert.ok(
        allowed.status === 200 || allowed.status === 503,
        `expected 200 or 503 (realtime config), got ${allowed.status}`,
      );
    });

    it("rejects cross-tenant reservation stay patch", async () => {
      const res = await httpJson(
        baseUrl,
        `/api/admin/reservations/${fixture.reservationB}`,
        {
          method: "PATCH",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: { notes: "cross-tenant" },
        },
      );
      assert.equal(res.status, 404);
    });
  });
}
