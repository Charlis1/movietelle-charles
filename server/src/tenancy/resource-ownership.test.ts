import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergePaymentPatch } from "./payment-patch.js";

describe("mergePaymentPatch", () => {
  it("rejects reservation reassignment", () => {
    const result = mergePaymentPatch(
      { id: "pay-1", reservationId: "res-a", status: "pending" },
      { reservationId: "res-b", status: "paid" },
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.message, /reassigned/i);
    }
  });

  it("ignores payment id override in patch body", () => {
    const result = mergePaymentPatch(
      { id: "pay-1", reservationId: "res-a", status: "pending" },
      { id: "pay-evil", status: "paid" },
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.payment.id, "pay-1");
    }
  });

  it("allows status updates without changing reservation", () => {
    const result = mergePaymentPatch(
      { id: "pay-1", reservationId: "res-a", status: "pending", amount: 10 },
      { status: "paid", amount: 10 },
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.payment.reservationId, "res-a");
      assert.equal(result.payment.status, "paid");
      assert.equal(result.payment.id, "pay-1");
    }
  });
});
