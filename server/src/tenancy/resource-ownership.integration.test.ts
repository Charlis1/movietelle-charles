import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { after, before, describe, it } from "node:test";

const serverRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
config({ path: join(serverRoot, ".env.local") });

const databaseUrl = process.env.DATABASE_URL?.trim();

const requireDatabaseTests =
  process.env.CI === "true" || process.env.MOVIETELLE_REQUIRE_DB_TESTS === "1";

if (!databaseUrl) {
  describe("resource ownership (integration)", () => {
    it("requires DATABASE_URL when CI or MOVIETELLE_REQUIRE_DB_TESTS is set", () => {
      if (requireDatabaseTests) {
        assert.fail(
          "DATABASE_URL must be set for server integration tests in CI.",
        );
      }
    });
  });
} else {
  const ownershipModule = await import("./resource-ownership.js");
  const dbModule = await import("../db.js");
  const {
    deleteRoomBlockInOrganization,
    guestIsWritableInOrganization,
    paymentBelongsToOrganization,
    reservationBelongsToOrganization,
  } = ownershipModule;
  const { pool } = dbModule;

  describe("resource ownership (integration)", () => {
    const orgA = `org_test_${randomUUID()}`;
    const orgB = `org_test_${randomUUID()}`;
    const propertyA = `prop_test_${randomUUID()}`;
    const propertyB = `prop_test_${randomUUID()}`;
    const guestA = `guest_test_${randomUUID()}`;
    const guestB = `guest_test_${randomUUID()}`;
    const reservationA = `res_test_${randomUUID()}`;
    const reservationB = `res_test_${randomUUID()}`;
    const paymentA = `pay_test_${randomUUID()}`;
    const roomA = `room_test_${randomUUID()}`;
    const roomB = `room_test_${randomUUID()}`;
    const blockB = `block_test_${randomUUID()}`;

    before(async () => {
      await pool.query(
        `INSERT INTO organizations (id, slug, payload) VALUES
       ($1, $2, '{}'::jsonb),
       ($3, $4, '{}'::jsonb)`,
        [orgA, `slug-a-${randomUUID()}`, orgB, `slug-b-${randomUUID()}`],
      );
      await pool.query(
        `INSERT INTO properties (id, organization_id, payload) VALUES
       ($1, $2, '{"name":"A"}'::jsonb),
       ($3, $4, '{"name":"B"}'::jsonb)`,
        [propertyA, orgA, propertyB, orgB],
      );
      await pool.query(
        `INSERT INTO rooms (id, property_id, payload) VALUES
       ($1, $2, '{"roomTypeId":"rt"}'::jsonb),
       ($3, $4, '{"roomTypeId":"rt"}'::jsonb)`,
        [roomA, propertyA, roomB, propertyB],
      );
      await pool.query(
        `INSERT INTO guests (id, organization_id, payload) VALUES
       ($1, $3, '{"email":"a@example.com"}'::jsonb),
       ($2, $4, '{"email":"b@example.com"}'::jsonb)`,
        [guestA, guestB, orgA, orgB],
      );
      await pool.query(
        `INSERT INTO reservations (
         id, token, guest_id, property_id, room_id, check_in, check_out,
         booking_status, operational_status, payload
       ) VALUES
       ($1, $2, $3, $4, $5, '2026-06-01', '2026-06-03', 'confirmed', 'not_started', '{}'::jsonb),
       ($6, $7, $8, $9, $10, '2026-06-01', '2026-06-03', 'confirmed', 'not_started', '{}'::jsonb)`,
        [
          reservationA,
          `tok-a-${randomUUID()}`,
          guestA,
          propertyA,
          roomA,
          reservationB,
          `tok-b-${randomUUID()}`,
          guestB,
          propertyB,
          roomB,
        ],
      );
      await pool.query(
        `INSERT INTO payments (id, reservation_id, payload) VALUES ($1, $2, '{}'::jsonb)`,
        [paymentA, reservationA],
      );
      await pool.query(
        `INSERT INTO room_blocks (id, room_id, starts_on, ends_on, reason)
       VALUES ($1, $2, '2026-12-01', '2026-12-05', 'test')`,
        [blockB, roomB],
      );
    });

    after(async () => {
      await pool.query("DELETE FROM room_blocks WHERE id = $1", [blockB]);
      await pool.query("DELETE FROM payments WHERE id = $1", [paymentA]);
      await pool.query("DELETE FROM reservations WHERE id = ANY($1::text[])", [
        [reservationA, reservationB],
      ]);
      await pool.query("DELETE FROM guests WHERE id = ANY($1::text[])", [
        [guestA, guestB],
      ]);
      await pool.query("DELETE FROM rooms WHERE id = ANY($1::text[])", [
        [roomA, roomB],
      ]);
      await pool.query("DELETE FROM properties WHERE id = ANY($1::text[])", [
        [propertyA, propertyB],
      ]);
      await pool.query("DELETE FROM organizations WHERE id = ANY($1::text[])", [
        [orgA, orgB],
      ]);
    });

    it("denies guest writes for org without a reservation link", async () => {
      assert.equal(await guestIsWritableInOrganization(guestA, orgB), false);
      assert.equal(await guestIsWritableInOrganization(guestA, orgA), true);
    });

    it("scopes guest writes by guest organization, not reservation links", async () => {
      const orphan = `guest_orphan_${randomUUID()}`;
      await pool.query(
        `INSERT INTO guests (id, organization_id, payload)
         VALUES ($1, $2, '{}'::jsonb)`,
        [orphan, orgA],
      );
      try {
        assert.equal(await guestIsWritableInOrganization(orphan, orgA), true);
        assert.equal(await guestIsWritableInOrganization(orphan, orgB), false);
      } finally {
        await pool.query(`DELETE FROM guests WHERE id = $1`, [orphan]);
      }
    });

    it("scopes payment and reservation ownership checks", async () => {
      assert.equal(await paymentBelongsToOrganization(paymentA, orgA), true);
      assert.equal(await paymentBelongsToOrganization(paymentA, orgB), false);
      assert.equal(
        await reservationBelongsToOrganization(reservationB, orgB),
        true,
      );
      assert.equal(
        await reservationBelongsToOrganization(reservationB, orgA),
        false,
      );
    });

    it("deletes room blocks only within organization scope", async () => {
      const blockedForA = await deleteRoomBlockInOrganization({
        blockId: blockB,
        roomId: roomB,
        organizationId: orgA,
      });
      assert.equal(blockedForA, false);

      const deleted = await deleteRoomBlockInOrganization({
        blockId: blockB,
        roomId: roomB,
        organizationId: orgB,
      });
      assert.equal(deleted, true);
    });
  });
}
