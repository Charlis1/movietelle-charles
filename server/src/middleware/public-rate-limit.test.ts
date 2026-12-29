import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import express, { type RequestHandler } from "express";
import { createHttpTestServer } from "../test/http-server.js";
import {
  bookingBeginRateLimit,
  clientIpKey,
  guestGuessRateLimit,
} from "./public-rate-limit.js";

async function withServer(
  limiter: RequestHandler,
  work: (get: (path: string, ip: string) => Promise<Response>) => Promise<void>,
) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(limiter);
  app.get("/found", (_req, res) => res.json({ ok: true }));
  app.get("/ip", (req, res) => res.json({ key: clientIpKey(req) }));
  const server = await createHttpTestServer(app);
  try {
    await work((path, ip) =>
      fetch(`${server.baseUrl}${path}`, { headers: { "X-Forwarded-For": ip } }),
    );
  } finally {
    await server.close();
  }
}

describe("public rate limits", () => {
  afterEach(() => {
    delete process.env.BOOKING_BEGIN_LIMIT_PER_IP;
  });

  it("answers 429 with a message and wait time once one IP starts too many checkouts", async () => {
    process.env.BOOKING_BEGIN_LIMIT_PER_IP = "2";
    await withServer(bookingBeginRateLimit(), async (get) => {
      assert.equal((await get("/found", "203.0.113.1")).status, 200);
      assert.equal((await get("/found", "203.0.113.1")).status, 200);
      const blocked = await get("/found", "203.0.113.1");
      assert.equal(blocked.status, 429);
      assert.ok(Number(blocked.headers.get("retry-after")) > 0);
      const body = (await blocked.json()) as { error: { message: string } };
      assert.match(body.error.message, /too many booking attempts/i);

      assert.equal((await get("/found", "203.0.113.2")).status, 200);
    });
  });

  it("stops repeated wrong guest links without counting valid ones", async () => {
    await withServer(guestGuessRateLimit(), async (get) => {
      for (let index = 0; index < 25; index += 1) {
        assert.equal((await get("/found", "203.0.113.3")).status, 200);
      }
      for (let index = 0; index < 20; index += 1) {
        assert.equal((await get("/missing", "203.0.113.3")).status, 404);
      }
      assert.equal((await get("/missing", "203.0.113.3")).status, 429);
    });
  });

  it("groups IPv6 addresses from the same /56 block", async () => {
    await withServer(guestGuessRateLimit(), async (get) => {
      const key = async (ip: string) =>
        ((await (await get("/ip", ip)).json()) as { key: string }).key;
      assert.equal(
        await key("2001:db8:1:201::1"),
        await key("2001:db8:1:2ff::9"),
      );
      assert.notEqual(
        await key("2001:db8:1:201::1"),
        await key("2001:db8:1:301::1"),
      );
    });
  });
});
