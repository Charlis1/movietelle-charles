import { Pool } from "pg";
import { env } from "./env.js";

export const pool = new Pool({ connectionString: env.postgres.databaseUrl });

pool.on("error", (error) => {
  console.error("Unexpected Postgres pool error on idle client:", error);
});

pool.on("connect", (client) => {
  client.on("error", (error) => {
    console.error("Unexpected Postgres client error:", error);
  });
});

export async function pingPostgres(): Promise<number> {
  const { rows } = await pool.query<{ one: number }>("SELECT 1 AS one");
  return rows[0]?.one ?? 0;
}
