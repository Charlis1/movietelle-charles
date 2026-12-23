import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseRegistrationInput } from "./registration-input.js";

const TOKEN = "abc123def456";

function validBody(): Record<string, unknown> {
  return {
    id: "reg-res-1",
    reservationId: "res-1",
    token: TOKEN,
    primaryGuest: {
      fullName: "  Registration Tester  ",
      email: "guest@example.com",
      phone: "+639170000000",
      address: "1 Test St",
      city: "Manila",
      country: "Philippines",
      emergencyContact: "+639170000001",
    },
    occupants: [
      { id: "occ-1", fullName: "Second Guest", relationship: "Friend" },
    ],
    identification: {
      type: "Passport",
      number: "P1234567",
      documentName: "passport.jpg",
      documentKey: `registrations/${TOKEN}/passport.jpg`,
      notes: "",
    },
    agreements: {
      houseRules: true,
      propertyPolicies: true,
      terms: true,
      privacy: true,
    },
    status: "approved",
    reviewNote: "Looks good",
  };
}

function withPath(path: string, value: unknown): Record<string, unknown> {
  const body = validBody();
  const keys = path.split(".");
  let target = body as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) {
    target = target[key] as Record<string, unknown>;
  }
  target[keys.at(-1) as string] = value;
  return body;
}

describe("parseRegistrationInput", () => {
  it("accepts a complete registration and trims text", () => {
    const result = parseRegistrationInput(validBody(), TOKEN);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.value.primaryGuest.fullName, "Registration Tester");
    assert.equal(result.value.occupants.length, 1);
    assert.equal(
      result.value.identification.documentKey,
      `registrations/${TOKEN}/passport.jpg`,
    );
  });

  it("keeps only known fields, so status and review notes are dropped", () => {
    const result = parseRegistrationInput(validBody(), TOKEN);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(Object.keys(result.value).toSorted(), [
      "agreements",
      "identification",
      "occupants",
      "primaryGuest",
    ]);
  });

  it("rejects a full name that is not text", () => {
    const result = parseRegistrationInput(
      withPath("primaryGuest.fullName", 12345),
      TOKEN,
    );
    assert.deepEqual(result, { ok: false, field: "primaryGuest.fullName" });
  });

  it("rejects other wrong types and missing sections", () => {
    const cases: Array<[string, unknown]> = [
      ["primaryGuest", "Alice"],
      ["primaryGuest.email", "not-an-email"],
      ["primaryGuest.phone", ["+63917"]],
      ["occupants", { fullName: "Bob" }],
      ["occupants.0.relationship", 7],
      ["identification", null],
      ["identification.number", "12"],
      ["identification.notes", "x".repeat(301)],
      ["agreements", undefined],
      ["agreements.privacy", "true"],
    ];
    for (const [path, value] of cases) {
      const result = parseRegistrationInput(withPath(path, value), TOKEN);
      assert.equal(result.ok, false, `${path} should be rejected`);
    }
  });

  it("rejects text that is too long", () => {
    const result = parseRegistrationInput(
      withPath("primaryGuest.fullName", "a".repeat(121)),
      TOKEN,
    );
    assert.deepEqual(result, { ok: false, field: "primaryGuest.fullName" });
  });

  it("rejects too many occupants", () => {
    const occupants = Array.from({ length: 21 }, (_, index) => ({
      id: `occ-${index}`,
      fullName: "Extra Guest",
      relationship: "Friend",
    }));
    const result = parseRegistrationInput(
      withPath("occupants", occupants),
      TOKEN,
    );
    assert.deepEqual(result, { ok: false, field: "occupants" });
  });

  it("rejects an ID document uploaded under another reservation", () => {
    const result = parseRegistrationInput(
      withPath("identification.documentKey", "registrations/other/id.jpg"),
      TOKEN,
    );
    assert.deepEqual(result, {
      ok: false,
      field: "identification.documentKey",
    });
  });

  it("allows a registration with no document key yet", () => {
    const result = parseRegistrationInput(
      withPath("identification.documentKey", null),
      TOKEN,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.value.identification.documentKey, null);
  });

  it("rejects a body that is not an object", () => {
    assert.equal(parseRegistrationInput("hello", TOKEN).ok, false);
    assert.equal(parseRegistrationInput([], TOKEN).ok, false);
    assert.equal(parseRegistrationInput(null, TOKEN).ok, false);
  });
});
