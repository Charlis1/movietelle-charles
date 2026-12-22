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
  describe("HTTP organization team (integration)", () => {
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
  let tokenOutsider = "";
  let tokenUnverified = "";
  let tokenVerified = "";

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
    tokenOutsider = await signTestAdminToken(
      `${fixture.users.ownerB}-outsider`,
      "outsider@http-test.local",
    );
    tokenUnverified = await signTestAdminToken(
      `${fixture.users.ownerA}-unverified`,
      "unverified@http-test.local",
      false,
    );
    tokenVerified = await signTestAdminToken(
      `${fixture.users.ownerA}-unverified`,
      "unverified@http-test.local",
      true,
    );
  });

  after(async () => {
    if (fixture) {
      const { pool } = await import("../db.js");
      await pool.query(
        "DELETE FROM staff_profiles WHERE user_id = ANY($1::text[])",
        [[fixture.users.ownerA, `${fixture.users.ownerA}-new-signup`]],
      );
      await cleanupTenancyFixture(fixture);
    }
    await closeServer?.();
  });

  describe("HTTP organization team (integration)", () => {
    it("patches host profile for admins", async () => {
      const res = await httpJson(baseUrl, "/api/admin/organization/profile", {
        method: "PATCH",
        token: tokenOwnerA,
        organizationSlug: fixture.orgA.slug,
        body: { name: "Org A Host", tagline: "Welcoming stays" },
      });
      assert.equal(res.status, 200);
      const body = asRecord(res.body);
      assert.equal(body.name, "Org A Host");
      assert.equal(body.tagline, "Welcoming stays");

      const listing = await httpJson(
        baseUrl,
        "/api/admin/organization/listing",
        {
          token: tokenOwnerA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.equal(listing.status, 200);
      const listingBody = asRecord(listing.body);
      assert.equal(listingBody.name, "Org A Host");
      assert.equal(listingBody.tagline, "Welcoming stays");
    });

    it("lists members and blocks staff from inviting teammates", async () => {
      const list = await httpJson(baseUrl, "/api/admin/organization/members", {
        token: tokenOwnerA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(list.status, 200);
      const members = asRecord(list.body).members as unknown[];
      assert.ok(Array.isArray(members) && members.length >= 3);

      const invite = await httpJson(
        baseUrl,
        "/api/admin/organization/members/invites",
        {
          method: "POST",
          token: tokenStaffA,
          organizationSlug: fixture.orgA.slug,
          body: { email: "new-staff@http-test.local", role: "staff" },
        },
      );
      assert.equal(invite.status, 403);
    });

    it("blocks property listing submit until catalog readiness is met", async () => {
      const submit = await httpJson(
        baseUrl,
        `/api/admin/properties/${fixture.propertyA}/listing/submit`,
        {
          method: "POST",
          token: tokenOwnerA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.equal(submit.status, 409);
      const errorBody = asRecord(asRecord(submit.body).error);
      const issues = errorBody.issues as unknown;
      assert.ok(Array.isArray(issues) && issues.length > 0);
    });

    it("prevents admins from managing owners or other admins", async () => {
      const demoteOwner = await httpJson(
        baseUrl,
        `/api/admin/organization/members/${fixture.users.ownerA}`,
        {
          method: "PATCH",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: { role: "staff" },
        },
      );
      assert.equal(demoteOwner.status, 403);

      const removeOwner = await httpJson(
        baseUrl,
        `/api/admin/organization/members/${fixture.users.ownerA}`,
        {
          method: "DELETE",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.equal(removeOwner.status, 403);

      const ownerDemotesAdmin = await httpJson(
        baseUrl,
        `/api/admin/organization/members/${fixture.users.adminA}`,
        {
          method: "PATCH",
          token: tokenOwnerA,
          organizationSlug: fixture.orgA.slug,
          body: { role: "staff" },
        },
      );
      assert.equal(ownerDemotesAdmin.status, 200);
    });

    it("accepts invites when the user authenticates", async () => {
      const snapshotDenied = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenOutsider,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(snapshotDenied.status, 403);

      const invite = await httpJson(
        baseUrl,
        "/api/admin/organization/members/invites",
        {
          method: "POST",
          token: tokenOwnerA,
          organizationSlug: fixture.orgA.slug,
          body: { email: "outsider@http-test.local", role: "staff" },
        },
      );
      assert.equal(invite.status, 201);

      const snapshotGranted = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenOutsider,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(snapshotGranted.status, 200);
    });

    it("only accepts invites for verified Neon Auth emails", async () => {
      const invite = await httpJson(
        baseUrl,
        "/api/admin/organization/members/invites",
        {
          method: "POST",
          token: tokenOwnerA,
          organizationSlug: fixture.orgA.slug,
          body: { email: "unverified@http-test.local", role: "staff" },
        },
      );
      assert.equal(invite.status, 201);

      const unverified = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenUnverified,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(unverified.status, 403);

      const pending = await httpJson(
        baseUrl,
        "/api/admin/organization/members",
        {
          token: tokenOwnerA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      const pendingInvites = asRecord(pending.body).pendingInvites as Array<
        Record<string, unknown>
      >;
      assert.ok(
        pendingInvites.some(
          (entry) => entry.email === "unverified@http-test.local",
        ),
      );

      const verified = await httpJson(baseUrl, "/api/snapshot", {
        token: tokenVerified,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(verified.status, 200);
    });

    it("saves and then updates the staff profile", async () => {
      const save = (firstName: string, lastName: string) =>
        httpJson(baseUrl, "/api/admin/staff-profile", {
          method: "PUT",
          token: tokenOwnerA,
          organizationSlug: fixture.orgA.slug,
          body: { firstName, lastName },
        });
      const load = () =>
        httpJson(baseUrl, "/api/admin/staff-profile", {
          token: tokenOwnerA,
          organizationSlug: fixture.orgA.slug,
        });

      const created = await save("Ana", "Reyes");
      assert.equal(created.status, 200);
      assert.equal(asRecord((await load()).body).firstName, "Ana");

      const updated = await save("Ana Maria", "Reyes");
      assert.equal(updated.status, 200);
      const profile = asRecord((await load()).body);
      assert.equal(profile.firstName, "Ana Maria");
      assert.equal(profile.lastName, "Reyes");
      assert.equal(profile.email, `${fixture.users.ownerA}@http-test.local`);
    });

    it("saves the profile of a new sign-up with no organization", async () => {
      const token = await signTestAdminToken(
        `${fixture.users.ownerA}-new-signup`,
        "new-signup@http-test.local",
      );
      const saved = await httpJson(baseUrl, "/api/admin/staff-profile", {
        method: "PUT",
        token,
        body: { firstName: "Nina", lastName: "Cruz" },
      });
      assert.equal(saved.status, 200);

      const loaded = await httpJson(baseUrl, "/api/admin/staff-profile", {
        token,
      });
      assert.equal(loaded.status, 200);
      assert.equal(asRecord(loaded.body).firstName, "Nina");
    });
  });
}
