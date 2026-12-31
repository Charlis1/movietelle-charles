import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseManualReservationInput } from "./manual-reservation-input.js";

describe("parseManualReservationInput", () => {
  const validBody = {
    roomId: "room-101",
    checkIn: "2027-01-10",
    checkOut: "2027-01-12",
    adults: 2,
    children: 1,
    guest: {
      fullName: "Maria Santos",
      email: "maria@example.com",
      phone: "+63 917 555 0101",
    },
    paymentStatus: "partial",
    paymentMethod: "GCash",
    amountPaid: 1500,
    specialRequests: "Late check-in",
  };

  it("accepts a valid walk-in booking payload and fills defaults", () => {
    const parsed = parseManualReservationInput(validBody, "2027-01-10");
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.value.guest.country, "Philippines");
      assert.equal(parsed.value.guest.address, "");
      assert.equal(parsed.value.amountPaid, 1500);
    }
  });

  it("rejects past check-in dates and inverted date ranges", () => {
    const past = parseManualReservationInput(
      { ...validBody, checkIn: "2027-01-09" },
      "2027-01-10",
    );
    assert.equal(past.ok, false);
    const inverted = parseManualReservationInput(
      { ...validBody, checkIn: "2027-01-12", checkOut: "2027-01-12" },
      "2027-01-10",
    );
    assert.equal(inverted.ok, false);
  });

  it("rejects invalid guest counts, payment enums, and negative amounts", () => {
    assert.equal(
      parseManualReservationInput({ ...validBody, adults: 0 }, "2027-01-10").ok,
      false,
    );
    assert.equal(
      parseManualReservationInput(
        { ...validBody, paymentStatus: "refunded" },
        "2027-01-10",
      ).ok,
      false,
    );
    assert.equal(
      parseManualReservationInput(
        { ...validBody, paymentMethod: "Crypto" },
        "2027-01-10",
      ).ok,
      false,
    );
    assert.equal(
      parseManualReservationInput(
        { ...validBody, amountPaid: -50 },
        "2027-01-10",
      ).ok,
      false,
    );
  });
});
