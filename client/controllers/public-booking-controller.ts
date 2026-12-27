import { httpGetPublicBookingConfirmation } from "@/services/http/public-booking-api";

export function fetchPublicBookingConfirmation(token: string) {
  return httpGetPublicBookingConfirmation(token);
}
