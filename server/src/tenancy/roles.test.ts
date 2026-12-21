import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { roleMeetsMinimum } from "./roles.js";

describe("roleMeetsMinimum", () => {
  it("orders owner above admin and staff", () => {
    assert.equal(roleMeetsMinimum("owner", "staff"), true);
    assert.equal(roleMeetsMinimum("owner", "admin"), true);
    assert.equal(roleMeetsMinimum("admin", "staff"), true);
    assert.equal(roleMeetsMinimum("admin", "owner"), false);
    assert.equal(roleMeetsMinimum("staff", "admin"), false);
  });
});
