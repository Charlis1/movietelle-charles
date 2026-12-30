import assert from "node:assert/strict";
import test from "node:test";
import { addHours, hoursBetween, isLocalDateTime } from "../lib/dates.js";
import {
  roomBlockWindow,
  stayOverlaps,
  validateStayWindow,
} from "./availability.js";
import { calculateStayPricing, toPricingSnapshot } from "./pricing.js";
import {
  defaultWorkspaceSettings,
  mergeWorkspaceSettings,
  validateWorkspaceSettingsPatch,
} from "../settings/workspace-defaults.js";

test("hourly timestamps are whole Manila hours", () => {
  assert.equal(isLocalDateTime("2032-08-10T14:00"), true);
  assert.equal(isLocalDateTime("2032-08-10T14:30"), false);
  assert.equal(isLocalDateTime("2032-08-10"), false);
  assert.equal(isLocalDateTime("2032-08-10T24:00"), false);
  assert.equal(hoursBetween("2032-08-10T14:00", "2032-08-10T18:00"), 4);
  assert.equal(hoursBetween("2032-08-10T14:00", "2032-08-11T14:00"), 24);
  assert.equal(addHours("2032-08-10T14:00", 4), "2032-08-10T18:00");
  assert.equal(addHours("2032-08-10T22:00", 4), "2032-08-11T02:00");
});

test("stay window validates the minimum hours and allows 24-hour days", () => {
  assert.equal(
    validateStayWindow("2032-08-10T14:00", "2032-08-10T18:00", "2032-08-10", 4)
      .valid,
    true,
  );
  const tooShort = validateStayWindow(
    "2032-08-10T14:00",
    "2032-08-10T17:00",
    "2032-08-10",
    4,
  );
  assert.equal(tooShort.valid, false);
  assert.match(tooShort.message ?? "", /at least 4 hours/);
  assert.equal(
    validateStayWindow("2032-08-10T14:00", "2032-08-10T20:00", undefined, 8)
      .valid,
    false,
  );
  assert.equal(
    validateStayWindow("2032-08-10T14:00", "2032-08-10T22:00", undefined, 8)
      .valid,
    true,
  );
  assert.equal(
    validateStayWindow("2032-08-10T14:00", "2032-08-11T14:00", "2032-08-10")
      .valid,
    true,
  );
  assert.equal(
    validateStayWindow("2032-08-10T14:00", "2032-08-10T14:00", "2032-08-10")
      .valid,
    false,
  );
  assert.equal(
    validateStayWindow("2032-08-09T14:00", "2032-08-09T18:00", "2032-08-10")
      .valid,
    false,
  );
});

test("hourly overlap checks distinguish slots on the same calendar day", () => {
  assert.equal(
    stayOverlaps(
      "2032-08-10T14:00",
      "2032-08-10T18:00",
      "2032-08-10T18:00",
      "2032-08-10T22:00",
    ),
    false,
  );
  assert.equal(
    stayOverlaps(
      "2032-08-10T14:00",
      "2032-08-10T19:00",
      "2032-08-10T18:00",
      "2032-08-10T22:00",
    ),
    true,
  );
  const block = roomBlockWindow({
    roomId: "r1",
    from: "2032-08-10",
    to: "2032-08-11",
  });
  assert.deepEqual(block, {
    checkIn: "2032-08-10T00:00",
    checkOut: "2032-08-11T00:00",
  });
  assert.equal(
    stayOverlaps(
      "2032-08-10T14:00",
      "2032-08-10T18:00",
      block.checkIn,
      block.checkOut,
    ),
    true,
  );
});

test("pricing multiplies the hourly rate by booked hours", () => {
  const pricing = calculateStayPricing({
    hourlyRate: 500,
    checkIn: "2032-08-10T14:00",
    checkOut: "2032-08-10T18:00",
    settings: {
      taxRatePercent: 12,
      depositPolicy: "percentage",
      depositValue: 30,
    },
    paymentOption: "deposit",
  });
  assert.equal(pricing.hours, 4);
  assert.equal(pricing.subtotal, 2000);
  assert.equal(pricing.taxAmount, 240);
  assert.equal(pricing.total, 2240);
  assert.equal(pricing.dueNow, 672);
  assert.equal(pricing.remainingBalance, 1568);
  const snapshot = toPricingSnapshot(pricing, "2032-08-10T00:00:00Z");
  assert.equal(snapshot.hours, 4);
  assert.equal(snapshot.hourlyRate, 500);
});

test("workspace settings default to 4 minimum booking hours", () => {
  assert.equal(defaultWorkspaceSettings().minimumHours, 4);
  assert.equal(mergeWorkspaceSettings({}).minimumHours, 4);
  assert.equal(mergeWorkspaceSettings({ minimumHours: 6 }).minimumHours, 6);
  assert.equal(mergeWorkspaceSettings({ minimumHours: 0 }).minimumHours, 4);
  assert.equal(validateWorkspaceSettingsPatch({ minimumHours: 4 }), null);
  assert.ok(validateWorkspaceSettingsPatch({ minimumHours: 0 }));
  assert.ok(validateWorkspaceSettingsPatch({ minimumHours: 4.5 }));
  assert.ok(validateWorkspaceSettingsPatch({ minimumHours: 25 }));
});
