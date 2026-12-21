import assert from "node:assert/strict";
import type { Pool, PoolClient } from "pg";
import { describe, it } from "node:test";
import { withTransaction } from "./with-transaction.js";

describe("withTransaction", () => {
  it("runs BEGIN, work, and COMMIT on one client", async () => {
    const queries: string[] = [];
    const client = {
      query: async (text: string) => {
        queries.push(text);
        return { rows: [], rowCount: 0 };
      },
      release: () => {},
    } as unknown as PoolClient;

    const pool = {
      connect: async () => client,
    } as unknown as Pool;

    await withTransaction(async (tx) => {
      await tx.query("INSERT INTO example VALUES (1)");
    }, pool);

    assert.deepEqual(queries, [
      "BEGIN",
      "INSERT INTO example VALUES (1)",
      "COMMIT",
    ]);
  });

  it("rolls back and rethrows when work fails", async () => {
    const queries: string[] = [];
    const client = {
      query: async (text: string) => {
        queries.push(text);
        return { rows: [], rowCount: 0 };
      },
      release: () => {},
    } as unknown as PoolClient;

    const pool = {
      connect: async () => client,
    } as unknown as Pool;

    await assert.rejects(
      () =>
        withTransaction(async () => {
          throw new Error("boom");
        }, pool),
      /boom/,
    );

    assert.deepEqual(queries, ["BEGIN", "ROLLBACK"]);
  });
});
