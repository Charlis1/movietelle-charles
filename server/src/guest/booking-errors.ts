export type BookingErrorCode = "not_found" | "expired" | "invalid";

export function bookingError(code: BookingErrorCode, message: string) {
  return { error: { code, message } };
}

export const bookingErrorMessages: Record<BookingErrorCode, string> = {
  not_found:
    "We could not find a booking with those details. Check the reference and email, or contact the property.",
  expired:
    "This check-in link has expired. Ask the property to issue a fresh link.",
  invalid:
    "This link is not valid. Use the link in your booking confirmation email.",
};

export function normalizeToken(token: string): string {
  return token.trim().toLowerCase();
}

export function isReservationExpired(
  bookingStatus: string,
  operationalStatus: string,
): boolean {
  return (
    bookingStatus === "cancelled" ||
    operationalStatus === "expired" ||
    operationalStatus === "cancelled"
  );
}
