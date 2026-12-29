import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { env } from "../env.js";

const { Pool } = pg;

const MIGRATION_ADVISORY_LOCK_KEY = 714932110;

function isMigrationRace(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }
  const code = (error as { code?: string }).code;
  return code === "23505" || code === "40P01";
}

function migrationsDirectory(): string {
  return path.resolve(process.cwd(), "migrations");
}

export function listMigrationVersions(): string[] {
  return readdirSync(migrationsDirectory())
    .filter((name) => name.endsWith(".sql"))
    .toSorted((a, b) => a.localeCompare(b))
    .map((file) => file.replace(/\.sql$/, ""));
}

function resolveMigrationConnectionString(connectionString?: string): string {
  const unpooled = env.postgres.databaseUrlUnpooled ?? env.postgres.databaseUrl;
  const pooled = env.postgres.databaseUrl;
  if (!connectionString) {
    return unpooled;
  }
  const trimmed = connectionString.trim();
  if (trimmed === pooled.trim()) {
    return unpooled;
  }
  return trimmed;
}

function migrationPool(connectionString?: string): pg.Pool {
  const pool = new Pool({
    connectionString: resolveMigrationConnectionString(connectionString),
    max: 1,
  });
  pool.on("error", (error) => {
    console.error("Unexpected migration pool error on idle client:", error);
  });
  pool.on("connect", (client) => {
    client.on("error", (error) => {
      console.error("Unexpected migration client error:", error);
    });
  });
  return pool;
}

function isRetriableRaceVersion(version: string): boolean {
  return (
    version === "010_room_stay_locks" ||
    version === "011_room_stay_lock_backfill_audit" ||
    version === "012_room_stay_lock_conflict_pairs" ||
    version === "013_room_stay_lock_inventory_sync" ||
    version === "014_room_stay_lock_inventory_assert" ||
    version === "015_room_stay_lock_legacy_conflict_purge" ||
    version === "016_room_stay_lock_conflict_refresh_prune"
  );
}

export function migrationTestConnectionString(): string | undefined {
  const dedicated = process.env.MOVIETELLE_MIGRATION_TEST_DATABASE_URL?.trim();
  if (dedicated) {
    return dedicated;
  }
  return env.postgres.databaseUrlUnpooled ?? env.postgres.databaseUrl;
}

export async function resetMigrationTestDatabase(
  connectionString: string,
): Promise<void> {
  const pool = migrationPool(connectionString);
  const client = await pool.connect();
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");
    await client.query("GRANT ALL ON SCHEMA public TO PUBLIC");
    await client.query("GRANT ALL ON SCHEMA public TO CURRENT_USER");
  } finally {
    client.release();
    await pool.end();
  }
}

export async function runMigrationsThrough(
  lastVersionInclusive: string,
  connectionString?: string,
): Promise<void> {
  for (const version of listMigrationVersions()) {
    await applyMigrationVersion(version, connectionString);
    if (version === lastVersionInclusive) {
      return;
    }
  }
  throw new Error(`Migration version not found: ${lastVersionInclusive}`);
}

export async function unapplyMigrationVersionsForTest(
  versions: string[],
  connectionString?: string,
): Promise<void> {
  const pool = migrationPool(connectionString);
  const client = await pool.connect();
  try {
    await client.query(
      `DELETE FROM schema_migrations WHERE version = ANY($1::text[])`,
      [versions],
    );
  } finally {
    client.release();
    await pool.end();
  }
}

export async function isMigrationApplied(
  version: string,
  connectionString?: string,
): Promise<boolean> {
  const pool = migrationPool(connectionString);
  const client = await pool.connect();
  try {
    const applied = await client.query(
      "SELECT 1 FROM schema_migrations WHERE version = $1",
      [version],
    );
    return (applied.rowCount ?? 0) > 0;
  } finally {
    client.release();
    await pool.end();
  }
}

async function applyMigrationFile(
  client: pg.PoolClient,
  version: string,
): Promise<void> {
  const file = `${version}.sql`;
  const sql = readFileSync(path.join(migrationsDirectory(), file), "utf8");
  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [
      version,
    ]);
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve original migration failure if rollback also fails on a closed socket.
    }
    throw error;
  }
}

async function migrationPeerAlreadyApplied(
  version: string,
  connectionString: string | undefined,
): Promise<boolean> {
  if (!isRetriableRaceVersion(version)) {
    return false;
  }
  return isMigrationApplied(version, connectionString);
}

export async function applyMigrationVersion(
  version: string,
  connectionString?: string,
): Promise<void> {
  const pool = migrationPool(connectionString);
  const client = await pool.connect();
  let lockHeld = false;
  try {
    await client.query(
      `SELECT pg_advisory_lock(${MIGRATION_ADVISORY_LOCK_KEY})`,
    );
    lockHeld = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const applied = await client.query(
      "SELECT 1 FROM schema_migrations WHERE version = $1",
      [version],
    );
    if (applied.rowCount && applied.rowCount > 0) {
      return;
    }
    try {
      await applyMigrationFile(client, version);
    } catch (error) {
      if (await migrationPeerAlreadyApplied(version, connectionString)) {
        return;
      }
      if (isMigrationRace(error) && isRetriableRaceVersion(version)) {
        if (await isMigrationApplied(version, connectionString)) {
          return;
        }
      }
      throw error;
    }
  } finally {
    if (lockHeld) {
      try {
        await client.query(
          `SELECT pg_advisory_unlock(${MIGRATION_ADVISORY_LOCK_KEY})`,
        );
      } catch {
        // ignore unlock errors when connect already closed
      }
    }
    client.release();
    await pool.end();
  }
}

export async function runMigrations(connectionString?: string): Promise<void> {
  const pool = migrationPool(connectionString);
  const client = await pool.connect();
  let lockHeld = false;
  try {
    await client.query(
      `SELECT pg_advisory_lock(${MIGRATION_ADVISORY_LOCK_KEY})`,
    );
    lockHeld = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    for (const version of listMigrationVersions()) {
      const applied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE version = $1",
        [version],
      );
      if (applied.rowCount && applied.rowCount > 0) {
        continue;
      }
      try {
        await applyMigrationFile(client, version);
      } catch (error) {
        if (await migrationPeerAlreadyApplied(version, connectionString)) {
          continue;
        }
        if (isMigrationRace(error) && isRetriableRaceVersion(version)) {
          const retry = await client.query(
            "SELECT 1 FROM schema_migrations WHERE version = $1",
            [version],
          );
          if (retry.rowCount && retry.rowCount > 0) {
            continue;
          }
        }
        throw error;
      }
    }
  } finally {
    if (lockHeld) {
      try {
        await client.query(
          `SELECT pg_advisory_unlock(${MIGRATION_ADVISORY_LOCK_KEY})`,
        );
      } catch {
        // ignore unlock errors when connect already closed
      }
    }
    client.release();
    await pool.end();
  }
}
