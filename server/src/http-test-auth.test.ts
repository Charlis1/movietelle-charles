import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  isHttpTestAuthActive,
  isHttpTestAuthEnvEnabled,
  isProductionRuntime,
  validateHttpTestAuthDeployment,
} from "./http-test-auth.js";

describe("http test auth deployment guards", () => {
  const keys = ["NODE_ENV", "MOVIETELLE_HTTP_TEST_AUTH"] as const;
  const saved: Record<string, string | undefined> = {};

  afterEach(() => {
    for (const key of keys) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
  });

  function stashEnv(): void {
    for (const key of keys) {
      saved[key] = process.env[key];
    }
  }

  it("treats NODE_ENV=production as production runtime", () => {
    stashEnv();
    process.env.NODE_ENV = "production";
    assert.equal(isProductionRuntime(), true);
    process.env.NODE_ENV = "development";
    assert.equal(isProductionRuntime(), false);
  });

  it("does not activate test JWT path in production even when env flag is set", () => {
    stashEnv();
    process.env.NODE_ENV = "production";
    process.env.MOVIETELLE_HTTP_TEST_AUTH = "1";
    assert.equal(isHttpTestAuthEnvEnabled(), true);
    assert.equal(isHttpTestAuthActive(), false);
  });

  it("activates test JWT path only in non-production when flag is set", () => {
    stashEnv();
    process.env.NODE_ENV = "test";
    process.env.MOVIETELLE_HTTP_TEST_AUTH = "1";
    assert.equal(isHttpTestAuthActive(), true);
    delete process.env.MOVIETELLE_HTTP_TEST_AUTH;
    assert.equal(isHttpTestAuthActive(), false);
  });

  it("exits startup when test auth is enabled in production", () => {
    stashEnv();
    process.env.NODE_ENV = "production";
    process.env.MOVIETELLE_HTTP_TEST_AUTH = "1";
    let exitCode: number | undefined;
    const originalExit = process.exit;
    process.exit = ((code?: number) => {
      exitCode = code ?? 0;
      throw new Error("process.exit");
    }) as typeof process.exit;
    try {
      assert.throws(() => validateHttpTestAuthDeployment(), /process\.exit/);
      assert.equal(exitCode, 1);
    } finally {
      process.exit = originalExit;
    }
  });
});
