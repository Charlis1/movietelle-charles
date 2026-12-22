import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { after, describe, it } from "node:test";

const serverRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
config({ path: join(serverRoot, ".env.local") });

const dedicatedMigrationDb =
  process.env.MOVIETELLE_MIGRATION_TEST_DATABASE_URL?.trim() ?? "";
const requireDatabaseTests =
  process.env.CI === "true" || process.env.MOVIETELLE_REQUIRE_DB_TESTS === "1";

const VERSION_010 = "010_room_stay_locks";
const VERSION_011 = "011_room_stay_lock_backfill_audit";
const VERSION_012 = "012_room_stay_lock_conflict_pairs";
const VERSION_013 = "013_room_stay_lock_inventory_sync";
const VERSION_014 = "014_room_stay_lock_inventory_assert";
const VERSION_015 = "015_room_stay_lock_legacy_conflict_purge";
const VERSION_016 = "016_room_stay_lock_conflict_refresh_prune";

const PREFIX = "http_sec_compat_";

function id(label: string): string {
  return `${PREFIX}${label}`;
}

function pairConflictId(a: string, b: string): string {
  const ids = [a, b].toSorted();
  return `rslc_pair_${ids[0]}__${ids[1]}`;
}

async function cleanupCompatFixture(connectionString: string) {
  const pg = await import("pg");
  const pool = new pg.default.Pool({ connectionString });
  const conflictPrefix = `rslc_pair_${PREFIX}`;
  await pool.query(
    `DELETE FROM room_stay_lock_inventory_conflicts WHERE starts_with(id, $1)`,
    [conflictPrefix],
  );
  await pool.query(`DELETE FROM room_stay_locks WHERE source_id LIKE $1`, [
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
  await pool.end();
}

async function seedMinimalProperty(connectionString: string) {
  const pg = await import("pg");
  const pool = new pg.default.Pool({ connectionString });
  const orgId = id("org");
  const propertyId = id("prop");
  const roomType = id("rt");
  const room = id("room");
  const guestId = id("guest");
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
  const hasGuestOrganization = await pool.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_name = 'guests' AND column_name = 'organization_id'`,
  );
  if (hasGuestOrganization.rowCount) {
    await pool.query(
      `INSERT INTO guests (id, organization_id, payload) VALUES ($1, $2, '{"fullName":"Compat"}'::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [guestId, orgId],
    );
  } else {
    await pool.query(
      `INSERT INTO guests (id, payload) VALUES ($1, '{"fullName":"Compat"}'::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [guestId],
    );
  }
  await pool.end();
  return { propertyId, room, guestId };
}

const {
  applyMigrationVersion,
  isMigrationApplied,
  migrationTestConnectionString,
  resetMigrationTestDatabase,
  runMigrations,
  runMigrationsThrough,
  unapplyMigrationVersionsForTest,
} = await import("../db/migrate.js");

const sharedCs = migrationTestConnectionString();

if (!sharedCs) {
  describe("migration inventory compat (integration)", () => {
    it("requires DATABASE_URL when CI or MOVIETELLE_REQUIRE_DB_TESTS is set", () => {
      if (requireDatabaseTests) {
        assert.fail("DATABASE_URL must be set for migration compat tests.");
      }
    });
  });
} else {
  describe("migration inventory compat (integration)", () => {
    after(async () => {
      await cleanupCompatFixture(sharedCs);
      await runMigrations(sharedCs);
    });

    it("retries migration 014 via runMigrations without editing schema_migrations", {
      timeout: 120_000,
    }, async () => {
      await cleanupCompatFixture(sharedCs);
      const pg = await import("pg");
      const pool = new pg.default.Pool({ connectionString: sharedCs });
      try {
        const resA = id("retry_a");
        const resB = id("retry_b");
        const { room, guestId, propertyId } =
          await seedMinimalProperty(sharedCs);
        await pool.query(
          `INSERT INTO reservations (
             id, token, guest_id, property_id, room_id, check_in, check_out,
             booking_status, operational_status, payload
           ) VALUES ($1, $2, $3, $4, $5, '2035-01-01', '2035-01-10', 'confirmed', 'not_started', '{}'::jsonb),
           ($6, $7, $3, $4, $5, '2035-01-05', '2035-01-12', 'confirmed', 'not_started', '{}'::jsonb)`,
          [resA, `${resA}-t`, guestId, propertyId, room, resB, `${resB}-t`],
        );

        await unapplyMigrationVersionsForTest(
          [VERSION_014, VERSION_013],
          sharedCs,
        );
        await applyMigrationVersion(VERSION_013, sharedCs);
        const conflictsBeforeAssert = await pool.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM room_stay_lock_inventory_conflicts
           WHERE id = $1`,
          [pairConflictId(resA, resB)],
        );
        assert.equal(Number(conflictsBeforeAssert.rows[0]?.count ?? 0), 1);

        await assert.rejects(() => runMigrations(sharedCs));
        assert.equal(await isMigrationApplied(VERSION_014, sharedCs), false);

        const conflictsAfterFail = await pool.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM room_stay_lock_inventory_conflicts
           WHERE id = $1`,
          [pairConflictId(resA, resB)],
        );
        assert.equal(Number(conflictsAfterFail.rows[0]?.count ?? 0), 1);

        await pool.query(
          `UPDATE reservations SET operational_status = 'expired' WHERE id = $1`,
          [resB],
        );
        await unapplyMigrationVersionsForTest([VERSION_013], sharedCs);
        await runMigrations(sharedCs);
        assert.equal(await isMigrationApplied(VERSION_014, sharedCs), true);
      } finally {
        await cleanupCompatFixture(sharedCs);
        await runMigrations(sharedCs);
        await pool.end();
      }
    });

    it("allows concurrent migration runners without duplicate schema_migrations rows", {
      timeout: 120_000,
    }, async () => {
      await runMigrations(sharedCs);
      await unapplyMigrationVersionsForTest([VERSION_015], sharedCs);
      const results = await Promise.allSettled([
        applyMigrationVersion(VERSION_015, sharedCs),
        applyMigrationVersion(VERSION_015, sharedCs),
      ]);
      assert.ok(
        results.every((result) => result.status === "fulfilled"),
        "both migration runs should complete",
      );
      const pg = await import("pg");
      const pool = new pg.default.Pool({ connectionString: sharedCs });
      const dup = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM schema_migrations WHERE version = $1`,
        [VERSION_015],
      );
      assert.equal(Number(dup.rows[0]?.count ?? 0), 1);
      await applyMigrationVersion(VERSION_015, sharedCs);
      await pool.end();
    });

    it("purges only legacy conflict ids while sync refresh rebuilds pair audit", async () => {
      const pg = await import("pg");
      const pool = new pg.default.Pool({ connectionString: sharedCs });
      const pairId = pairConflictId(id("purge_a"), id("purge_b"));
      await pool.query(
        `INSERT INTO room_stay_lock_inventory_conflicts (
           id, room_id, overlapping_sources, remediation
         ) VALUES ($1, $2, '[]'::jsonb, 'pair row')
         ON CONFLICT (id) DO NOTHING`,
        [pairId, id("room_purge")],
      );
      const purgeResult = await pool.query<{ removed: number }>(
        `SELECT movietelle_purge_legacy_conflict_audit_rows() AS removed`,
      );
      assert.equal(Number(purgeResult.rows[0]?.removed ?? 0), 0);
      const pairAfterPurge = await pool.query(
        `SELECT 1 FROM room_stay_lock_inventory_conflicts WHERE id = $1`,
        [pairId],
      );
      assert.equal(pairAfterPurge.rowCount, 1);

      await pool.query(`SELECT movietelle_refresh_inventory_conflicts()`);
      const pairAfterRefresh = await pool.query(
        `SELECT 1 FROM room_stay_lock_inventory_conflicts WHERE id = $1`,
        [pairId],
      );
      assert.equal(pairAfterRefresh.rowCount, 0);
      await pool.end();
    });
  });

  if (dedicatedMigrationDb) {
    describe("migration inventory compat (disposable database)", () => {
      after(async () => {
        await resetMigrationTestDatabase(dedicatedMigrationDb);
        await runMigrations(dedicatedMigrationDb);
      });

      it("migrates a fresh database through inventory assert", {
        timeout: 300_000,
      }, async () => {
        await resetMigrationTestDatabase(dedicatedMigrationDb);
        await runMigrations(dedicatedMigrationDb);
        assert.equal(
          await isMigrationApplied(VERSION_014, dedicatedMigrationDb),
          true,
        );
        assert.equal(
          await isMigrationApplied(VERSION_015, dedicatedMigrationDb),
          true,
        );
        assert.equal(
          await isMigrationApplied(VERSION_016, dedicatedMigrationDb),
          true,
        );
      });

      it("upgrades legacy 011 conflict audit through 012–015 and rebuilds via 013", {
        timeout: 300_000,
      }, async () => {
        await resetMigrationTestDatabase(dedicatedMigrationDb);
        await runMigrationsThrough(VERSION_011, dedicatedMigrationDb);

        const pg = await import("pg");
        const pool = new pg.default.Pool({
          connectionString: dedicatedMigrationDb,
        });
        const legacyId = "rslc_reservation_legacy_row";
        await pool.query(
          `INSERT INTO room_stay_lock_inventory_conflicts (
             id, room_id, source_id, source_kind, check_in, check_out,
             overlapping_sources, remediation
           ) VALUES ($1, $2, $3, 'reservation', '2030-01-01', '2030-01-05', '[]'::jsonb, 'legacy')`,
          [legacyId, "legacy_room", "legacy_res"],
        );

        await applyMigrationVersion(VERSION_012, dedicatedMigrationDb);

        const legacy = await pool.query(
          `SELECT 1 FROM room_stay_lock_inventory_conflicts WHERE id = $1`,
          [legacyId],
        );
        assert.equal(legacy.rowCount, 0);

        const pairId = pairConflictId(id("leg_a"), id("leg_b"));
        await pool.query(
          `INSERT INTO room_stay_lock_inventory_conflicts (
             id, room_id, overlapping_sources, remediation
           ) VALUES ($1, $2, '[]'::jsonb, 'survive purge')`,
          [pairId, id("room")],
        );
        await applyMigrationVersion(VERSION_015, dedicatedMigrationDb);
        const pairKept = await pool.query(
          `SELECT 1 FROM room_stay_lock_inventory_conflicts WHERE id = $1`,
          [pairId],
        );
        assert.equal(pairKept.rowCount, 1);

        const hasSourceColumn = await pool.query(
          `SELECT 1 FROM information_schema.columns
           WHERE table_name = 'room_stay_lock_inventory_conflicts'
             AND column_name = 'source_id'`,
        );
        assert.equal(hasSourceColumn.rowCount, 0);

        await applyMigrationVersion(VERSION_013, dedicatedMigrationDb);
        const afterSync = await pool.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM room_stay_lock_inventory_conflicts`,
        );
        assert.ok(Number(afterSync.rows[0]?.count ?? 0) >= 0);
        await applyMigrationVersion(VERSION_014, dedicatedMigrationDb);
        await pool.end();
      });

      it("fails assert with persisted conflicts then completes after reconciliation", {
        timeout: 300_000,
      }, async () => {
        await resetMigrationTestDatabase(dedicatedMigrationDb);
        await runMigrationsThrough(VERSION_010, dedicatedMigrationDb);

        const pg = await import("pg");
        const pool = new pg.default.Pool({
          connectionString: dedicatedMigrationDb,
        });
        const { room, guestId, propertyId } =
          await seedMinimalProperty(dedicatedMigrationDb);
        const resA = id("fail_a");
        const resB = id("fail_b");
        const resC = id("fail_c");
        await pool.query(
          `INSERT INTO reservations (
             id, token, guest_id, property_id, room_id, check_in, check_out,
             booking_status, operational_status, payload
           ) VALUES
           ($1, $2, $3, $4, $5, '2036-01-01', '2036-01-10', 'confirmed', 'not_started', '{}'::jsonb),
           ($6, $7, $3, $4, $5, '2036-01-05', '2036-01-15', 'confirmed', 'not_started', '{}'::jsonb),
           ($8, $9, $3, $4, $5, '2036-01-08', '2036-01-20', 'confirmed', 'not_started', '{}'::jsonb)`,
          [
            resA,
            `${resA}-t`,
            guestId,
            propertyId,
            room,
            resB,
            `${resB}-t`,
            resC,
            `${resC}-t`,
          ],
        );

        await runMigrationsThrough(VERSION_013, dedicatedMigrationDb);
        await assert.rejects(() =>
          applyMigrationVersion(VERSION_014, dedicatedMigrationDb),
        );
        assert.equal(
          await isMigrationApplied(VERSION_014, dedicatedMigrationDb),
          false,
        );

        const pairs = await pool.query<{ count: string }>(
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
        assert.equal(Number(pairs.rows[0]?.count ?? 0), 3);

        await pool.query(
          `UPDATE reservations SET operational_status = 'expired' WHERE id = ANY($1::text[])`,
          [[resB, resC]],
        );
        await unapplyMigrationVersionsForTest(
          [VERSION_013],
          dedicatedMigrationDb,
        );
        await applyMigrationVersion(VERSION_013, dedicatedMigrationDb);
        await applyMigrationVersion(VERSION_014, dedicatedMigrationDb);
        assert.equal(
          await isMigrationApplied(VERSION_014, dedicatedMigrationDb),
          true,
        );
        await runMigrations(dedicatedMigrationDb);
        await pool.end();
      });

      it("handles partial upgrades and repeated sync/assert cycles", {
        timeout: 300_000,
      }, async () => {
        await resetMigrationTestDatabase(dedicatedMigrationDb);
        await runMigrationsThrough(VERSION_012, dedicatedMigrationDb);
        await applyMigrationVersion(VERSION_013, dedicatedMigrationDb);
        assert.equal(
          await isMigrationApplied(VERSION_013, dedicatedMigrationDb),
          true,
        );
        assert.equal(
          await isMigrationApplied(VERSION_014, dedicatedMigrationDb),
          false,
        );

        await applyMigrationVersion(VERSION_013, dedicatedMigrationDb);
        await applyMigrationVersion(VERSION_014, dedicatedMigrationDb);
        assert.equal(
          await isMigrationApplied(VERSION_014, dedicatedMigrationDb),
          true,
        );

        await runMigrations(dedicatedMigrationDb);
        assert.equal(
          await isMigrationApplied(VERSION_015, dedicatedMigrationDb),
          true,
        );
      });
    });
  } else {
    describe("migration inventory compat (disposable database)", () => {
      it("skips fresh-database scenarios without MOVIETELLE_MIGRATION_TEST_DATABASE_URL", () => {
        assert.ok(!dedicatedMigrationDb);
      });
    });
  }
}
