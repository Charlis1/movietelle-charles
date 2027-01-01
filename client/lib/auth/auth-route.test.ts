import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

const AUTH_BASE_URL = "http://auth.test/auth";
const realFetch = globalThis.fetch;
const upstream: string[] = [];
let route: typeof import("../../app/api/auth/[...path]/route");

before(async () => {
  process.env.NEON_AUTH_BASE_URL = AUTH_BASE_URL;
  process.env.NEON_AUTH_COOKIE_SECRET = "test-cookie-secret-0123456789abcdef";
  // Without a shared secret the limiter uses its in-memory store.
  process.env.AUTH_RATE_LIMIT_SECRET = "";
  globalThis.fetch = async (input) => {
    upstream.push(input instanceof Request ? input.url : String(input));
    return Response.json(
      { message: "Invalid email or password" },
      { status: 401 },
    );
  };
  route = await import("../../app/api/auth/[...path]/route");
});

after(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  upstream.length = 0;
});

function send(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  raw: string,
) {
  const init: RequestInit = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (method !== "GET") {
    init.body = JSON.stringify({
      email: "victim@example.test",
      password: "wrong",
    });
  }
  const request = new Request(`http://app.test/api/auth/${raw}`, init);
  // Next.js hands catch-all segments to route handlers already decoded.
  const path = raw.split("/").map(decodeURIComponent);
  return route[method](request, { params: Promise.resolve({ path }) });
}

const DISGUISED_SIGN_IN = [
  "x%2F..%2Fsign-in%2Femail",
  ".%2Fsign-in/email",
  "x%5C..%5Csign-in/email",
  "%2e%2e/auth/sign-in/email",
  "sign-in%2Femail",
  "sign-in/email%2F",
  "sign-in/email%3Fa",
  "sign-in/email%23a",
  "sign-in/%09email",
  "sign-in/%252e%252e/email",
];

test("a locked account cannot be reached through a disguised path", async () => {
  await send("POST", "sign-in/email");
  await send("POST", "sign-in/email");
  await send("POST", "sign-in/email");
  assert.deepEqual(upstream, Array(3).fill(`${AUTH_BASE_URL}/sign-in/email`));
  upstream.length = 0;

  assert.equal((await send("POST", "sign-in/email")).status, 429);
  for (const path of DISGUISED_SIGN_IN) {
    assert.equal((await send("POST", path)).status, 404, path);
  }
  assert.deepEqual(upstream, []);
});

test("disguised paths get no fresh password-reset allowance", async () => {
  for (let i = 0; i < 15; i += 1) {
    await send("POST", "request-password-reset");
  }
  assert.equal(upstream.length, 15);

  assert.equal((await send("POST", "request-password-reset")).status, 429);
  assert.equal(
    (await send("POST", "x%2F..%2Frequest-password-reset")).status,
    404,
  );
  assert.equal(upstream.length, 15);
});

test("every other method rejects disguised paths and forwards normal ones", async () => {
  for (const method of ["GET", "PUT", "PATCH", "DELETE"] as const) {
    upstream.length = 0;
    assert.equal((await send(method, "x%2F..%2Fok")).status, 404, method);
    assert.deepEqual(upstream, [], method);
    await send(method, "callback/google");
    assert.deepEqual(upstream, [`${AUTH_BASE_URL}/callback/google`], method);
  }
});
