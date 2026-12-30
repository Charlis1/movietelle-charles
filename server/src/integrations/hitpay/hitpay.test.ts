import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import {
  HitpayApiError,
  HitpayClient,
  isHitpayPaymentMethod,
  mapPaymentMethodToHitpay,
  verifyHitpayWebhookSignature,
} from "./index.js";

const mockCreateFetch: typeof fetch = async (input, init) => {
  const url = String(input);
  if (url.endsWith("/v1/payment-requests") && init?.method === "POST") {
    const body =
      init.body instanceof URLSearchParams
        ? init.body
        : new URLSearchParams(String(init.body ?? ""));
    assert.deepEqual(body.getAll("payment_methods[]"), ["gcash", "qrph"]);
    assert.equal(body.get("currency"), "PHP");
    assert.equal(body.get("amount"), "1500.00");
    return new Response(
      JSON.stringify({
        id: "pr-123",
        url: "https://sandbox.hit-pay.com/payment-requests/pr-123",
        status: "pending",
        amount: "1500.00",
        currency: "PHP",
        reference_number: "RES-100",
        payment_methods: ["gcash", "qrph"],
      }),
      { status: 201, headers: { "Content-Type": "application/json" } },
    );
  }
  return new Response(
    JSON.stringify({
      id: "pr-123",
      url: "https://sandbox.hit-pay.com/payment-requests/pr-123",
      status: "completed",
      amount: "1500.00",
      currency: "PHP",
      reference_number: "RES-100",
      payment_methods: ["gcash"],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
};

const mockErrorFetch: typeof fetch = async () =>
  new Response(JSON.stringify({ message: "Invalid API key" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });

describe("HitPay payment methods", () => {
  it("supports only gcash and qrph", () => {
    assert.equal(isHitpayPaymentMethod("gcash"), true);
    assert.equal(isHitpayPaymentMethod("qrph"), true);
    assert.equal(isHitpayPaymentMethod("card"), false);
    assert.equal(isHitpayPaymentMethod("maya"), false);
    assert.equal(mapPaymentMethodToHitpay("GCash"), "gcash");
    assert.equal(mapPaymentMethodToHitpay("QR Ph"), "qrph");
    assert.equal(mapPaymentMethodToHitpay("Card"), null);
  });
});

describe("HitpayClient", () => {
  it("creates and retrieves a payment request for gcash and qrph", async () => {
    const client = new HitpayClient(
      {
        apiKey: "test-key",
        webhookSalt: "test-salt",
        apiBaseUrl: "https://api.sandbox.hit-pay.com",
      },
      mockCreateFetch,
    );

    const created = await client.createPaymentRequest({
      amount: 1500,
      paymentMethods: ["gcash", "qrph"],
      referenceNumber: "RES-100",
      email: "guest@example.com",
      name: "Juan Dela Cruz",
    });

    assert.equal(created.id, "pr-123");
    assert.equal(created.status, "pending");
    assert.deepEqual(created.paymentMethods, ["gcash", "qrph"]);

    const fetched = await client.getPaymentRequest("pr-123");
    assert.equal(fetched.status, "completed");
  });

  it("throws HitpayApiError on non-2xx responses", async () => {
    const client = new HitpayClient(
      {
        apiKey: "bad-key",
        webhookSalt: "test-salt",
        apiBaseUrl: "https://api.sandbox.hit-pay.com",
      },
      mockErrorFetch,
    );

    await assert.rejects(
      () =>
        client.createPaymentRequest({
          amount: 500,
          paymentMethods: ["gcash"],
          referenceNumber: "RES-ERR",
        }),
      (err: unknown) =>
        err instanceof HitpayApiError &&
        err.statusCode === 401 &&
        err.message.includes("Invalid API key"),
    );
  });
});

describe("verifyHitpayWebhookSignature", () => {
  it("accepts a valid HMAC-SHA256 signature and rejects tampered payloads", () => {
    const salt = "my-webhook-salt";
    const payload = JSON.stringify({
      payment_id: "pay-1",
      status: "completed",
      reference_number: "RES-100",
    });
    const sig = createHmac("sha256", salt).update(payload).digest("hex");

    assert.equal(verifyHitpayWebhookSignature(payload, sig, salt), true);
    assert.equal(verifyHitpayWebhookSignature(`${payload} `, sig, salt), false);
    assert.equal(
      verifyHitpayWebhookSignature(payload, "deadbeef", salt),
      false,
    );
    assert.equal(verifyHitpayWebhookSignature(payload, undefined, salt), false);
  });
});
