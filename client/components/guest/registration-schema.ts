import type {
  Guest,
  Registration,
  Reservation,
} from "@/controllers/domain-types";
import {
  isStrictEmail,
  isStrictInternationalPhone,
  isStrictPersonName,
} from "@/lib/phone";
import { z } from "zod";

export const primaryGuestSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter your full name exactly as it appears on your ID.")
    .max(120, "Keep your full name under 120 characters.")
    .refine(isStrictPersonName, "Enter a valid name using letters only."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160, "Keep your email under 160 characters.")
    .refine(
      isStrictEmail,
      "Enter a valid email address (e.g. name@domain.com).",
    ),
  phone: z
    .string()
    .trim()
    .max(40, "Keep your phone number under 40 characters.")
    .refine(
      isStrictInternationalPhone,
      "Use country code + digits (e.g. +63 917 555 0101 or +1 415 555 0199).",
    ),
  address: z
    .string()
    .trim()
    .min(4, "Enter your complete home address.")
    .max(300, "Keep your address under 300 characters."),
  city: z
    .string()
    .trim()
    .min(2, "Enter your city.")
    .max(100, "Keep your city under 100 characters."),
  country: z
    .string()
    .trim()
    .min(2, "Enter your country.")
    .max(100, "Keep your country under 100 characters."),
  emergencyContact: z
    .string()
    .trim()
    .max(40, "Keep the emergency contact under 40 characters.")
    .refine(
      isStrictInternationalPhone,
      "Enter a valid emergency phone number using digits only.",
    ),
});

export const occupantSchema = z.object({
  id: z.string(),
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the occupant's full name.")
    .max(120, "Keep the occupant's name under 120 characters."),
  relationship: z
    .string()
    .trim()
    .min(2, "Enter their relationship to you.")
    .max(60, "Keep the relationship under 60 characters."),
});

export const identificationSchema = z.object({
  type: z
    .string()
    .min(1, "Select the type of ID you are submitting.")
    .max(60, "Keep the ID type under 60 characters."),
  number: z
    .string()
    .trim()
    .min(4, "Enter the ID number.")
    .max(60, "Keep the ID number under 60 characters."),
  documentName: z
    .string()
    .min(1, "Upload a clear photo or scan of your ID.")
    .max(255, "File name must be under 255 characters."),
  notes: z.string().max(300, "Keep notes under 300 characters."),
});

function requiredAgreement(message: string) {
  return z.boolean().refine((value) => value === true, { message });
}

export const agreementsSchema = z.object({
  houseRules: requiredAgreement("You must accept the house rules."),
  propertyPolicies: requiredAgreement("You must accept the property policies."),
  terms: requiredAgreement("You must accept the terms of stay."),
  privacy: requiredAgreement("You must acknowledge the privacy notice."),
});

export const registrationSchema = z.object({
  primaryGuest: primaryGuestSchema,
  occupants: z
    .array(occupantSchema)
    .max(20, "You can list up to 20 additional occupants."),
  identification: identificationSchema,
  agreements: agreementsSchema,
});

export type RegistrationFormValues = z.infer<typeof registrationSchema>;

export const stepFields: Array<Array<keyof RegistrationFormValues>> = [
  ["primaryGuest"],
  ["occupants"],
  ["identification"],
  ["agreements"],
  [],
];

export const stepMeta = [
  {
    label: "Primary guest",
    title: "Who is the main guest?",
    description:
      "We use these details to prepare your registration and reach you about your stay.",
  },
  {
    label: "Occupants",
    title: "Who else is staying?",
    description:
      "List everyone who will be in the unit with you. You can skip this if you are travelling alone.",
  },
  {
    label: "Identification",
    title: "Verify your identity",
    description:
      "A valid photo ID is required before arrival. Your document is only reviewed by staff.",
  },
  {
    label: "Agreements",
    title: "Review the house rules",
    description:
      "Please read and accept each item before submitting your registration.",
  },
  {
    label: "Review & submit",
    title: "One last look",
    description:
      "Check your details, then submit. You are not checked in until staff confirm your arrival.",
  },
] as const;

export function emptyRegistrationValues(): RegistrationFormValues {
  return {
    primaryGuest: {
      fullName: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      country: "Philippines",
      emergencyContact: "",
    },
    occupants: [],
    identification: { type: "", number: "", documentName: "", notes: "" },
    agreements: {
      houseRules: false,
      propertyPolicies: false,
      terms: false,
      privacy: false,
    },
  };
}

export function buildRegistrationValues(input: {
  guest: Guest;
  reservation: Reservation;
  registration?: Registration;
}): RegistrationFormValues {
  const { guest, registration } = input;
  const defaults = emptyRegistrationValues();
  if (!registration) {
    return {
      ...defaults,
      primaryGuest: {
        ...defaults.primaryGuest,
        fullName: guest.fullName,
        email: guest.email,
        phone: guest.phone,
        address: guest.address,
        city: guest.city,
        country: guest.country,
      },
    };
  }

  const idNumber =
    registration.identification.number === "Not provided yet"
      ? ""
      : registration.identification.number;

  return {
    primaryGuest: {
      fullName: registration.primaryGuest.fullName || guest.fullName,
      email: registration.primaryGuest.email || guest.email,
      phone: registration.primaryGuest.phone || guest.phone,
      address: registration.primaryGuest.address || guest.address,
      city: registration.primaryGuest.city || guest.city,
      country: registration.primaryGuest.country || guest.country,
      emergencyContact: registration.primaryGuest.emergencyContact,
    },
    occupants: registration.occupants.map((occupant) => ({ ...occupant })),
    identification: {
      ...registration.identification,
      number: idNumber,
    },
    agreements: { ...registration.agreements },
  };
}

export function toRegistration(input: {
  values: RegistrationFormValues;
  reservation: Reservation;
  token: string;
  existingId?: string;
  documentKey?: string | null;
}): Registration {
  const { values, reservation, token, existingId, documentKey } = input;
  return {
    id: existingId ?? `reg-${reservation.id}`,
    reservationId: reservation.id,
    token,
    primaryGuest: values.primaryGuest,
    occupants: values.occupants,
    identification: {
      ...values.identification,
      ...(documentKey ? { documentKey } : {}),
    },
    agreements: values.agreements,
    status: "submitted",
    submittedAt: null,
    updatedAt: new Date().toISOString(),
    reviewNote: null,
  };
}
