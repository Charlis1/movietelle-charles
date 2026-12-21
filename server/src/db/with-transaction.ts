import type { Pool, PoolClient } from "pg";

async function defaultPool(): Promise<Pool> {
  const { pool } = await import("../db.js");
  return pool;
}

export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
  connection?: Pool,
): Promise<T> {
  const poolToUse = connection ?? (await defaultPool());
  const client = await poolToUse.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
