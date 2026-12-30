export type PaymentOption = "full" | "deposit";

export type PaymentMethod = "GCash" | "QR Ph";

export type SimulatedPaymentOutcome = "success" | "failure" | "cancelled";

export interface BookingGuestInput {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
}

export interface BeginBookingInput {
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  guest: BookingGuestInput;
  additionalGuests: string[];
  specialRequests: string;
  paymentOption: PaymentOption;
  method: PaymentMethod;
}
