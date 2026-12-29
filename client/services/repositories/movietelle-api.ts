import type {
  BookingVerificationError,
  CheckInContext,
  MovietelleApi,
  StaffReservationActionResult,
} from "@/services/contracts";
import type {
  AppData,
  CheckOutRecord,
  Registration,
  Reservation,
} from "@/types/domain";
import { readApiErrorMessage, throwApiError } from "@/lib/api-error";
import { adminApiFetch } from "@/services/repositories/admin-fetch";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

async function parseBookingError(
  response: Response,
): Promise<BookingVerificationError> {
  const body = (await response.json().catch(() => null)) as {
    error?: BookingVerificationError;
  } | null;
  if (body?.error?.code && body.error.message?.trim()) {
    return body.error;
  }
  const message = await readApiErrorMessage(
    response,
    "Unable to verify this booking link.",
  );
  return {
    code: response.status === 404 ? "invalid" : "not_found",
    message,
  };
}

function throwBookingError(error: BookingVerificationError): never {
  throw Object.assign(new Error(error.message), { code: error.code });
}

async function postStaffReservationAction(
  reservationId: string,
  action: string,
  payload?: Record<string, unknown>,
): Promise<StaffReservationActionResult> {
  const response = await adminApiFetch(
    `${API_BASE}/api/staff/reservations/${encodeURIComponent(reservationId)}/${action}`,
    {
      method: "POST",
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to update this reservation.");
  }
  return (await response.json()) as StaffReservationActionResult;
}

export const httpMovietelleApi: MovietelleApi = {
  async getCheckInContext(token) {
    const response = await fetch(
      `${API_BASE}/api/guest/check-in/${encodeURIComponent(token)}`,
    );
    if (!response.ok) {
      throwBookingError(await parseBookingError(response));
    }
    return (await response.json()) as CheckInContext;
  },

  async getBookingByToken(token) {
    const context = await this.getCheckInContext(token);
    return context.reservation;
  },

  async verifyBooking({ reference, email, propertyId }) {
    const response = await fetch(`${API_BASE}/api/guest/bookings/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference, email, propertyId }),
    });
    if (!response.ok) {
      throwBookingError(await parseBookingError(response));
    }
    return (await response.json()) as Reservation;
  },

  async submitRegistration({ token, registration }) {
    const response = await fetch(
      `${API_BASE}/api/guest/check-in/${encodeURIComponent(token)}/registration`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(registration),
      },
    );
    if (!response.ok) {
      throwBookingError(await parseBookingError(response));
    }
    return (await response.json()) as Registration;
  },

  async requestIdDocumentUpload({ token, fileName, contentType }) {
    const response = await fetch(
      `${API_BASE}/api/guest/check-in/${encodeURIComponent(token)}/id-upload`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName, contentType }),
      },
    );
    if (!response.ok) {
      throwBookingError(await parseBookingError(response));
    }
    return (await response.json()) as {
      uploadUrl: string;
      key: string;
      documentName: string;
    };
  },

  async completeCheckout({
    token,
    notes,
    inventoryConfirmed,
    hostReview,
  }: {
    token: string;
    notes: string;
    inventoryConfirmed: boolean;
    hostReview?: { rating: number; comment?: string };
  }) {
    const response = await fetch(
      `${API_BASE}/api/guest/check-in/${encodeURIComponent(token)}/checkout`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes, inventoryConfirmed, hostReview }),
      },
    );
    if (!response.ok) {
      throwBookingError(await parseBookingError(response));
    }
    return (await response.json()) as {
      reservation: Reservation;
      checkOut: CheckOutRecord;
    };
  },

  async markReservationUnderReview(reservationId) {
    return postStaffReservationAction(reservationId, "under-review");
  },

  async approveReservationIdentity(reservationId) {
    return postStaffReservationAction(reservationId, "approve");
  },

  async releaseReservationAccess(reservationId) {
    return postStaffReservationAction(reservationId, "release-access");
  },

  async rejectReservationIdentity({ reservationId, note }) {
    return postStaffReservationAction(reservationId, "reject-identity", {
      note,
    });
  },

  async confirmReservationArrival(reservationId) {
    return postStaffReservationAction(reservationId, "confirm-arrival");
  },

  async completeStaffCheckout(reservationId) {
    return postStaffReservationAction(reservationId, "checkout");
  },

  async getStaffIdDocumentDownload(reservationId) {
    const response = await adminApiFetch(
      `${API_BASE}/api/staff/reservations/${encodeURIComponent(reservationId)}/id-document`,
    );
    if (!response.ok) {
      await throwApiError(response, "Unable to open this ID document.");
    }
    return (await response.json()) as {
      downloadUrl: string;
      documentName: string;
    };
  },

  async getSnapshot() {
    const response = await adminApiFetch(`${API_BASE}/api/snapshot`);
    if (!response.ok) {
      await throwApiError(response, "Unable to load workspace data.");
    }
    return (await response.json()) as AppData;
  },
};
