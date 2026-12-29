import { httpGetPublicBookingConfirmation } from "@/services/repositories/public-booking-api";

export function fetchPublicBookingConfirmation(token: string) {
  return httpGetPublicBookingConfirmation(token);
}
