import type {
  BookingAttempt,
  BookingHold,
  Guest,
  Payment,
  PaymentMethod,
  PaymentOption,
  PaymentTransaction,
  Reservation,
} from "@/types/domain";

export type SimulatedPaymentOutcome = "success" | "failure" | "cancelled";

export interface BeginBookingInput {
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  guest: BookingAttempt["guest"];
  additionalGuests: string[];
  specialRequests: string;
  paymentOption: PaymentOption;
  method: PaymentMethod;
}

export type BeginBookingResult =
  | { ok: true; attempt: BookingAttempt; hold: BookingHold }
  | { ok: false; message: string };

export type ProcessPaymentResult =
  | { ok: true; reservation: Reservation; confirmationToken: string }
  | { ok: false; message: string };

export interface BookingConfirmPayload {
  guest: Guest;
  reservation: Reservation;
  payment: Payment;
  transaction: PaymentTransaction;
  attemptId: string;
  holdId: string;
  now: string;
}
