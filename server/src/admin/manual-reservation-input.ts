import { isCalendarDate } from "../lib/dates.js";
import { todayISO } from "../lib/dates.js";
import { asRecord } from "../lib/unknown.js";

const ALLOWED_PAYMENT_STATUSES = new Set(["pending", "partial", "paid"]);
const ALLOWED_PAYMENT_METHODS = new Set([
  "GCash",
  "Maya",
  "Bank transfer",
  "Card",
  "Cash",
]);

export interface ManualReservationInput {
  roomId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  guest: {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    country: string;
  };
  paymentStatus: "pending" | "partial" | "paid";
  paymentMethod: "GCash" | "Maya" | "Bank transfer" | "Card" | "Cash";
  amountPaid?: number;
  specialRequests: string;
  notes: string;
}

function readTrimmedString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    return null;
  }
  return trimmed;
}

export function parseManualReservationInput(
  rawBody: unknown,
  today = todayISO(),
):
  | { ok: true; value: ManualReservationInput }
  | { ok: false; message: string } {
  const body = asRecord(rawBody);
  const roomId = readTrimmedString(body.roomId, 120);
  if (!roomId) {
    return { ok: false, message: "Choose a room for this booking." };
  }

  const checkIn = typeof body.checkIn === "string" ? body.checkIn : "";
  const checkOut = typeof body.checkOut === "string" ? body.checkOut : "";
  if (!isCalendarDate(checkIn) || !isCalendarDate(checkOut)) {
    return {
      ok: false,
      message: "Choose valid check-in and check-out dates.",
    };
  }
  if (checkIn < today) {
    return { ok: false, message: "Check-in date cannot be in the past." };
  }
  if (checkOut <= checkIn) {
    return { ok: false, message: "Check-out must be after check-in." };
  }

  const adults = body.adults;
  const children = body.children ?? 0;
  if (
    typeof adults !== "number" ||
    !Number.isInteger(adults) ||
    adults < 1 ||
    adults > 20
  ) {
    return {
      ok: false,
      message: "Adults must be a whole number from 1 to 20.",
    };
  }
  if (
    typeof children !== "number" ||
    !Number.isInteger(children) ||
    children < 0 ||
    children > 20
  ) {
    return {
      ok: false,
      message: "Children must be a whole number from 0 to 20.",
    };
  }

  const guestRaw = asRecord(body.guest);
  const fullName = readTrimmedString(guestRaw.fullName, 120);
  if (!fullName || fullName.length < 2) {
    return { ok: false, message: "Enter the lead guest's full name." };
  }
  const email = readTrimmedString(guestRaw.email, 160);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: "Enter a valid email address for the guest." };
  }
  const phone = readTrimmedString(guestRaw.phone, 40);
  if (!phone || phone.length < 4) {
    return { ok: false, message: "Enter a reachable phone number." };
  }
  const address =
    guestRaw.address === undefined
      ? ""
      : readTrimmedString(guestRaw.address, 300);
  if (address === null) {
    return { ok: false, message: "Address must be under 300 characters." };
  }
  const city =
    guestRaw.city === undefined ? "" : readTrimmedString(guestRaw.city, 100);
  if (city === null) {
    return { ok: false, message: "City must be under 100 characters." };
  }
  const country =
    guestRaw.country === undefined || String(guestRaw.country).trim() === ""
      ? "Philippines"
      : readTrimmedString(guestRaw.country, 100);
  if (country === null) {
    return { ok: false, message: "Country must be under 100 characters." };
  }

  const paymentStatus =
    body.paymentStatus === undefined ? "pending" : String(body.paymentStatus);
  if (!ALLOWED_PAYMENT_STATUSES.has(paymentStatus)) {
    return {
      ok: false,
      message: "Payment status must be pending, partial, or paid.",
    };
  }

  const paymentMethod =
    body.paymentMethod === undefined ? "Cash" : String(body.paymentMethod);
  if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) {
    return {
      ok: false,
      message:
        "Payment method must be GCash, Maya, Bank transfer, Card, or Cash.",
    };
  }

  let amountPaid: number | undefined;
  if (body.amountPaid !== undefined && body.amountPaid !== null) {
    if (
      typeof body.amountPaid !== "number" ||
      !Number.isFinite(body.amountPaid) ||
      body.amountPaid < 0 ||
      body.amountPaid > 100_000_000
    ) {
      return {
        ok: false,
        message: "Amount paid must be a non-negative number.",
      };
    }
    amountPaid = Math.round(body.amountPaid);
  }

  const specialRequests =
    body.specialRequests === undefined
      ? ""
      : readTrimmedString(body.specialRequests, 600);
  if (specialRequests === null) {
    return {
      ok: false,
      message: "Special requests must be under 600 characters.",
    };
  }

  const notes =
    body.notes === undefined ? "" : readTrimmedString(body.notes, 600);
  if (notes === null) {
    return { ok: false, message: "Notes must be under 600 characters." };
  }

  return {
    ok: true,
    value: {
      roomId,
      checkIn,
      checkOut,
      adults,
      children,
      guest: {
        fullName,
        email,
        phone,
        address,
        city,
        country,
      },
      paymentStatus: paymentStatus as ManualReservationInput["paymentStatus"],
      paymentMethod: paymentMethod as ManualReservationInput["paymentMethod"],
      amountPaid,
      specialRequests,
      notes,
    },
  };
}
