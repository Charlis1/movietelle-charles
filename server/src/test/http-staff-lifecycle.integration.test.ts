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

function staffPath(reservationId: string, action: string): string {
  return `/api/staff/reservations/${reservationId}/${action}`;
}

if (!databaseUrl) {
  describe("HTTP staff lifecycle (integration)", () => {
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
  const { cleanupStaffLifecycleFixture, seedStaffLifecycleFixture } =
    await import("./staff-lifecycle-fixture.js");
  const { HTTP_TEST_PREFIX } = await import("./tenancy-fixture.js");
  const { pool } = await import("../db.js");
  const { initHttpTestAuth, signTestAdminToken } = await import(
    "./test-jwt.js"
  );

  type Fixture = Awaited<ReturnType<typeof seedStaffLifecycleFixture>>;

  let baseUrl = "";
  let closeServer: (() => Promise<void>) | undefined;
  let fixture: Fixture;
  let tokenStaff = "";
  let tokenOwnerOther = "";
  let tokenNoMembership = "";

  before(async () => {
    await initHttpTestAuth();
    const { prepareDatabase } = await import("../db/prepare.js");
    await prepareDatabase();
    const { default: app } = await import("../app.js");
    const server = await createHttpTestServer(app);
    baseUrl = server.baseUrl;
    closeServer = server.close;

    fixture = await seedStaffLifecycleFixture();
    tokenStaff = await signTestAdminToken(fixture.users.staff);
    tokenOwnerOther = await signTestAdminToken(fixture.users.ownerOtherOrg);
    tokenNoMembership = await signTestAdminToken(
      `${HTTP_TEST_PREFIX}lifecycle_outsider`,
    );
  });

  after(async () => {
    if (fixture) {
      await cleanupStaffLifecycleFixture();
    }
    await closeServer?.();
  });

  describe("HTTP staff lifecycle (integration)", () => {
    it("rejects unauthenticated staff transitions", async () => {
      const res = await httpJson(
        baseUrl,
        staffPath(fixture.reservation, "approve"),
        {
          method: "POST",
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(res.status, 401);
    });

    it("rejects staff transitions without organization membership", async () => {
      const res = await httpJson(
        baseUrl,
        staffPath(fixture.reservation, "approve"),
        {
          method: "POST",
          token: tokenNoMembership,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(res.status, 403);
    });

    it("rejects cross-organization staff access", async () => {
      const res = await httpJson(
        baseUrl,
        staffPath(fixture.reservation, "under-review"),
        {
          method: "POST",
          token: tokenOwnerOther,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(res.status, 403);
    });

    it("returns 404 for another organization's reservation", async () => {
      const res = await httpJson(
        baseUrl,
        staffPath(fixture.reservationOtherOrg, "approve"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(res.status, 404);
    });

    it("does not change another organization's reservation when staff is blocked", async () => {
      const rowBefore = await pool.query<{
        operational_status: string;
        registration_status: string | null;
      }>(
        `SELECT operational_status, payload->>'registrationStatus' AS registration_status
         FROM reservations WHERE id = $1`,
        [fixture.reservationOtherOrg],
      );
      const attempt = await httpJson(
        baseUrl,
        staffPath(fixture.reservationOtherOrg, "under-review"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(attempt.status, 404);
      const rowAfter = await pool.query<{
        operational_status: string;
        registration_status: string | null;
      }>(
        `SELECT operational_status, payload->>'registrationStatus' AS registration_status
         FROM reservations WHERE id = $1`,
        [fixture.reservationOtherOrg],
      );
      assert.deepEqual(rowAfter.rows[0], rowBefore.rows[0]);
    });

    it("rejects invalid registration state transitions", async () => {
      const approveEarly = await httpJson(
        baseUrl,
        staffPath(fixture.reservation, "approve"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(approveEarly.status, 409);
    });

    it("runs the full staff lifecycle on one reservation", async () => {
      const underReview = await httpJson(
        baseUrl,
        staffPath(fixture.reservation, "under-review"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(underReview.status, 200);

      const approve = await httpJson(
        baseUrl,
        staffPath(fixture.reservation, "approve"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(approve.status, 200);

      const release = await httpJson(
        baseUrl,
        staffPath(fixture.reservation, "release-access"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(release.status, 200);

      const arrival = await httpJson(
        baseUrl,
        staffPath(fixture.reservation, "confirm-arrival"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(arrival.status, 200);

      const checkout = await httpJson(
        baseUrl,
        staffPath(fixture.reservation, "checkout"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: fixture.org.slug,
        },
      );
      assert.equal(checkout.status, 200);
    });

    it("rejects reject-identity without a sufficient note", async () => {
      const { seedStaffLifecycleFixture: reseed } = await import(
        "./staff-lifecycle-fixture.js"
      );
      const second = await reseed();
      const underReview = await httpJson(
        baseUrl,
        staffPath(second.reservation, "under-review"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: second.org.slug,
        },
      );
      assert.equal(underReview.status, 200);

      const rejectShort = await httpJson(
        baseUrl,
        staffPath(second.reservation, "reject-identity"),
        {
          method: "POST",
          token: tokenStaff,
          organizationSlug: second.org.slug,
          body: { note: "too short" },
        },
      );
      assert.equal(rejectShort.status, 400);
    });
  });
}
