import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computePasscodeValidityWindow,
  generateNumericPasscode,
  parseTtlockLockId,
  TtlockApiError,
  TtlockClient,
} from "./index.js";

describe("TTLock validity window", () => {
  it("computes exact Manila booking-hour UTC epoch timestamps", () => {
    const window = computePasscodeValidityWindow(
      "2026-12-30T14:00",
      "2026-12-30T18:00",
    );
    assert.equal(window.startDateMs, Date.parse("2026-12-30T14:00:00+08:00"));
    assert.equal(window.endDateMs, Date.parse("2026-12-30T18:00:00+08:00"));
    assert.equal(window.endDateMs - window.startDateMs, 4 * 60 * 60 * 1000);
  });

  it("supports legacy date-only strings as Manila midnight", () => {
    const window = computePasscodeValidityWindow("2026-12-30", "2026-12-31");
    assert.equal(window.startDateMs, Date.parse("2026-12-30T00:00:00+08:00"));
    assert.equal(window.endDateMs, Date.parse("2026-12-31T00:00:00+08:00"));
  });

  it("rejects inverted or invalid booking windows", () => {
    assert.throws(() =>
      computePasscodeValidityWindow("2026-12-30T18:00", "2026-12-30T14:00"),
    );
    assert.throws(() =>
      computePasscodeValidityWindow("2026-12-30T14:00", "2026-12-30T14:00"),
    );
    assert.throws(() =>
      computePasscodeValidityWindow("bad", "2026-12-30T14:00"),
    );
  });
});

describe("TTLock helpers", () => {
  it("generates numeric passcodes of requested length", () => {
    const code = generateNumericPasscode(6);
    assert.match(code, /^\d{6}$/);
  });

  it("parses valid positive lock IDs and rejects invalid values", () => {
    assert.equal(parseTtlockLockId(123456), 123456);
    assert.equal(parseTtlockLockId("789012"), 789012);
    assert.equal(parseTtlockLockId(0), null);
    assert.equal(parseTtlockLockId(-5), null);
    assert.equal(parseTtlockLockId("abc"), null);
    assert.equal(parseTtlockLockId(null), null);
  });
});

describe("TtlockClient", () => {
  it("caches OAuth token and creates a gateway passcode scoped to booking hours", async () => {
    const calls: Array<{ url: string; body: URLSearchParams }> = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const body =
        init?.body instanceof URLSearchParams
          ? init.body
          : new URLSearchParams(String(init?.body ?? ""));
      calls.push({ url, body });

      if (url.endsWith("/oauth2/token")) {
        return new Response(
          JSON.stringify({ access_token: "tok-123", expires_in: 3600 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/v3/keyboardPwd/add")) {
        return new Response(
          JSON.stringify({ keyboardPwdId: 9988, errcode: 0 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/v3/keyboardPwd/delete")) {
        return new Response(JSON.stringify({ errcode: 0 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not found", { status: 404 });
    };

    const client = new TtlockClient(
      {
        clientId: "cid",
        clientSecret: "csecret",
        username: "host@example.com",
        passwordMd5: "0123456789abcdef0123456789abcdef",
        apiBaseUrl: "https://euapi.ttlock.com",
      },
      fakeFetch,
    );

    const startDateMs = Date.parse("2026-12-30T14:00:00+08:00");
    const endDateMs = Date.parse("2026-12-30T18:00:00+08:00");

    const created = await client.createCustomPasscode({
      lockId: 555111,
      passcode: "482910",
      name: "Movietelle RES-1",
      startDateMs,
      endDateMs,
      nowMs: 1_700_000_000_000,
    });

    assert.equal(created.keyboardPwdId, 9988);
    assert.equal(created.passcode, "482910");
    assert.equal(calls.length, 2);
    assert.equal(calls[1].body.get("addType"), "2");
    assert.equal(calls[1].body.get("startDate"), String(startDateMs));
    assert.equal(calls[1].body.get("endDate"), String(endDateMs));

    await client.deletePasscode({
      lockId: 555111,
      keyboardPwdId: 9988,
      nowMs: 1_700_000_010_000,
    });

    // OAuth token should have been reused from cache
    assert.equal(calls.length, 3);
    assert.equal(calls[2].body.get("deleteType"), "2");
  });

  it("throws TtlockApiError when TTLock returns a non-zero errcode", async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/oauth2/token")) {
        return new Response(
          JSON.stringify({ access_token: "tok-123", expires_in: 3600 }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          errcode: -3003,
          description: "The lock is not connected to a gateway.",
        }),
        { status: 200 },
      );
    };

    const client = new TtlockClient(
      {
        clientId: "cid",
        clientSecret: "csecret",
        username: "host@example.com",
        passwordMd5: "0123456789abcdef0123456789abcdef",
        apiBaseUrl: "https://euapi.ttlock.com",
      },
      fakeFetch,
    );

    await assert.rejects(
      () =>
        client.createCustomPasscode({
          lockId: 555111,
          passcode: "123456",
          name: "Test",
          startDateMs: Date.parse("2026-12-30T14:00:00+08:00"),
          endDateMs: Date.parse("2026-12-30T18:00:00+08:00"),
        }),
      (err: unknown) =>
        err instanceof TtlockApiError &&
        err.code === -3003 &&
        err.message.includes("gateway"),
    );
  });
});
