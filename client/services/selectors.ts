import {
  addDays,
  addHours,
  datePart,
  hoursBetween,
  hoursUntilArrival,
  manilaDateOf,
} from "@/lib/dates";
import { stayOverlaps } from "./booking/availability";
import type {
  AppData,
  Guest,
  Payment,
  Property,
  Registration,
  Reservation,
  Room,
} from "@/types/domain";

export interface EnrichedReservation {
  reservation: Reservation;
  guest: Guest;
  property: Property;
  room: Room;
  registration: Registration | undefined;
}

export function enrichReservation(
  data: AppData,
  reservation: Reservation,
): EnrichedReservation | null {
  const guest = data.guests.find((item) => item.id === reservation.guestId);
  const property = data.properties.find(
    (item) => item.id === reservation.propertyId,
  );
  const room = data.rooms.find((item) => item.id === reservation.roomId);
  if (!guest || !property || !room) {
    return null;
  }
  return {
    reservation,
    guest,
    property,
    room,
    registration: data.registrations.find(
      (item) => item.reservationId === reservation.id,
    ),
  };
}

export function filterReservations(
  data: AppData,
  options: {
    query?: string;
    status?: string;
    propertyId?: string;
    arrivalDate?: string;
  } = {},
): Reservation[] {
  const term = options.query?.trim().toLowerCase() ?? "";
  return data.reservations.filter((reservation) => {
    const guest = data.guests.find((item) => item.id === reservation.guestId);
    const property = data.properties.find(
      (item) => item.id === reservation.propertyId,
    );
    const room = data.rooms.find((item) => item.id === reservation.roomId);
    if (options.status && options.status !== "all") {
      if (options.status === "needs_attention") {
        if (
          !["in_progress", "submitted", "under_review"].includes(
            reservation.operationalStatus,
          )
        ) {
          return false;
        }
      } else if (options.status === "active") {
        if (
          !["ready_for_arrival", "checked_in"].includes(
            reservation.operationalStatus,
          )
        ) {
          return false;
        }
      } else if (reservation.operationalStatus !== options.status) {
        return false;
      }
    }
    if (
      options.propertyId &&
      options.propertyId !== "all" &&
      reservation.propertyId !== options.propertyId
    ) {
      return false;
    }
    if (
      options.arrivalDate &&
      datePart(reservation.checkIn) !== datePart(options.arrivalDate)
    ) {
      return false;
    }
    if (!term) {
      return true;
    }
    return [
      reservation.code,
      reservation.token,
      guest?.fullName ?? "",
      guest?.email ?? "",
      property?.name ?? "",
      room?.name ?? "",
    ].some((value) => value.toLowerCase().includes(term));
  });
}

export function registrationProgress(
  registration: Registration | undefined,
  status: Reservation["registrationStatus"],
): number {
  if (
    status === "approved" ||
    status === "submitted" ||
    status === "under_review"
  ) {
    return 100;
  }
  if (!registration || status === "not_started") {
    return 0;
  }
  const steps = [
    Boolean(
      registration.primaryGuest.fullName && registration.primaryGuest.email,
    ),
    registration.occupants.length > 0,
    Boolean(
      registration.identification.type &&
        registration.identification.documentName,
    ),
    Object.values(registration.agreements).every(Boolean),
  ];
  return Math.round((steps.filter(Boolean).length / steps.length) * 100);
}

export function accessEligibility(
  data: AppData,
  reservation: Reservation,
  _today?: string,
): { allowed: boolean; reasons: string[] } {
  const property = data.properties.find(
    (item) => item.id === reservation.propertyId,
  );
  if (!property) {
    return { allowed: false, reasons: ["Property details are unavailable."] };
  }
  const conditions = property.releaseConditions;
  const reasons: string[] = [];
  if (
    conditions.requireRegistrationSubmitted &&
    !["submitted", "under_review", "approved"].includes(
      reservation.registrationStatus,
    )
  ) {
    reasons.push("Guest registration must be submitted.");
  }
  if (
    conditions.requireIdentityReviewed &&
    reservation.registrationStatus !== "approved"
  ) {
    reasons.push("Identification must be reviewed by staff.");
  }
  if (
    conditions.requirePaymentCleared &&
    reservation.paymentStatus !== "paid"
  ) {
    reasons.push("Payment must be cleared.");
  }
  if (conditions.hoursBeforeArrival > 0) {
    const hours = hoursUntilArrival(reservation.checkIn, property.checkInTime);
    if (hours !== null && hours > conditions.hoursBeforeArrival) {
      reasons.push(
        `Access releases ${conditions.hoursBeforeArrival} hours before arrival.`,
      );
    }
  }
  return { allowed: reasons.length === 0, reasons };
}

/** True when any part of the hourly stay falls on the given Manila date. */
export function isOccupiedOn(reservation: Reservation, date: string): boolean {
  const lastOccupiedDate = datePart(addHours(reservation.checkOut, -1 / 60));
  return date >= datePart(reservation.checkIn) && date <= lastOccupiedDate;
}

export interface SeriesPoint {
  date: string;
  label: string;
  occupancy: number;
  revenue: number;
}

export function buildOperationsSeries(
  data: AppData,
  today: string,
  days = 14,
): SeriesPoint[] {
  const rooms = data.rooms.length || 1;
  return Array.from({ length: days }, (_, index) => {
    const date = addDays(today, index - (days - 1));
    const occupied = new Set(
      data.reservations
        .filter(
          (reservation) =>
            isOccupiedOn(reservation, date) &&
            !["cancelled", "expired"].includes(reservation.operationalStatus),
        )
        .map((reservation) => reservation.roomId),
    ).size;
    const revenue = data.payments
      .filter(
        (payment) =>
          payment.status === "paid" && manilaDateOf(payment.paidAt) === date,
      )
      .reduce((total, payment) => total + payment.amount, 0);
    return {
      date,
      label: date.slice(5).replace("-", "/"),
      occupancy: Math.round((occupied / rooms) * 100),
      revenue,
    };
  });
}

export function findConflicts(data: AppData): Array<{
  roomId: string;
  first: Reservation;
  second: Reservation;
}> {
  const conflicts: Array<{
    roomId: string;
    first: Reservation;
    second: Reservation;
  }> = [];
  const active = data.reservations.filter(
    (reservation) =>
      !["cancelled", "expired"].includes(reservation.operationalStatus),
  );
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const first = active[i];
      const second = active[j];
      if (
        first.roomId === second.roomId &&
        stayOverlaps(
          first.checkIn,
          first.checkOut,
          second.checkIn,
          second.checkOut,
        )
      ) {
        conflicts.push({ roomId: first.roomId, first, second });
      }
    }
  }
  return conflicts;
}

export function stayHours(reservation: Reservation): number {
  return hoursBetween(reservation.checkIn, reservation.checkOut);
}

export interface GuestDirectoryEntry {
  guest: Guest;
  reservations: Reservation[];
  activeCount: number;
  completedCount: number;
  totalSpend: number;
  lastStay: string | null;
  idOnFile: boolean;
  /** Set when the row comes from a paginated admin API list. */
  reservationCount?: number;
}

export function buildGuestDirectory(
  data: AppData,
  options: {
    query?: string;
    idStatus?: string;
    propertyId?: string;
  } = {},
): GuestDirectoryEntry[] {
  const term = options.query?.trim().toLowerCase() ?? "";

  return data.guests
    .map((guest) => {
      const reservations = data.reservations.filter(
        (reservation) =>
          reservation.guestId === guest.id &&
          (!options.propertyId ||
            options.propertyId === "all" ||
            reservation.propertyId === options.propertyId),
      );
      const activeCount = reservations.filter(
        (reservation) =>
          !["checked_out", "cancelled", "expired"].includes(
            reservation.operationalStatus,
          ),
      ).length;
      const completedCount = reservations.filter(
        (reservation) => reservation.operationalStatus === "checked_out",
      ).length;
      const totalSpend = reservations
        .filter(
          (reservation) =>
            !["cancelled", "expired"].includes(reservation.operationalStatus),
        )
        .reduce((total, reservation) => {
          const paid = data.payments
            .filter(
              (payment) =>
                payment.reservationId === reservation.id &&
                (payment.status === "paid" || payment.status === "partial"),
            )
            .reduce(
              (sum, payment) =>
                sum +
                Math.max(0, payment.amount - (payment.refundedAmount ?? 0)),
              0,
            );
          return total + paid;
        }, 0);
      const lastStay =
        reservations
          .map((reservation) => reservation.checkIn)
          .toSorted()
          .at(-1) ?? null;

      return {
        guest,
        reservations,
        activeCount,
        completedCount,
        totalSpend,
        lastStay,
        idOnFile: Boolean(
          guest.idType && guest.idNumber && guest.idSubmittedAt,
        ),
      };
    })
    .filter((entry) => {
      if (
        options.propertyId &&
        options.propertyId !== "all" &&
        entry.reservations.length === 0
      ) {
        return false;
      }
      if (options.idStatus === "verified" && !entry.idOnFile) {
        return false;
      }
      if (options.idStatus === "pending" && entry.idOnFile) {
        return false;
      }
      if (!term) {
        return true;
      }
      return [
        entry.guest.fullName,
        entry.guest.email,
        entry.guest.phone,
        entry.guest.city,
        entry.guest.country,
        ...entry.guest.tags,
      ].some((value) => value.toLowerCase().includes(term));
    })
    .toSorted((first, second) =>
      first.guest.fullName.localeCompare(second.guest.fullName),
    );
}

export interface PaymentLedgerEntry {
  payment: Payment;
  reservation: Reservation | undefined;
  guest: Guest | undefined;
  property: Property | undefined;
  code: string;
}

export function buildPaymentLedger(
  data: AppData,
  options: {
    query?: string;
    status?: string;
    method?: string;
    propertyId?: string;
  } = {},
): PaymentLedgerEntry[] {
  const term = options.query?.trim().toLowerCase() ?? "";

  return data.payments
    .map((payment) => {
      const reservation = data.reservations.find(
        (item) => item.id === payment.reservationId,
      );
      const guest = reservation
        ? data.guests.find((item) => item.id === reservation.guestId)
        : undefined;
      const property = reservation
        ? data.properties.find((item) => item.id === reservation.propertyId)
        : undefined;
      return {
        payment,
        reservation,
        guest,
        property,
        code: reservation?.code ?? "—",
      };
    })
    .filter((entry) => {
      if (
        options.status &&
        options.status !== "all" &&
        entry.payment.status !== options.status
      ) {
        return false;
      }
      if (
        options.method &&
        options.method !== "all" &&
        entry.payment.method !== options.method
      ) {
        return false;
      }
      if (
        options.propertyId &&
        options.propertyId !== "all" &&
        entry.reservation?.propertyId !== options.propertyId
      ) {
        return false;
      }
      if (!term) {
        return true;
      }
      return [
        entry.payment.reference,
        entry.code,
        entry.guest?.fullName ?? "",
        entry.guest?.email ?? "",
        entry.property?.name ?? "",
        entry.payment.method,
      ].some((value) => value.toLowerCase().includes(term));
    })
    .toSorted((first, second) =>
      second.payment.paidAt.localeCompare(first.payment.paidAt),
    );
}
