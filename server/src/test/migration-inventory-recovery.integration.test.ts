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

const PREFIX = "http_sec_mig_";
const SYNC_VERSION = "013_room_stay_lock_inventory_sync";
const ASSERT_VERSION = "014_room_stay_lock_inventory_assert";

function id(label: string): string {
  return `${PREFIX}${label}`;
}

function pairConflictId(a: string, b: string): string {
  const ids = [a, b].toSorted();
  return `rslc_pair_${ids[0]}__${ids[1]}`;
}

async function cleanupMigrationFixture() {
  const { pool } = await import("../db.js");
  const conflictPrefix = `rslc_pair_${PREFIX}`;
  await pool.query(
    `DELETE FROM room_stay_lock_inventory_conflicts
     WHERE starts_with(id, $1) OR starts_with(room_id, $2)`,
    [conflictPrefix, PREFIX],
  );
  await pool.query(`DELETE FROM room_stay_locks WHERE source_id LIKE $1`, [
    `${PREFIX}%`,
  ]);
  await pool.query(`DELETE FROM reservations WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM guests WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM rooms WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM rooms WHERE id = $1`, [`${PREFIX}probe_room`]);
  await pool.query(`DELETE FROM room_types WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM properties WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM organizations WHERE id LIKE $1`, [
    `${PREFIX}%`,
  ]);
}

async function seedOverlapTriangle() {
  const { pool } = await import("../db.js");
  const orgId = id("org");
  const propertyId = id("prop");
  const roomType = id("rt");
  const room = id("room");
  const guestId = id("guest");
  const resA = id("res_a");
  const resB = id("res_b");
  const resC = id("res_c");

  await pool.query(
    `INSERT INTO organizations (id, slug, payload) VALUES ($1, $2, '{}'::jsonb)`,
    [orgId, `${orgId}-slug`],
  );
  await pool.query(
    `INSERT INTO properties (id, organization_id, payload) VALUES ($1, $2, '{}'::jsonb)`,
    [propertyId, orgId],
  );
  await pool.query(
    `INSERT INTO room_types (id, property_id, payload) VALUES ($1, $2, '{}'::jsonb)`,
    [roomType, propertyId],
  );
  await pool.query(
    `INSERT INTO rooms (id, property_id, payload) VALUES ($1, $2, $3::jsonb)`,
    [
      room,
      propertyId,
      JSON.stringify({ roomTypeId: roomType, status: "available" }),
    ],
  );
  await pool.query(
    `INSERT INTO guests (id, organization_id, payload) VALUES ($1, $2, '{"fullName":"Mig"}'::jsonb)`,
    [guestId, orgId],
  );
  await pool.query(
    `INSERT INTO reservations (
       id, token, guest_id, property_id, room_id, check_in, check_out,
       booking_status, operational_status, payload
     ) VALUES
     ($1, $2, $3, $4, $5, '2034-01-01', '2034-01-10', 'confirmed', 'not_started', '{}'::jsonb),
     ($6, $7, $3, $4, $5, '2034-01-05', '2034-01-15', 'confirmed', 'not_started', '{}'::jsonb),
     ($8, $9, $3, $4, $5, '2034-01-08', '2034-01-20', 'confirmed', 'not_started', '{}'::jsonb)`,
    [
      resA,
      `${resA}-tok`,
      guestId,
      propertyId,
      room,
      resB,
      `${resB}-tok`,
      resC,
      `${resC}-tok`,
    ],
  );

  return { room, resA, resB, resC };
}

if (!databaseUrl) {
  describe("migration inventory recovery (integration)", () => {
    it("requires DATABASE_URL when CI or MOVIETELLE_REQUIRE_DB_TESTS is set", () => {
      if (requireDatabaseTests) {
        assert.fail(
          "DATABASE_URL must be set for migration inventory recovery tests.",
        );
      }
    });
  });
} else {
  const {
    applyMigrationVersion,
    isMigrationApplied,
    runMigrations,
    unapplyMigrationVersionsForTest,
  } = await import("../db/migrate.js");
  const { pool } = await import("../db.js");

  before(async () => {
    await cleanupMigrationFixture();
    await pool.query(
      `DELETE FROM room_stay_lock_inventory_conflicts
       WHERE starts_with(id, 'rslc_pair_http_sec_compat_')`,
    );
    await pool.query(
      `DELETE FROM reservations WHERE starts_with(id, 'http_sec_compat_')`,
    );
    await pool.query(
      `DELETE FROM room_stay_locks WHERE starts_with(source_id, 'http_sec_compat_')`,
    );
    await runMigrations();
  });

  after(async () => {
    await cleanupMigrationFixture();
    await unapplyMigrationVersionsForTest([ASSERT_VERSION, SYNC_VERSION]);
    await runMigrations();
  });

  describe("migration inventory recovery (integration)", () => {
    it("persists conflict evidence when assert migration fails and succeeds after reconciliation", {
      timeout: 120_000,
    }, async () => {
      await cleanupMigrationFixture();
      const { resA, resB, resC } = await seedOverlapTriangle();

      await unapplyMigrationVersionsForTest([ASSERT_VERSION, SYNC_VERSION]);

      await applyMigrationVersion(SYNC_VERSION);
      assert.equal(await isMigrationApplied(SYNC_VERSION), true);

      const pairRows = await pool.query<{ id: string }>(
        `SELECT id FROM room_stay_lock_inventory_conflicts
           WHERE id = ANY($1::text[])`,
        [
          [
            pairConflictId(resA, resB),
            pairConflictId(resA, resC),
            pairConflictId(resB, resC),
          ],
        ],
      );
      assert.equal(pairRows.rowCount, 3);

      await assert.rejects(() => applyMigrationVersion(ASSERT_VERSION));
      assert.equal(await isMigrationApplied(ASSERT_VERSION), false);

      const afterFail = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM room_stay_lock_inventory_conflicts
           WHERE id = ANY($1::text[])`,
        [
          [
            pairConflictId(resA, resB),
            pairConflictId(resA, resC),
            pairConflictId(resB, resC),
          ],
        ],
      );
      assert.equal(Number(afterFail.rows[0]?.count ?? 0), 3);

      await pool.query(
        `UPDATE reservations
           SET operational_status = 'expired',
               payload = jsonb_set(payload, '{operationalStatus}', '"expired"', true)
           WHERE id = ANY($1::text[])`,
        [[resB, resC]],
      );

      await unapplyMigrationVersionsForTest([SYNC_VERSION]);
      await applyMigrationVersion(SYNC_VERSION);
      await applyMigrationVersion(ASSERT_VERSION);
      assert.equal(await isMigrationApplied(ASSERT_VERSION), true);

      const locks = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM room_stay_locks
           WHERE source_id = $1 AND status = 'active'`,
        [resA],
      );
      assert.equal(Number(locks.rows[0]?.count ?? 0), 1);

      const probeRoom = id("probe_room");
      await pool.query(
        `INSERT INTO rooms (id, property_id, payload) VALUES ($1, $2, '{}'::jsonb)`,
        [probeRoom, id("prop")],
      );
      await pool.query(
        `INSERT INTO room_stay_locks (
             id, room_id, check_in, check_out, lock_kind, source_id, status, expires_at
           ) VALUES ($1, $2, '2034-02-01', '2034-02-08', 'hold', $3, 'active', now() + interval '1 hour')`,
        [`${PREFIX}probe_hold_lock`, probeRoom, `${PREFIX}probe_hold`],
      );
      await assert.rejects(async () => {
        await pool.query(
          `INSERT INTO room_stay_locks (
               id, room_id, check_in, check_out, lock_kind, source_id, status, expires_at
             ) VALUES ($1, $2, '2034-02-05', '2034-02-10', 'reservation', $3, 'active', NULL)`,
          [`${PREFIX}probe_res_lock`, probeRoom, `${PREFIX}probe_res`],
        );
      });
      await pool.query(`DELETE FROM room_stay_locks WHERE source_id LIKE $1`, [
        `${PREFIX}probe%`,
      ]);
    });

    it("regenerates conflicts deterministically on repeated sync migration", async () => {
      await cleanupMigrationFixture();
      const { resA, resB } = await seedOverlapTriangle();

      await unapplyMigrationVersionsForTest([ASSERT_VERSION, SYNC_VERSION]);
      await applyMigrationVersion(SYNC_VERSION);
      const first = await pool.query<{ id: string }>(
        `SELECT id FROM room_stay_lock_inventory_conflicts WHERE id = $1`,
        [pairConflictId(resA, resB)],
      );
      assert.equal(first.rowCount, 1);

      await unapplyMigrationVersionsForTest([SYNC_VERSION]);
      await applyMigrationVersion(SYNC_VERSION);
      const second = await pool.query<{ id: string }>(
        `SELECT id FROM room_stay_lock_inventory_conflicts WHERE id = $1`,
        [pairConflictId(resA, resB)],
      );
      assert.equal(second.rowCount, 1);
    });
  });
}
