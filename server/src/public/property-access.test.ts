import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  propertyForGuest,
  withoutAccessInstructions,
} from "./property-access.js";

const property = {
  id: "prop-1",
  name: "Test House",
  managerPhone: "+63 900 000 0000",
  accessInstructions: [{ id: "a1", label: "Door code", details: "1234" }],
};

describe("withoutAccessInstructions", () => {
  it("empties the access instructions and keeps everything else", () => {
    const result = withoutAccessInstructions(property);
    assert.deepEqual(result.accessInstructions, []);
    assert.equal(result.name, "Test House");
    assert.equal(result.managerPhone, "+63 900 000 0000");
  });

  it("does not change the original property", () => {
    withoutAccessInstructions(property);
    assert.equal(property.accessInstructions.length, 1);
  });
});

describe("propertyForGuest", () => {
  it("hides the access instructions before staff release access", () => {
    assert.deepEqual(
      propertyForGuest(property, { accessReleasedAt: null }).accessInstructions,
      [],
    );
    assert.deepEqual(propertyForGuest(property, {}).accessInstructions, []);
  });

  it("shows the access instructions once staff release access", () => {
    const result = propertyForGuest(property, {
      accessReleasedAt: "2026-12-22T08:00:00.000Z",
      operationalStatus: "ready_for_arrival",
    });
    assert.deepEqual(result.accessInstructions, property.accessInstructions);
  });

  it("revokes access instructions after checkout, cancellation, or expiry", () => {
    for (const status of ["checked_out", "cancelled", "expired"]) {
      const result = propertyForGuest(property, {
        accessReleasedAt: "2026-12-22T08:00:00.000Z",
        operationalStatus: status,
      });
      assert.deepEqual(result.accessInstructions, []);
    }
    const cancelledBooking = propertyForGuest(property, {
      accessReleasedAt: "2026-12-22T08:00:00.000Z",
      bookingStatus: "cancelled",
    });
    assert.deepEqual(cancelledBooking.accessInstructions, []);
  });
});
