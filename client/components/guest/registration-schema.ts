import type {
  Guest,
  Registration,
  Reservation,
} from "@/controllers/domain-types";
import { z } from "zod";

export const primaryGuestSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter your full name exactly as it appears on your ID."),
  email: z.string().trim().email("Enter a valid email address."),
  phone: z.string().trim().min(7, "Enter a phone number we can reach you on."),
  address: z.string().trim().min(4, "Enter your complete home address."),
  city: z.string().trim().min(2, "Enter your city."),
  country: z.string().trim().min(2, "Enter your country."),
  emergencyContact: z
    .string()
    .trim()
    .min(7, "Enter a number we can call in an emergency."),
});

export const occupantSchema = z.object({
  id: z.string(),
  fullName: z.string().trim().min(2, "Enter the occupant's full name."),
  relationship: z.string().trim().min(2, "Enter their relationship to you."),
});

export const identificationSchema = z.object({
  type: z.string().min(1, "Select the type of ID you are submitting."),
  number: z.string().trim().min(4, "Enter the ID number."),
  documentName: z.string().min(1, "Upload a clear photo or scan of your ID."),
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
  occupants: z.array(occupantSchema),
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
