import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { env } from "../env.js";

const { Pool } = pg;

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

function migrationPool(): pg.Pool {
  const connectionString =
    env.postgres.databaseUrlUnpooled ?? env.postgres.databaseUrl;
  return new Pool({ connectionString });
}

export async function runMigrations(): Promise<void> {
  const pool = migrationPool();
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(714932110)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const files = readdirSync(migrationsDirectory())
      .filter((name) => name.endsWith(".sql"))
      .toSorted((a, b) => a.localeCompare(b));
    for (const file of files) {
      const version = file.replace(/\.sql$/, "");
      const applied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE version = $1",
        [version],
      );
      if (applied.rowCount && applied.rowCount > 0) {
        continue;
      }
      const sql = readFileSync(path.join(migrationsDirectory(), file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (version) VALUES ($1)",
          [version],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        if (
          isMigrationRace(error) &&
          (version === "010_room_stay_locks" ||
            version === "011_room_stay_lock_backfill_audit")
        ) {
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
      await client.query("SELECT pg_advisory_unlock(714932110)");
    } catch {
      // ignore unlock errors when connect already closed
    }
    client.release();
    await pool.end();
  }
}
