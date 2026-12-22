import { pool, pingPostgres } from "./db.js";
import { env } from "./env.js";
import { smokeObjectStorage } from "./storage.js";

const UPLOADS_BUCKET = "uploads";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

export function helloFunctionUrl(): string {
  const branchId = env.branch?.id ?? required("NEON_BRANCH_ID");
  const suffix = required("NEON_FUNCTION_HOST_SUFFIX");
  return `https://${branchId}-hello.${suffix}`;
}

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

export async function invokeHelloFunction(): Promise<string> {
  const response = await fetch(helloFunctionUrl());
  if (!response.ok) {
    throw new Error(`hello function failed: ${response.status}`);
  }
  return response.text();
}

export async function listAiGatewayModels(): Promise<{
  ok: boolean;
  enabledCount: number;
  status: number;
  detail?: string;
}> {
  const baseUrl = env.aiGateway.baseUrl.replace(/\/$/, "");
  const token = env.aiGateway.apiKey;
  const response = await fetch(`${baseUrl}/v1/models`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const detail = await response.text();
    return {
      ok: false,
      enabledCount: 0,
      status: response.status,
      detail: detail.slice(0, 200),
    };
  }
  const data = (await response.json()) as { data?: { enabled?: boolean }[] };
  const enabledCount =
    data.data?.filter((model) => model.enabled === true).length ?? 0;
  return { ok: true, enabledCount, status: response.status };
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
  functions: { ok: boolean; detail?: string };
  aiGateway: { ok: boolean; detail?: string };
  realtime: { ok: boolean; detail?: string };
};

export async function runNeonSmokeTests(): Promise<NeonSmokeResult> {
  const result: NeonSmokeResult = {
    postgres: { ok: false },
    auth: { ok: false },
    objectStorage: { ok: false },
    functions: { ok: false },
    aiGateway: { ok: false },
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
    const text = await invokeHelloFunction();
    result.functions = {
      ok: text.includes("Hello"),
      detail: text.trim().slice(0, 80),
    };
  } catch (error) {
    result.functions = { ok: false, detail: String(error) };
  }

  try {
    const models = await listAiGatewayModels();
    result.aiGateway = {
      ok: models.ok && models.status === 200,
      detail: models.ok
        ? `catalog ok; enabled models: ${models.enabledCount} (buy AI credits to enable inference)`
        : `HTTP ${models.status}: ${models.detail ?? "unknown"}`,
    };
  } catch (error) {
    result.aiGateway = { ok: false, detail: String(error) };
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
