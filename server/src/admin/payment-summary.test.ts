import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  netPaid,
  paymentSummary,
  summarizePaidAmount,
} from "./payment-summary.js";

describe("netPaid", () => {
  it("adds paid and partial payments, minus refunds", () => {
    assert.equal(
      netPaid([
        { status: "paid", amount: 3000 },
        { status: "partial", amount: 1000, refundedAmount: 200 },
      ]),
      3800,
    );
  });

  it("ignores pending, failed and fully refunded payments", () => {
    assert.equal(
      netPaid([
        { status: "pending", amount: 5000 },
        { status: "failed", amount: 5000 },
        { status: "refunded", amount: 5000, refundedAmount: 5000 },
      ]),
      0,
    );
  });

  it("never counts a refund larger than the payment as negative", () => {
    assert.equal(
      netPaid([{ status: "paid", amount: 100, refundedAmount: 500 }]),
      0,
    );
  });
});

describe("summarizePaidAmount", () => {
  it("is paid when the amount paid covers the total", () => {
    assert.deepEqual(summarizePaidAmount(4000, 4000, "pending"), {
      balance: 0,
      paymentStatus: "paid",
    });
  });

  it("is partial with the rest owed when the total grows", () => {
    assert.deepEqual(summarizePaidAmount(6000, 4000, "paid"), {
      balance: 2000,
      paymentStatus: "partial",
    });
  });

  it("owes nothing when the total shrinks below what was paid", () => {
    assert.deepEqual(summarizePaidAmount(2000, 4000, "paid"), {
      balance: 0,
      paymentStatus: "paid",
    });
  });

  it("keeps refunded when nothing is paid any more", () => {
    assert.deepEqual(summarizePaidAmount(4000, 0, "refunded"), {
      balance: 4000,
      paymentStatus: "refunded",
    });
  });

  it("is pending when nothing is paid", () => {
    assert.deepEqual(summarizePaidAmount(4000, 0, "paid"), {
      balance: 4000,
      paymentStatus: "pending",
    });
  });
});

describe("paymentSummary", () => {
  it("summarizes from the payments", () => {
    assert.deepEqual(
      paymentSummary(10000, [{ status: "paid", amount: 3000 }], "pending"),
      { balance: 7000, paymentStatus: "partial" },
    );
  });
});
