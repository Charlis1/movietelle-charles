import {
  DEFAULT_MINIMUM_BOOKING_HOURS,
  MAX_BOOKING_HOURS,
  hoursBetween,
  isLocalDateTime,
  normalizeStayTimestamp,
} from "../lib/dates.js";

interface BookingHold {
  id: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  status: string;
  expiresAt: string;
}

interface Reservation {
  id: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  operationalStatus: string;
}

interface Room {
  id: string;
  roomTypeId: string;
  status: string;
}

interface RoomBlock {
  roomId: string;
  from: string;
  to: string;
}

export interface SnapshotForAvailability {
  rooms: Room[];
  reservations: Reservation[];
  bookingHolds: BookingHold[];
  roomBlocks: RoomBlock[];
}

export function stayOverlaps(
  firstCheckIn: string,
  firstCheckOut: string,
  secondCheckIn: string,
  secondCheckOut: string,
): boolean {
  const aStart = normalizeStayTimestamp(firstCheckIn);
  const aEnd = normalizeStayTimestamp(firstCheckOut);
  const bStart = normalizeStayTimestamp(secondCheckIn);
  const bEnd = normalizeStayTimestamp(secondCheckOut);
  return aStart < bEnd && bStart < aEnd;
}

/** A date-based room block covers the whole calendar day in Manila time. */
export function roomBlockWindow(block: RoomBlock): {
  checkIn: string;
  checkOut: string;
} {
  return {
    checkIn: `${block.from}T00:00`,
    checkOut: `${block.to}T00:00`,
  };
}

export function validateStayWindow(
  checkIn: string,
  checkOut: string,
  today?: string,
  minimumHours: number = DEFAULT_MINIMUM_BOOKING_HOURS,
): { valid: boolean; message?: string } {
  if (!checkIn || !checkOut) {
    return {
      valid: false,
      message: "Choose both check-in and check-out times.",
    };
  }
  if (!isLocalDateTime(checkIn) || !isLocalDateTime(checkOut)) {
    return {
      valid: false,
      message: "Please enter valid check-in and check-out times.",
    };
  }
  if (checkOut <= checkIn) {
    return { valid: false, message: "Check-out must be after check-in." };
  }
  if (today && checkIn.slice(0, 10) < today) {
    return { valid: false, message: "Check-in cannot be in the past." };
  }
  const hours = hoursBetween(checkIn, checkOut);
  if (hours < minimumHours) {
    return {
      valid: false,
      message: `Bookings require at least ${minimumHours} hours.`,
    };
  }
  if (hours > MAX_BOOKING_HOURS) {
    return {
      valid: false,
      message: "Stays longer than 30 days need a direct enquiry.",
    };
  }
  return { valid: true };
}

export function isHoldActive(hold: BookingHold, now: string): boolean {
  return hold.status === "active" && hold.expiresAt > now;
}

function isReservationBlocking(reservation: Reservation): boolean {
  return !["cancelled", "expired"].includes(reservation.operationalStatus);
}

export function isPhysicalRoomAvailable(
  data: SnapshotForAvailability,
  roomId: string,
  checkIn: string,
  checkOut: string,
  now: string,
  ignoreHoldId?: string,
  ignoreReservationId?: string,
): boolean {
  const room = data.rooms.find((item) => item.id === roomId);
  if (!room || room.status === "blocked" || room.status === "maintenance") {
    return false;
  }
  const blockedByDates = (data.roomBlocks ?? []).some((block) => {
    if (block.roomId !== roomId) return false;
    const window = roomBlockWindow(block);
    return stayOverlaps(checkIn, checkOut, window.checkIn, window.checkOut);
  });
  if (blockedByDates) {
    return false;
  }
  const reserved = data.reservations.some(
    (reservation) =>
      reservation.id !== ignoreReservationId &&
      reservation.roomId === roomId &&
      isReservationBlocking(reservation) &&
      stayOverlaps(
        checkIn,
        checkOut,
        reservation.checkIn,
        reservation.checkOut,
      ),
  );
  if (reserved) {
    return false;
  }
  return !data.bookingHolds.some(
    (hold) =>
      hold.id !== ignoreHoldId &&
      hold.roomId === roomId &&
      isHoldActive(hold, now) &&
      stayOverlaps(checkIn, checkOut, hold.checkIn, hold.checkOut),
  );
}

export function findAvailableRoomForType(
  data: SnapshotForAvailability,
  roomTypeId: string,
  checkIn: string,
  checkOut: string,
  now: string,
  ignoreHoldId?: string,
): Room | undefined {
  return data.rooms.find(
    (room) =>
      room.roomTypeId === roomTypeId &&
      isPhysicalRoomAvailable(
        data,
        room.id,
        checkIn,
        checkOut,
        now,
        ignoreHoldId,
      ),
  );
}
