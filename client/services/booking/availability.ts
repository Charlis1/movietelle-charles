import {
  DEFAULT_MINIMUM_BOOKING_HOURS,
  MAX_BOOKING_HOURS,
  datePart,
  hoursBetween,
  isLocalDateTime,
  normalizeStayTimestamp,
} from "@/lib/dates";
import type {
  AppData,
  BookingHold,
  Property,
  Reservation,
  Room,
  RoomType,
} from "@/types/domain";

export interface AvailabilityQuery {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  propertySlug?: string;
  now?: string;
}

export interface AvailableRoomType {
  roomType: RoomType;
  property: Property;
  availableRooms: Room[];
  availableCount: number;
  hourlyRate: number;
  hours: number;
  total: number;
}

export interface StayValidation {
  valid: boolean;
  message?: string;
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

export function roomBlockWindow(block: { from: string; to: string }): {
  checkIn: string;
  checkOut: string;
} {
  return {
    checkIn: `${datePart(block.from)}T00:00`,
    checkOut: `${datePart(block.to)}T00:00`,
  };
}

export function validateStayWindow(
  checkIn: string,
  checkOut: string,
  today?: string,
  minimumHours: number = DEFAULT_MINIMUM_BOOKING_HOURS,
): StayValidation {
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
  if (today && datePart(checkIn) < datePart(today)) {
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

export function isReservationBlocking(reservation: Reservation): boolean {
  return !["cancelled", "expired"].includes(reservation.operationalStatus);
}

export function isPhysicalRoomAvailable(
  data: AppData,
  roomId: string,
  checkIn: string,
  checkOut: string,
  now: string,
  ignoreHoldId?: string,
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

export function availableRoomsForType(
  data: AppData,
  roomType: RoomType,
  query: AvailabilityQuery,
): Room[] {
  const now = query.now ?? new Date().toISOString();
  return data.rooms.filter(
    (room) =>
      room.roomTypeId === roomType.id &&
      room.propertyId === roomType.propertyId &&
      isPhysicalRoomAvailable(
        data,
        room.id,
        query.checkIn,
        query.checkOut,
        now,
      ),
  );
}

export function searchAvailability(
  data: AppData,
  query: AvailabilityQuery,
): AvailableRoomType[] {
  const totalGuests = query.adults + query.children;
  const property = query.propertySlug
    ? data.properties.find(
        (item) =>
          item.slug === query.propertySlug || item.id === query.propertySlug,
      )
    : undefined;
  return data.roomTypes
    .filter(
      (roomType) =>
        roomType.capacity >= totalGuests &&
        (!property || roomType.propertyId === property.id),
    )
    .map((roomType) => {
      const propertyForType = data.properties.find(
        (item) => item.id === roomType.propertyId,
      );
      const availableRooms = availableRoomsForType(data, roomType, query);
      const hours = hoursBetween(query.checkIn, query.checkOut);
      return {
        roomType,
        property: propertyForType as Property,
        availableRooms,
        availableCount: availableRooms.length,
        hourlyRate: roomType.baseRate,
        hours,
        total: roomType.baseRate * hours,
      };
    })
    .filter((entry) => entry.property && entry.availableCount > 0);
}

export function findAvailableRoomForType(
  data: AppData,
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
