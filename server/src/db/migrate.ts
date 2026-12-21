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

function migrationPool(connectionString?: string): pg.Pool {
  const resolved =
    connectionString ??
    env.postgres.databaseUrlUnpooled ??
    env.postgres.databaseUrl;
  return new Pool({ connectionString: resolved });
}

function isRetriableRaceVersion(version: string): boolean {
  return (
    version === "010_room_stay_locks" ||
    version === "011_room_stay_lock_backfill_audit" ||
    version === "012_room_stay_lock_conflict_pairs" ||
    version === "013_room_stay_lock_inventory_sync" ||
    version === "014_room_stay_lock_inventory_assert"
  );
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
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function applyMigrationVersion(
  version: string,
  connectionString?: string,
): Promise<void> {
  const pool = migrationPool(connectionString);
  const client = await pool.connect();
  try {
    await client.query(
      `SELECT pg_advisory_lock(${MIGRATION_ADVISORY_LOCK_KEY})`,
    );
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
      if (isMigrationRace(error) && isRetriableRaceVersion(version)) {
        const retry = await client.query(
          "SELECT 1 FROM schema_migrations WHERE version = $1",
          [version],
        );
        if (retry.rowCount && retry.rowCount > 0) {
          return;
        }
      }
      throw error;
    }
  } finally {
    try {
      await client.query(
        `SELECT pg_advisory_unlock(${MIGRATION_ADVISORY_LOCK_KEY})`,
      );
    } catch {
      // ignore unlock errors when connect already closed
    }
    client.release();
    await pool.end();
  }
}

export async function runMigrations(connectionString?: string): Promise<void> {
  const pool = migrationPool(connectionString);
  const client = await pool.connect();
  try {
    await client.query(
      `SELECT pg_advisory_lock(${MIGRATION_ADVISORY_LOCK_KEY})`,
    );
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
    try {
      await client.query(
        `SELECT pg_advisory_unlock(${MIGRATION_ADVISORY_LOCK_KEY})`,
      );
    } catch {
      // ignore unlock errors when connect already closed
    }
    client.release();
    await pool.end();
  }
}
