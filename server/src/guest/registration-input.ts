import { isRegistrationDocumentKeyForToken } from "../storage.js";

/**
 * Server-side checks for the guest registration form. They mirror the
 * client's `registration-schema.ts` and add upper limits, so a request that
 * skips the browser cannot store values the staff desk can't render.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_OCCUPANTS = 20;

export type RegistrationInput = {
  primaryGuest: {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    country: string;
    emergencyContact: string;
  };
  occupants: Array<{ id: string; fullName: string; relationship: string }>;
  identification: {
    type: string;
    number: string;
    documentName: string;
    documentKey: string | null;
    notes: string;
  };
  agreements: {
    houseRules: true;
    propertyPolicies: true;
    terms: true;
    privacy: true;
  };
};

export type RegistrationInputResult =
  | { ok: true; value: RegistrationInput }
  | { ok: false; field: string };

class InvalidField extends Error {
  constructor(readonly field: string) {
    super(field);
  }
}

function asRecord(value: unknown, field: string): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  throw new InvalidField(field);
}

function text(
  value: unknown,
  field: string,
  limits: { min: number; max: number },
): string {
  if (typeof value !== "string") {
    throw new InvalidField(field);
  }
  const trimmed = value.trim();
  if (trimmed.length < limits.min || trimmed.length > limits.max) {
    throw new InvalidField(field);
  }
  return trimmed;
}

function accepted(value: unknown, field: string): true {
  if (value !== true) {
    throw new InvalidField(field);
  }
  return true;
}

function parsePrimaryGuest(value: unknown): RegistrationInput["primaryGuest"] {
  const guest = asRecord(value, "primaryGuest");
  const email = text(guest.email, "primaryGuest.email", { min: 3, max: 254 });
  if (!EMAIL_PATTERN.test(email)) {
    throw new InvalidField("primaryGuest.email");
  }
  return {
    fullName: text(guest.fullName, "primaryGuest.fullName", {
      min: 2,
      max: 120,
    }),
    email,
    phone: text(guest.phone, "primaryGuest.phone", { min: 7, max: 40 }),
    address: text(guest.address, "primaryGuest.address", { min: 4, max: 300 }),
    city: text(guest.city, "primaryGuest.city", { min: 2, max: 100 }),
    country: text(guest.country, "primaryGuest.country", { min: 2, max: 100 }),
    emergencyContact: text(
      guest.emergencyContact,
      "primaryGuest.emergencyContact",
      { min: 7, max: 120 },
    ),
  };
}

function parseOccupants(value: unknown): RegistrationInput["occupants"] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.length > MAX_OCCUPANTS) {
    throw new InvalidField("occupants");
  }
  return value.map((item, index) => {
    const field = `occupants.${index}`;
    const occupant = asRecord(item, field);
    return {
      id: text(occupant.id, `${field}.id`, { min: 1, max: 100 }),
      fullName: text(occupant.fullName, `${field}.fullName`, {
        min: 2,
        max: 120,
      }),
      relationship: text(occupant.relationship, `${field}.relationship`, {
        min: 2,
        max: 60,
      }),
    };
  });
}

function parseIdentification(
  value: unknown,
  token: string,
): RegistrationInput["identification"] {
  const identification = asRecord(value, "identification");
  const rawKey = identification.documentKey;
  let documentKey: string | null = null;
  if (rawKey !== undefined && rawKey !== null) {
    if (
      typeof rawKey !== "string" ||
      !isRegistrationDocumentKeyForToken(rawKey, token)
    ) {
      throw new InvalidField("identification.documentKey");
    }
    documentKey = rawKey;
  }
  return {
    type: text(identification.type, "identification.type", {
      min: 1,
      max: 60,
    }),
    number: text(identification.number, "identification.number", {
      min: 4,
      max: 60,
    }),
    documentName: text(
      identification.documentName,
      "identification.documentName",
      { min: 1, max: 255 },
    ),
    documentKey,
    notes:
      identification.notes === undefined
        ? ""
        : text(identification.notes, "identification.notes", {
            min: 0,
            max: 300,
          }),
  };
}

function parseAgreements(value: unknown): RegistrationInput["agreements"] {
  const agreements = asRecord(value, "agreements");
  return {
    houseRules: accepted(agreements.houseRules, "agreements.houseRules"),
    propertyPolicies: accepted(
      agreements.propertyPolicies,
      "agreements.propertyPolicies",
    ),
    terms: accepted(agreements.terms, "agreements.terms"),
    privacy: accepted(agreements.privacy, "agreements.privacy"),
  };
}

/**
 * Validates a registration body for the reservation `token`. Only the fields
 * listed in `RegistrationInput` are returned, so ids, statuses and review
 * notes sent by the browser are never stored.
 */
export function parseRegistrationInput(
  body: unknown,
  token: string,
): RegistrationInputResult {
  try {
    const registration = asRecord(body, "body");
    return {
      ok: true,
      value: {
        primaryGuest: parsePrimaryGuest(registration.primaryGuest),
        occupants: parseOccupants(registration.occupants),
        identification: parseIdentification(registration.identification, token),
        agreements: parseAgreements(registration.agreements),
      },
    };
  } catch (error) {
    if (error instanceof InvalidField) {
      return { ok: false, field: error.field };
    }
    throw error;
  }
}
