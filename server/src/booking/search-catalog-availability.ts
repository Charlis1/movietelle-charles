import { hoursBetween } from "../lib/dates.js";
import type { SnapshotForAvailability } from "./availability.js";
import { isPhysicalRoomAvailable, validateStayWindow } from "./availability.js";

export type CatalogProperty = {
  id: string;
  slug: string;
  name: string;
  city: string;
  province: string;
};

export type CatalogRoomType = {
  id: string;
  propertyId: string;
  name: string;
  capacity: number;
  baseRate: number;
};

export type CatalogRoom = {
  id: string;
  propertyId: string;
  roomTypeId: string;
  status: string;
};

export type CatalogSearchInput = {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  now: string;
  locationQuery?: string;
  minimumHours?: number;
};

export type CatalogSearchHit = {
  property: CatalogProperty;
  roomType: CatalogRoomType;
  availableCount: number;
  hourlyRate: number;
  hours: number;
  total: number;
};

type CatalogData = SnapshotForAvailability & {
  properties: CatalogProperty[];
  roomTypes: CatalogRoomType[];
  rooms: CatalogRoom[];
};

function matchesLocation(property: CatalogProperty, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return true;
  }
  const haystack = [
    property.name,
    property.city,
    property.province,
    property.slug,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

export function searchCatalogAvailability(
  data: CatalogData,
  input: CatalogSearchInput,
): CatalogSearchHit[] {
  const validation = validateStayWindow(
    input.checkIn,
    input.checkOut,
    undefined,
    input.minimumHours,
  );
  if (!validation.valid) {
    return [];
  }

  const totalGuests = input.adults + input.children;
  const hours = hoursBetween(input.checkIn, input.checkOut);
  const hits: CatalogSearchHit[] = [];

  for (const roomType of data.roomTypes) {
    if (roomType.capacity < totalGuests) {
      continue;
    }
    const property = data.properties.find(
      (entry) => entry.id === roomType.propertyId,
    );
    if (!property || !matchesLocation(property, input.locationQuery ?? "")) {
      continue;
    }
    const availableRooms = (data.rooms as CatalogRoom[]).filter(
      (room) =>
        room.roomTypeId === roomType.id &&
        room.propertyId === roomType.propertyId &&
        isPhysicalRoomAvailable(
          data,
          room.id,
          input.checkIn,
          input.checkOut,
          input.now,
        ),
    );
    if (availableRooms.length === 0) {
      continue;
    }
    hits.push({
      property,
      roomType,
      availableCount: availableRooms.length,
      hourlyRate: roomType.baseRate,
      hours,
      total: roomType.baseRate * hours,
    });
  }

  return hits.toSorted(
    (a, b) => a.total - b.total || a.hourlyRate - b.hourlyRate,
  );
}
