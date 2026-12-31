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
  describe("HTTP admin QA features (integration)", () => {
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
  const { pool } = await import("../db.js");

  type TenancyFixture = Awaited<ReturnType<typeof seedTenancyFixture>>;

  let baseUrl = "";
  let closeServer: (() => Promise<void>) | undefined;
  let fixture: TenancyFixture;
  let tokenAdminA = "";
  let tokenStaffA = "";
  const createdReservationIds: string[] = [];
  const createdGuestIds: string[] = [];
  const createdPaymentIds: string[] = [];
  const createdTxnIds: string[] = [];
  const createdActivityIds: string[] = [];

  before(async () => {
    await initHttpTestAuth();
    const { prepareDatabase } = await import("../db/prepare.js");
    await prepareDatabase();
    const { default: app } = await import("../app.js");
    const server = await createHttpTestServer(app);
    baseUrl = server.baseUrl;
    closeServer = server.close;

    fixture = await seedTenancyFixture();
    tokenAdminA = await signTestAdminToken(fixture.users.adminA);
    tokenStaffA = await signTestAdminToken(fixture.users.staffA);
  });

  after(async () => {
    if (createdActivityIds.length) {
      await pool.query(`DELETE FROM activities WHERE id = ANY($1::text[])`, [
        createdActivityIds,
      ]);
    }
    if (createdTxnIds.length) {
      await pool.query(
        `DELETE FROM payment_transactions WHERE id = ANY($1::text[])`,
        [createdTxnIds],
      );
    }
    if (createdPaymentIds.length) {
      await pool.query(`DELETE FROM payments WHERE id = ANY($1::text[])`, [
        createdPaymentIds,
      ]);
    }
    if (createdReservationIds.length) {
      await pool.query(
        `DELETE FROM room_stay_locks WHERE source_id = ANY($1::text[])`,
        [createdReservationIds],
      );
      await pool.query(`DELETE FROM reservations WHERE id = ANY($1::text[])`, [
        createdReservationIds,
      ]);
    }
    if (createdGuestIds.length) {
      await pool.query(`DELETE FROM guests WHERE id = ANY($1::text[])`, [
        createdGuestIds,
      ]);
    }
    if (fixture) {
      await cleanupTenancyFixture(fixture);
    }
    await closeServer?.();
  });

  describe("HTTP admin QA features (integration)", () => {
    it("blocks staff from creating manual bookings and deleting resources", async () => {
      const bookingRes = await httpJson(baseUrl, "/api/admin/reservations", {
        method: "POST",
        token: tokenStaffA,
        organizationSlug: fixture.orgA.slug,
        body: {
          roomId: fixture.roomA,
          checkIn: "2028-04-01",
          checkOut: "2028-04-03",
          adults: 2,
          children: 0,
          guest: {
            fullName: "Staff Blocked",
            email: "blocked@example.com",
            phone: "+63 917 000 0000",
          },
        },
      });
      assert.equal(bookingRes.status, 403);

      const deleteRoomRes = await httpJson(
        baseUrl,
        `/api/admin/rooms/${fixture.roomA}`,
        {
          method: "DELETE",
          token: tokenStaffA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.equal(deleteRoomRes.status, 403);
    });

    it("creates a manual booking with inventory lock and rejects overlapping dates", async () => {
      const createRes = await httpJson(baseUrl, "/api/admin/reservations", {
        method: "POST",
        token: tokenAdminA,
        organizationSlug: fixture.orgA.slug,
        body: {
          roomId: fixture.roomA,
          checkIn: "2028-05-10",
          checkOut: "2028-05-12",
          adults: 2,
          children: 0,
          guest: {
            fullName: "Walk In Guest",
            email: "walkin@example.com",
            phone: "+63 917 555 1234",
          },
          paymentStatus: "paid",
          paymentMethod: "GCash",
          notes: "Desk booking QA",
        },
      });
      assert.equal(createRes.status, 201);
      const body = asRecord(createRes.body);
      const reservation = asRecord(body.reservation);
      const guest = asRecord(body.guest);
      const payment = asRecord(body.payment);
      const transaction = asRecord(body.transaction);
      const activity = asRecord(body.activity);

      assert.equal(typeof reservation.id, "string");
      assert.equal(typeof reservation.token, "string");
      assert.equal(reservation.paymentStatus, "paid");
      assert.equal(reservation.balance, 0);
      assert.equal(payment.reservationId, reservation.id);

      createdReservationIds.push(String(reservation.id));
      createdGuestIds.push(String(guest.id));
      if (typeof payment.id === "string") createdPaymentIds.push(payment.id);
      if (typeof transaction.id === "string")
        createdTxnIds.push(transaction.id);
      if (typeof activity.id === "string") createdActivityIds.push(activity.id);

      const overlapRes = await httpJson(baseUrl, "/api/admin/reservations", {
        method: "POST",
        token: tokenAdminA,
        organizationSlug: fixture.orgA.slug,
        body: {
          roomId: fixture.roomA,
          checkIn: "2028-05-11",
          checkOut: "2028-05-13",
          adults: 1,
          children: 0,
          guest: {
            fullName: "Overlap Guest",
            email: "overlap@example.com",
            phone: "+63 917 555 9999",
          },
        },
      });
      assert.equal(overlapRes.status, 409);
    });

    it("guards deletion of resources with reservations and deletes unused resources cleanly", async () => {
      const busyRoomRes = await httpJson(
        baseUrl,
        `/api/admin/rooms/${fixture.roomA}`,
        {
          method: "DELETE",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.equal(busyRoomRes.status, 409);

      const busyPropertyRes = await httpJson(
        baseUrl,
        `/api/admin/properties/${fixture.propertyA}`,
        {
          method: "DELETE",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.equal(busyPropertyRes.status, 409);

      const propId = `prop-del-${Date.now()}`;
      const rtId = `rt-del-${Date.now()}`;
      const roomId = `room-del-${Date.now()}`;

      const putProp = await httpJson(
        baseUrl,
        `/api/admin/properties/${propId}`,
        {
          method: "PUT",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
          body: {
            id: propId,
            name: "Scratch Property",
            slug: propId,
            city: "Manila",
            province: "Metro Manila",
            address: "123 QA St",
          },
        },
      );
      assert.equal(putProp.status, 200);

      const putRt = await httpJson(baseUrl, `/api/admin/room-types/${rtId}`, {
        method: "PUT",
        token: tokenAdminA,
        organizationSlug: fixture.orgA.slug,
        body: {
          id: rtId,
          propertyId: propId,
          name: "Scratch Suite",
          capacity: 2,
          baseRate: 2500,
          sizeSqm: 0,
        },
      });
      assert.equal(putRt.status, 200);

      const putRoom = await httpJson(baseUrl, `/api/admin/rooms/${roomId}`, {
        method: "PUT",
        token: tokenAdminA,
        organizationSlug: fixture.orgA.slug,
        body: {
          id: roomId,
          propertyId: propId,
          roomTypeId: rtId,
          name: "Scratch 101",
          type: "Scratch Suite",
          capacity: 2,
          ratePerNight: 2500,
          sizeSqm: 0,
          status: "ready",
        },
      });
      assert.equal(putRoom.status, 200);

      // Cannot delete room type while room still references it.
      const rtBusy = await httpJson(baseUrl, `/api/admin/room-types/${rtId}`, {
        method: "DELETE",
        token: tokenAdminA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(rtBusy.status, 409);

      // Delete room -> delete room type -> delete property.
      const delRoom = await httpJson(baseUrl, `/api/admin/rooms/${roomId}`, {
        method: "DELETE",
        token: tokenAdminA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(delRoom.status, 204);

      const delRt = await httpJson(baseUrl, `/api/admin/room-types/${rtId}`, {
        method: "DELETE",
        token: tokenAdminA,
        organizationSlug: fixture.orgA.slug,
      });
      assert.equal(delRt.status, 204);

      const delProp = await httpJson(
        baseUrl,
        `/api/admin/properties/${propId}`,
        {
          method: "DELETE",
          token: tokenAdminA,
          organizationSlug: fixture.orgA.slug,
        },
      );
      assert.equal(delProp.status, 204);
    });
  });
}
