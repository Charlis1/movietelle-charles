import { pool, pingPostgres } from "./db.js";
import { env } from "./env.js";
import { smokeObjectStorage } from "./storage.js";

const UPLOADS_BUCKET = "uploads";

export function authConfig() {
  return {
    baseUrl: env.auth.baseUrl,
    jwksUrl: env.auth.jwksUrl,
  };
}

export async function pingAuthJwks(): Promise<{ keys: number }> {
  const jwksUrl = env.auth.jwksUrl;
  const response = await fetch(jwksUrl);
  if (!response.ok) {
    throw new Error(`JWKS fetch failed: ${response.status}`);
  }
  const data = (await response.json()) as { keys?: unknown[] };
  return { keys: data.keys?.length ?? 0 };
}

export async function smokeRealtime(): Promise<{ rows: number }> {
  const { rawSql } = await import("@neon/realtime/server");
  const { createIsolatedRealtimeServer } = await import(
    "./realtime/get-realtime.js"
  );
  const rt = createIsolatedRealtimeServer();
  const subscription = await rt.subscribe(
    rawSql<{ value: number }>("SELECT 1 AS value", []),
  );
  try {
    await subscription.awaitRows(
      (rows: readonly { value: number }[]) => rows.length >= 1,
      15_000,
    );
    const snapshot = subscription.getSnapshot();
    const rows = snapshot.data?.length ?? 0;
    return { rows };
  } finally {
    subscription.unsubscribe();
    rt.close();
  }
}

export type NeonSmokeResult = {
  postgres: { ok: boolean; detail?: string };
  auth: { ok: boolean; detail?: string };
  objectStorage: { ok: boolean; detail?: string };
  realtime: { ok: boolean; detail?: string };
};

export async function runNeonSmokeTests(): Promise<NeonSmokeResult> {
  const result: NeonSmokeResult = {
    postgres: { ok: false },
    auth: { ok: false },
    objectStorage: { ok: false },
    realtime: { ok: false },
  };

  try {
    const one = await pingPostgres();
    result.postgres = { ok: one === 1, detail: `SELECT 1 => ${one}` };
  } catch (error) {
    result.postgres = { ok: false, detail: String(error) };
  }

  try {
    const jwks = await pingAuthJwks();
    result.auth = { ok: jwks.keys >= 0, detail: `jwks keys: ${jwks.keys}` };
  } catch (error) {
    result.auth = { ok: false, detail: String(error) };
  }

  try {
    const stored = await smokeObjectStorage();
    result.objectStorage = {
      ok: stored.body === "movietelle-neon-smoke",
      detail: `bucket ${UPLOADS_BUCKET}, round-trip ok`,
    };
  } catch (error) {
    result.objectStorage = { ok: false, detail: String(error) };
  }

  try {
    const live = await smokeRealtime();
    result.realtime = {
      ok: live.rows >= 1,
      detail: `initial rows: ${live.rows}`,
    };
  } catch (error) {
    result.realtime = { ok: false, detail: String(error) };
  }

  return result;
}

export async function closeNeonClients(): Promise<void> {
  await pool.end();
}
