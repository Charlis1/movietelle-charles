import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { depositIsAvailable } from "../booking/pricing.js";
import { validateWorkspaceSettingsPatch } from "../settings/workspace-defaults.js";
import { mergePaymentPatch } from "../tenancy/payment-patch.js";
import {
  STAFF_READINESS_STATUSES,
  validateGuestUpsert,
  validatePaymentCreate,
  validatePropertyUpsert,
  validateRoomUpsert,
  validateTaskCreate,
  validateTaskPatch,
} from "./resource-validation.js";

describe("validateRoomUpsert", () => {
  it("allows optional sizeSqm of 0 or undefined", () => {
    assert.equal(
      validateRoomUpsert({
        propertyId: "prop-1",
        name: "Room 101",
        status: "ready",
        capacity: 2,
        ratePerNight: 3500,
        sizeSqm: 0,
      }),
      null,
    );
    assert.equal(
      validateRoomUpsert({
        propertyId: "prop-1",
        name: "Room 102",
        status: "ready",
        capacity: 2,
        ratePerNight: 3500,
      }),
      null,
    );
  });

  it("rejects negative sizeSqm, invalid status, and non-integer capacity", () => {
    assert.notEqual(
      validateRoomUpsert({ propertyId: "prop-1", sizeSqm: -5 }),
      null,
    );
    assert.notEqual(
      validateRoomUpsert({ propertyId: "prop-1", status: "available" }),
      null,
    );
    assert.notEqual(
      validateRoomUpsert({ propertyId: "prop-1", capacity: 2.5 }),
      null,
    );
  });

  it("exposes staff-allowed readiness statuses without blocked", () => {
    assert.equal(STAFF_READINESS_STATUSES.has("ready"), true);
    assert.equal(STAFF_READINESS_STATUSES.has("cleaning"), true);
    assert.equal(STAFF_READINESS_STATUSES.has("maintenance"), true);
    assert.equal(STAFF_READINESS_STATUSES.has("occupied"), true);
    assert.equal(STAFF_READINESS_STATUSES.has("blocked"), false);
  });
});

describe("validatePropertyUpsert and validateGuestUpsert", () => {
  it("validates basic property and guest constraints", () => {
    assert.equal(
      validatePropertyUpsert({
        name: "Harbor House",
        amenities: ["Wi-Fi", "Pool"],
      }),
      null,
    );
    assert.notEqual(validatePropertyUpsert({ name: "   " }), null);
    assert.equal(
      validateGuestUpsert({ fullName: "Ada Lovelace", tags: ["VIP"] }),
      null,
    );
    assert.notEqual(validateGuestUpsert({ tags: [123] }), null);
  });
});

describe("validateTaskPatch", () => {
  it("rejects roomId reassignment and invalid statuses", () => {
    assert.equal(validateTaskPatch({ roomId: "room-2" }).ok, false);
    assert.equal(validateTaskPatch({ status: "archived" }).ok, false);
    assert.deepEqual(validateTaskPatch({ status: "done" }), {
      ok: true,
      status: "done",
    });
  });
});

describe("mergePaymentPatch", () => {
  const basePayment = {
    id: "pay-1",
    reservationId: "res-1",
    amount: 5000,
    method: "GCash",
    status: "paid",
    refundedAmount: 0,
  };

  it("accepts canonical PaymentMethod and PaymentStatus values", () => {
    const result = mergePaymentPatch(basePayment, {
      method: "Bank transfer",
      status: "partial",
      refundedAmount: 1000,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.payment.method, "Bank transfer");
      assert.equal(result.payment.status, "partial");
      assert.equal(result.payment.refundedAmount, 1000);
    }
  });

  it("rejects invalid methods, negative amounts, refunds above amount, and reservation reassignment", () => {
    assert.equal(
      mergePaymentPatch(basePayment, { method: "bitcoin" }).ok,
      false,
    );
    assert.equal(
      mergePaymentPatch(basePayment, { status: "unknown" }).ok,
      false,
    );
    assert.equal(mergePaymentPatch(basePayment, { amount: -100 }).ok, false);
    assert.equal(
      mergePaymentPatch(basePayment, { refundedAmount: 6000 }).ok,
      false,
    );
    assert.equal(
      mergePaymentPatch(basePayment, { reservationId: "res-2" }).ok,
      false,
    );
  });
});

describe("depositIsAvailable and workspace settings validation", () => {
  it("disables deposit when depositValue is 0 or >= total", () => {
    assert.equal(
      depositIsAvailable(5000, {
        taxRatePercent: 12,
        depositPolicy: "percentage",
        depositValue: 0,
      }),
      false,
    );
    assert.equal(
      depositIsAvailable(5000, {
        taxRatePercent: 12,
        depositPolicy: "fixed",
        depositValue: 5000,
      }),
      false,
    );
    assert.equal(
      depositIsAvailable(5000, {
        taxRatePercent: 12,
        depositPolicy: "percentage",
        depositValue: 30,
      }),
      true,
    );
  });

  it("rejects percentage depositValue above 100", () => {
    assert.notEqual(
      validateWorkspaceSettingsPatch({
        depositPolicy: "percentage",
        depositValue: 150,
      }),
      null,
    );
    assert.equal(
      validateWorkspaceSettingsPatch({
        depositPolicy: "percentage",
        depositValue: 50,
      }),
      null,
    );
  });
});

describe("validatePaymentCreate and validateTaskCreate", () => {
  it("validates manual payment creation inputs", () => {
    const ok = validatePaymentCreate({
      reservationId: "res-1",
      amount: 2500,
      method: "GCash",
      status: "paid",
      reference: "GCASH-1234",
    });
    assert.equal(ok.ok, true);
    assert.equal(
      validatePaymentCreate({ reservationId: "", amount: 1000 }).ok,
      false,
    );
    assert.equal(
      validatePaymentCreate({ reservationId: "res-1", amount: 0 }).ok,
      false,
    );
    assert.equal(
      validatePaymentCreate({
        reservationId: "res-1",
        amount: 500,
        method: "Crypto",
      }).ok,
      false,
    );
  });

  it("validates manual staff task creation inputs", () => {
    const ok = validateTaskCreate({
      title: "Turnover clean",
      roomId: "room-1",
      type: "housekeeping",
      assignee: "Housekeeping team",
    });
    assert.equal(ok.ok, true);
    assert.equal(
      validateTaskCreate({
        title: "A",
        roomId: "room-1",
        type: "housekeeping",
        assignee: "Alex",
      }).ok,
      false,
    );
    assert.equal(
      validateTaskCreate({
        title: "Fix AC",
        roomId: "room-1",
        type: "invalid",
        assignee: "Alex",
      }).ok,
      false,
    );
  });
});
