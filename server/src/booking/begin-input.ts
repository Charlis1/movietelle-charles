import type {
  BeginBookingInput,
  BookingGuestInput,
  PaymentMethod,
  PaymentOption,
} from "./types.js";

const PAYMENT_OPTIONS = new Set<PaymentOption>(["full", "deposit"]);
const PAYMENT_METHODS = new Set<PaymentMethod>([
  "GCash",
  "Maya",
  "Bank transfer",
  "Card",
  "Cash",
]);

const MAX_GUESTS = 20;
const MAX_ADDITIONAL_GUESTS = 10;
const MAX_SPECIAL_REQUESTS = 2000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type BeginBookingInputResult =
  | { ok: true; value: BeginBookingInput }
  | { ok: false; message: string };

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function boundedString(
  value: unknown,
  maxLength: number,
  options: { required?: boolean } = {},
): string | null {
  if (value === undefined || value === null) {
    return options.required ? null : "";
  }
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (options.required && !trimmed) {
    return null;
  }
  return trimmed.length > maxLength ? null : trimmed;
}

function guestCount(value: unknown, minimum: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  if (value < minimum || value > MAX_GUESTS) {
    return null;
  }
  return value;
}

function parseGuest(value: unknown): BookingGuestInput | null {
  const guest = asRecord(value);
  const fullName = boundedString(guest.fullName, 200, { required: true });
  const email = boundedString(guest.email, 320, { required: true });
  if (!fullName || !email || !EMAIL_PATTERN.test(email)) {
    return null;
  }
  const optional = {
    phone: boundedString(guest.phone, 50),
    address: boundedString(guest.address, 300),
    city: boundedString(guest.city, 120),
    country: boundedString(guest.country, 120),
  };
  if (Object.values(optional).some((entry) => entry === null)) {
    return null;
  }
  return {
    fullName,
    email,
    phone: optional.phone ?? "",
    address: optional.address ?? "",
    city: optional.city ?? "",
    country: optional.country ?? "",
  };
}

/**
 * Validates untrusted public booking input before it reaches pricing,
 * inventory, or persistence. Keeps the accepted shape identical to
 * BeginBookingInput so callers do not need to re-check field types.
 */
export function parseBeginBookingInput(body: unknown): BeginBookingInputResult {
  const input = asRecord(body);

  const roomTypeId = boundedString(input.roomTypeId, 200, { required: true });
  const checkIn = boundedString(input.checkIn, 10, { required: true });
  const checkOut = boundedString(input.checkOut, 10, { required: true });
  if (!roomTypeId || !checkIn || !checkOut) {
    return { ok: false, message: "Missing booking details." };
  }

  const adults = guestCount(input.adults, 1);
  if (adults === null) {
    return {
      ok: false,
      message: "Choose between 1 and 20 adults for this stay.",
    };
  }
  const children = guestCount(input.children, 0);
  if (children === null || adults + children > MAX_GUESTS) {
    return {
      ok: false,
      message: `This booking can include at most ${MAX_GUESTS} guests.`,
    };
  }

  const guest = parseGuest(input.guest);
  if (!guest) {
    return {
      ok: false,
      message: "Enter a valid guest name and email address.",
    };
  }

  const rawAdditional = input.additionalGuests ?? [];
  if (
    !Array.isArray(rawAdditional) ||
    rawAdditional.length > MAX_ADDITIONAL_GUESTS
  ) {
    return {
      ok: false,
      message: `Add at most ${MAX_ADDITIONAL_GUESTS} additional guests.`,
    };
  }
  const additionalGuests: string[] = [];
  for (const entry of rawAdditional) {
    const name = boundedString(entry, 200);
    if (name === null) {
      return { ok: false, message: "Invalid additional guest name." };
    }
    if (name) {
      additionalGuests.push(name);
    }
  }

  const specialRequests = boundedString(
    input.specialRequests,
    MAX_SPECIAL_REQUESTS,
  );
  if (specialRequests === null) {
    return {
      ok: false,
      message: `Use up to ${MAX_SPECIAL_REQUESTS} characters for special requests.`,
    };
  }

  const paymentOption = input.paymentOption;
  if (!PAYMENT_OPTIONS.has(paymentOption as PaymentOption)) {
    return { ok: false, message: "Choose a valid payment option." };
  }

  const method = input.method;
  if (!PAYMENT_METHODS.has(method as PaymentMethod)) {
    return { ok: false, message: "Choose a valid payment method." };
  }

  return {
    ok: true,
    value: {
      roomTypeId,
      checkIn,
      checkOut,
      adults,
      children,
      guest,
      additionalGuests,
      specialRequests,
      paymentOption: paymentOption as PaymentOption,
      method: method as PaymentMethod,
    },
  };
}
