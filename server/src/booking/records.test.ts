import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guestPortalToken } from "./records.js";

describe("guestPortalToken", () => {
  it("carries 128 random bits", () => {
    assert.match(guestPortalToken(), /^mv-[0-9a-f]{32}$/);
    assert.notEqual(guestPortalToken(), guestPortalToken());
  });
});
