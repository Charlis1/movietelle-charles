import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseBeginBookingInput } from "./begin-input.js";

function validBody(): Record<string, unknown> {
  return {
    roomTypeId: "rt-1",
    checkIn: "2032-08-10T14:00",
    checkOut: "2032-08-10T18:00",
    adults: 2,
    children: 0,
    guest: {
      fullName: "Booking Tester",
      email: "booker@example.com",
      phone: "+639170000000",
      address: "1 Test St",
      city: "Manila",
      country: "PH",
    },
    additionalGuests: [],
    specialRequests: "",
    paymentOption: "full",
    method: "GCash",
  };
}

describe("parseBeginBookingInput", () => {
  it("accepts a complete booking request", () => {
    const result = parseBeginBookingInput(validBody());
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.value.adults, 2);
      assert.equal(result.value.guest.email, "booker@example.com");
    }
  });

  it("rejects non-numeric, negative, and fractional guest counts", () => {
    for (const patch of [
      { adults: Number.NaN },
      { adults: -1 },
      { adults: 1.5 },
      { children: -2 },
      { adults: "2" },
    ]) {
      const result = parseBeginBookingInput({ ...validBody(), ...patch });
      assert.equal(result.ok, false, JSON.stringify(patch));
    }
  });

  it("rejects guest totals above the cap", () => {
    const result = parseBeginBookingInput({
      ...validBody(),
      adults: 20,
      children: 1,
    });
    assert.equal(result.ok, false);
  });

  it("requires a plausible guest name and email", () => {
    for (const guest of [
      { fullName: "", email: "booker@example.com" },
      { fullName: "Booking Tester", email: "not-an-email" },
      { fullName: "Booking Tester" },
    ]) {
      const result = parseBeginBookingInput({ ...validBody(), guest });
      assert.equal(result.ok, false);
    }
  });

  it("rejects unknown payment options and methods", () => {
    assert.equal(
      parseBeginBookingInput({ ...validBody(), paymentOption: "later" }).ok,
      false,
    );
    assert.equal(
      parseBeginBookingInput({ ...validBody(), method: "Crypto" }).ok,
      false,
    );
  });

  it("caps additional guests and special requests", () => {
    assert.equal(
      parseBeginBookingInput({
        ...validBody(),
        additionalGuests: Array.from({ length: 11 }, (_, i) => `Guest ${i}`),
      }).ok,
      false,
    );
    assert.equal(
      parseBeginBookingInput({
        ...validBody(),
        specialRequests: "x".repeat(2001),
      }).ok,
      false,
    );
  });
});
