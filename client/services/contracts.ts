import type {
  AppData,
  CheckInRecord,
  CheckOutRecord,
  Guest,
  Property,
  Registration,
  Reservation,
  Room,
} from "@/types/domain";

export interface CheckInContext {
  reservation: Reservation;
  guest: Guest;
  property: Property;
  room: Room;
  registration: Registration | null;
}

export interface MovietelleApi {
  verifyBooking(input: {
    reference: string;
    email: string;
    propertyId?: string;
  }): Promise<Reservation>;
  getBookingByToken(token: string): Promise<Reservation>;
  getCheckInContext(token: string): Promise<CheckInContext>;
  submitRegistration(input: {
    token: string;
    registration: Registration;
  }): Promise<Registration>;
  requestIdDocumentUpload(input: {
    token: string;
    fileName: string;
    contentType: string;
  }): Promise<{ uploadUrl: string; key: string; documentName: string }>;
  completeCheckout(input: {
    token: string;
    notes?: string;
    inventoryConfirmed?: boolean;
    hostReview?: { rating: number; comment?: string };
  }): Promise<{ reservation: Reservation; checkOut: CheckOutRecord }>;
  markReservationUnderReview(
    reservationId: string,
  ): Promise<StaffReservationActionResult>;
  approveReservationIdentity(
    reservationId: string,
  ): Promise<StaffReservationActionResult>;
  releaseReservationAccess(
    reservationId: string,
  ): Promise<StaffReservationActionResult>;
  rejectReservationIdentity(input: {
    reservationId: string;
    note: string;
  }): Promise<StaffReservationActionResult>;
  confirmReservationArrival(
    reservationId: string,
  ): Promise<StaffReservationActionResult>;
  completeStaffCheckout(
    reservationId: string,
  ): Promise<StaffReservationActionResult>;
  getStaffIdDocumentDownload(reservationId: string): Promise<{
    downloadUrl: string;
    documentName: string;
  }>;
  getSnapshot(): Promise<AppData>;
}

export interface StaffReservationActionResult {
  reservation: Reservation;
  registration?: Registration | null;
  checkIn?: CheckInRecord;
  checkOut?: CheckOutRecord;
  room?: Room;
}

export interface BookingVerificationError {
  code: "not_found" | "expired" | "invalid";
  message: string;
}

export type { BookingConfirmPayload } from "@/services/booking/checkout-types";
