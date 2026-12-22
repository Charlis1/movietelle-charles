import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { todayISO } from "./dates.js";

describe("todayISO", () => {
  it("uses the Manila date, which is a day ahead of UTC before 8 AM", () => {
    assert.equal(todayISO(new Date("2026-12-21T16:00:00Z")), "2026-12-22");
    assert.equal(todayISO(new Date("2026-12-21T23:59:59Z")), "2026-12-22");
  });

  it("matches the UTC date from 8 AM Manila time onwards", () => {
    assert.equal(todayISO(new Date("2026-12-22T00:00:00Z")), "2026-12-22");
    assert.equal(todayISO(new Date("2026-12-21T15:59:59Z")), "2026-12-21");
  });

  it("rolls over months and years", () => {
    assert.equal(todayISO(new Date("2026-12-31T16:00:00Z")), "2027-01-01");
  });
});
