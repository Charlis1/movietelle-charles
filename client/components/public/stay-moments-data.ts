import type { Property } from "@/controllers/domain-types";

export interface SpacesCarouselSlide {
  id: string;
  title: string;
  category: string;
  duration: string;
  description: string;
  imageUrl?: string;
}

export function slidesFromProperties(
  properties: Property[],
): SpacesCarouselSlide[] {
  return properties.slice(0, 8).map((property) => ({
    id: property.id,
    title: property.name,
    category: [property.city, property.province].filter(Boolean).join(", "),
    duration: `Check-in ${property.checkInTime}`,
    description:
      property.description.trim() ||
      `Browse room types and availability at ${property.name}.`,
    imageUrl: property.photos[0],
  }));
}
