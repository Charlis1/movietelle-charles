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

const PREFIX = "http_sec_rsl_";

function id(label: string): string {
  return `${PREFIX}${label}`;
}

async function cleanupRoomStayLockFixture() {
  const { pool } = await import("../db.js");
  await pool.query(
    `DELETE FROM room_stay_lock_inventory_conflicts
     WHERE id LIKE 'rslc_pair_' || $1 || '%' OR room_id LIKE $1`,
    [`${PREFIX}%`],
  );
  await pool.query(`DELETE FROM room_stay_locks WHERE source_id LIKE $1`, [
    `${PREFIX}%`,
  ]);
  await pool.query(`DELETE FROM booking_holds WHERE id LIKE $1`, [
    `${PREFIX}%`,
  ]);
  await pool.query(`DELETE FROM reservations WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM guests WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM rooms WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM room_types WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM properties WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM organizations WHERE id LIKE $1`, [
    `${PREFIX}%`,
  ]);
}

async function seedMinimalRoom(orgId: string, propertyId: string) {
  const { pool } = await import("../db.js");
  const roomType = id("rt");
  const room = id("room");
  await pool.query(
    `INSERT INTO organizations (id, slug, payload) VALUES ($1, $2, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [orgId, `${orgId}-slug`],
  );
  await pool.query(
    `INSERT INTO properties (id, organization_id, payload) VALUES ($1, $2, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [propertyId, orgId],
  );
  await pool.query(
    `INSERT INTO room_types (id, property_id, payload) VALUES ($1, $2, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [roomType, propertyId],
  );
  await pool.query(
    `INSERT INTO rooms (id, property_id, payload) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [
      room,
      propertyId,
      JSON.stringify({ roomTypeId: roomType, status: "available" }),
    ],
  );
  return room;
}

if (!databaseUrl) {
  describe("room stay locks (integration)", () => {
    it("requires DATABASE_URL when CI or MOVIETELLE_REQUIRE_DB_TESTS is set", () => {
      if (requireDatabaseTests) {
        assert.fail(
          "DATABASE_URL must be set for HTTP integration tests in CI.",
        );
      }
    });
  });
} else {
  const { pool } = await import("../db.js");
  const { runHoldExpirySweep } = await import(
    "../booking/hold-expiry-sweep.js"
  );
  const { HTTP_TEST_PREFIX } = await import("./tenancy-fixture.js");
  const { createHttpTestServer } = await import("./http-server.js");
  const { beginBookingBody, cleanupBookingFixture, seedBookingFixture } =
    await import("./booking-fixture.js");
  const { httpJson } = await import("./http-client.js");

  let baseUrl = "";
  let closeServer: (() => Promise<void>) | undefined;

  before(async () => {
    const { prepareDatabase } = await import("../db/prepare.js");
    await prepareDatabase();
    await cleanupRoomStayLockFixture();
    const { default: app } = await import("../app.js");
    const server = await createHttpTestServer(app);
    baseUrl = server.baseUrl;
    closeServer = server.close;
  });

  after(async () => {
    await cleanupRoomStayLockFixture();
    await closeServer?.();
  });

  describe("room stay locks (integration)", () => {
    it("backfills an active reservation lock when missing", async () => {
      const orgId = id("org");
      const propertyId = id("prop");
      const room = await seedMinimalRoom(orgId, propertyId);
      const guestId = id("guest");
      const resId = id("res_solo");
      await pool.query(
        `INSERT INTO guests (id, organization_id, payload) VALUES ($1, $2, '{"fullName":"Solo"}'::jsonb)`,
        [guestId, orgId],
      );
      await pool.query(
        `INSERT INTO reservations (
           id, token, guest_id, property_id, room_id, check_in, check_out,
           booking_status, operational_status, payload
         ) VALUES ($1, $2, $3, $4, $5, '2033-01-10', '2033-01-15', 'confirmed', 'not_started', '{}'::jsonb)`,
        [resId, `${resId}-tok`, guestId, propertyId, room],
      );

      await pool.query(
        `SELECT movietelle_backfill_missing_reservation_locks()`,
      );
      const lock = await pool.query<{ status: string }>(
        `SELECT status FROM room_stay_locks WHERE source_id = $1 AND lock_kind = 'reservation'`,
        [resId],
      );
      assert.equal(lock.rows[0]?.status, "active");
    });

    it("records overlapping historical reservations and blocks coverage assert", async () => {
      const orgId = id("org_overlap");
      const propertyId = id("prop_overlap");
      const room = await seedMinimalRoom(orgId, propertyId);
      const guestId = id("guest_overlap");
      await pool.query(
        `INSERT INTO guests (id, organization_id, payload) VALUES ($1, $2, '{}'::jsonb)`,
        [guestId, orgId],
      );
      const resA = id("res_a");
      const resB = id("res_b");
      await pool.query(
        `INSERT INTO reservations (
           id, token, guest_id, property_id, room_id, check_in, check_out,
           booking_status, operational_status, payload
         ) VALUES
         ($1, $2, $3, $4, $5, '2033-02-01', '2033-02-10', 'confirmed', 'not_started', '{}'::jsonb),
         ($6, $7, $3, $4, $5, '2033-02-05', '2033-02-12', 'confirmed', 'not_started', '{}'::jsonb)`,
        [resA, `${resA}-tok`, guestId, propertyId, room, resB, `${resB}-tok`],
      );

      await pool.query(`SELECT movietelle_refresh_inventory_conflicts()`);
      const conflicts = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM room_stay_lock_inventory_conflicts
         WHERE id = $1`,
        [`rslc_pair_${[resA, resB].toSorted().join("__")}`],
      );
      assert.equal(Number(conflicts.rows[0]?.count ?? 0), 1);

      await assert.rejects(
        () => pool.query(`SELECT movietelle_assert_inventory_lock_coverage()`),
        /unresolved conflict|backfill incomplete/i,
      );

      await pool.query(
        `DELETE FROM room_stay_lock_inventory_conflicts WHERE id LIKE $1`,
        [`rslc_pair_${PREFIX}%`],
      );
    });

    it("expires stale hold locks via sweep without touching converted locks", async () => {
      const orgId = id("org_sweep");
      const propertyId = id("prop_sweep");
      const room = await seedMinimalRoom(orgId, propertyId);
      const holdId = id("hold_stale");
      const convertedHoldId = id("hold_converted");
      const past = new Date(Date.now() - 120_000).toISOString();

      await pool.query(
        `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)`,
        [
          holdId,
          JSON.stringify({
            id: holdId,
            roomId: room,
            checkIn: "2033-03-01T14:00",
            checkOut: "2033-03-01T18:00",
            status: "active",
            expiresAt: past,
          }),
        ],
      );
      await pool.query(
        `INSERT INTO room_stay_locks (
           id, room_id, check_in, check_out, lock_kind, source_id, status, expires_at
         ) VALUES ($1, $2, '2033-03-01T14:00+08', '2033-03-01T18:00+08', 'hold', $3, 'active', $4::timestamptz)`,
        [`${holdId}_lock`, room, holdId, past],
      );
      await pool.query(
        `INSERT INTO room_stay_locks (
           id, room_id, check_in, check_out, lock_kind, source_id, status, expires_at
         ) VALUES ($1, $2, '2033-04-01T14:00+08', '2033-04-01T18:00+08', 'hold', $3, 'converted', $4::timestamptz)`,
        [`${convertedHoldId}_lock`, room, convertedHoldId, past],
      );

      const expiredIds = await runHoldExpirySweep();
      assert.ok(expiredIds.includes(holdId));

      const rows = await pool.query<{ source_id: string; status: string }>(
        `SELECT source_id, status FROM room_stay_locks
         WHERE source_id = ANY($1::text[])`,
        [[holdId, convertedHoldId]],
      );
      const bySource = Object.fromEntries(
        rows.rows.map((row) => [row.source_id, row.status]),
      );
      assert.equal(bySource[holdId], "expired");
      assert.equal(bySource[convertedHoldId], "converted");

      const holdPayload = await pool.query<{ status: string }>(
        `SELECT payload->>'status' AS status FROM booking_holds WHERE id = $1`,
        [holdId],
      );
      assert.equal(holdPayload.rows[0]?.status, "expired");
    });

    it("allows booking after sweep while concurrent sweep runs", async () => {
      await cleanupBookingFixture();
      const fixture = await seedBookingFixture();
      const staleHoldId = `${HTTP_TEST_PREFIX}book_sweep_race`;
      const past = new Date(Date.now() - 60_000).toISOString();
      await pool.query(
        `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)`,
        [
          staleHoldId,
          JSON.stringify({
            id: staleHoldId,
            roomId: fixture.room,
            checkIn: fixture.checkIn,
            checkOut: fixture.checkOut,
            status: "active",
            expiresAt: past,
          }),
        ],
      );
      await pool.query(
        `INSERT INTO room_stay_locks (
           id, room_id, check_in, check_out, lock_kind, source_id, status, expires_at
         ) VALUES ($1, $2, ($3 || '+08:00')::timestamptz, ($4 || '+08:00')::timestamptz, 'hold', $5, 'active', $6::timestamptz)`,
        [
          `${staleHoldId}_lock`,
          fixture.room,
          fixture.checkIn,
          fixture.checkOut,
          staleHoldId,
          past,
        ],
      );

      const [, begin] = await Promise.all([
        runHoldExpirySweep(),
        httpJson(baseUrl, "/api/public/booking/begin", {
          method: "POST",
          organizationSlug: fixture.org.slug,
          body: beginBookingBody(fixture, "sweep-race@http-test.local"),
        }),
      ]);
      assert.equal(begin.status, 201);
      await cleanupBookingFixture({
        property: fixture.property,
        room: fixture.room,
      });
    });
  });
}
