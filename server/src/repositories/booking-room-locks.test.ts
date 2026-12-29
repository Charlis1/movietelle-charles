import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isExclusionViolation } from "./booking-room-locks.js";

describe("booking room locks repository", () => {
  it("recognizes PostgreSQL exclusion violations only", () => {
    assert.equal(isExclusionViolation({ code: "23P01" }), true);
    assert.equal(isExclusionViolation({ code: "23505" }), false);
    assert.equal(isExclusionViolation(new Error("23P01")), false);
    assert.equal(isExclusionViolation(null), false);
    assert.equal(isExclusionViolation(undefined), false);
  });
});
