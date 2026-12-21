import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AppData } from "./app-data.js";
import { filterAppDataForRole } from "./filter-snapshot-for-role.js";

const sample = (): AppData => ({
  properties: [{ id: "p1" }],
  roomTypes: [],
  rooms: [],
  guests: [{ id: "g1" }],
  registrations: [],
  reservations: [{ id: "r1" }],
  payments: [{ id: "pay1" }],
  checkIns: [],
  checkOuts: [],
  activities: [],
  tasks: [],
  bookingHolds: [],
  roomBlocks: [],
  bookingAttempts: [{ id: "ba1" }],
  paymentTransactions: [{ id: "txn1" }],
  settings: { propertyName: "Test" },
});

describe("filterAppDataForRole", () => {
  it("strips payment collections for staff", () => {
    const filtered = filterAppDataForRole(sample(), "staff");
    assert.equal(filtered.payments.length, 0);
    assert.equal(filtered.paymentTransactions.length, 0);
    assert.equal(filtered.bookingAttempts.length, 0);
    assert.equal(filtered.guests.length, 1);
    assert.equal(filtered.reservations.length, 1);
  });

  it("returns full snapshot for admin and owner", () => {
    assert.equal(filterAppDataForRole(sample(), "admin").payments.length, 1);
    assert.equal(filterAppDataForRole(sample(), "owner").payments.length, 1);
  });
});
