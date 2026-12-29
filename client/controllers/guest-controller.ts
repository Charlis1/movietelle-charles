import { movietelleApi } from "@/services/api";
import { uploadRegistrationIdDocument } from "@/services/repositories/id-document-upload";

export function verifyGuestBooking(
  input: Parameters<typeof movietelleApi.verifyBooking>[0],
) {
  return movietelleApi.verifyBooking(input);
}

export function fetchCheckInContext(token: string) {
  return movietelleApi.getCheckInContext(token);
}

export function uploadGuestIdDocument(token: string, file: File) {
  return uploadRegistrationIdDocument(token, file);
}

export function fetchStaffIdDocumentDownload(reservationId: string) {
  return movietelleApi.getStaffIdDocumentDownload(reservationId);
}
