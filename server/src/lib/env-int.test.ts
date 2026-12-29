import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { envInt } from "./env-int.js";

const NAME = "MOVIETELLE_TEST_ENV_INT";

describe("envInt", () => {
  afterEach(() => {
    delete process.env[NAME];
  });

  it("reads whole numbers", () => {
    process.env[NAME] = " 7 ";
    assert.equal(envInt(NAME, 3), 7);
  });

  it("falls back when unset, malformed, or below the minimum", () => {
    assert.equal(envInt(NAME, 3), 3);
    for (const value of ["", "abc", "1.5", "0", "-1"]) {
      process.env[NAME] = value;
      assert.equal(envInt(NAME, 3), 3);
    }
  });

  it("accepts zero when the minimum allows it", () => {
    process.env[NAME] = "0";
    assert.equal(envInt(NAME, 3, 0), 0);
  });
});
