import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSimulatedPaymentSuccessAllowed } from "./payment-policy.js";

describe("isSimulatedPaymentSuccessAllowed", () => {
  it("always disables simulated success in production", () => {
    assert.equal(
      isSimulatedPaymentSuccessAllowed({ NODE_ENV: "production" }),
      false,
    );
    assert.equal(
      isSimulatedPaymentSuccessAllowed({
        NODE_ENV: "production",
        ALLOW_SIMULATED_PAYMENT_SUCCESS: "true",
      }),
      false,
    );
  });

  it("allows simulated success in development and test unless explicitly disabled", () => {
    assert.equal(
      isSimulatedPaymentSuccessAllowed({ NODE_ENV: "development" }),
      true,
    );
    assert.equal(isSimulatedPaymentSuccessAllowed({ NODE_ENV: "test" }), true);
    assert.equal(
      isSimulatedPaymentSuccessAllowed({
        NODE_ENV: "development",
        ALLOW_SIMULATED_PAYMENT_SUCCESS: "false",
      }),
      false,
    );
  });
});
