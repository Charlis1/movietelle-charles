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
  let releaseError: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      releaseError =
        rollbackError instanceof Error
          ? rollbackError
          : new Error(String(rollbackError));
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}
