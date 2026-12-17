export interface SpacesCarouselSlide {
  id: string;
  title: string;
  category: string;
  duration: string;
  description: string;
  imageUrl?: string;
}

export const STAY_MOMENTS: SpacesCarouselSlide[] = [
  {
    id: "movie-night-escape",
    title: "Movie Night Escape",
    category: "Netflix & Mood Lighting",
    duration: "4–8 hrs",
    description:
      "Stream on a large Smart TV with Netflix ready, blackout curtains, and warm recessed lighting.",
    imageUrl: "/images/movietelle/it-park-cinema-suite.jpg",
  },
  {
    id: "spontaneous-date-night",
    title: "Spontaneous Date Night",
    category: "Private Suite & Bar",
    duration: "4 hrs · Overnight",
    description:
      "Unwind in a dark walnut platform suite with bar seating, full-length mirror, and ambient under-bed glow.",
    imageUrl: "/images/movietelle/suite-bedroom.jpg",
  },
  {
    id: "flight-layover-reset",
    title: "Flight Layover Reset",
    category: "MCIA Airport Access",
    duration: "4–8 hrs · ~15–20 mins from MCIA",
    description:
      "Shower, nap, and recharge between flights without paying a full overnight hotel rate.",
    imageUrl: "/images/movietelle/exterior.jpg",
  },
  {
    id: "post-beach-rinse",
    title: "Post-Beach Rinse & Rest",
    category: "Resort Strip Basecamp",
    duration: "4 hrs · ~5 mins from resorts",
    description:
      "Wash off the salt and cool down in private AC right after Maribago island hopping or waterpark day-use.",
    imageUrl: "/images/movietelle/bathroom-bathtub.jpg",
  },
  {
    id: "barkada-hangout",
    title: "Barkada Hangout",
    category: "Bunk Lounge & Audio",
    duration: "8 hrs · Overnight",
    description:
      "Private bunk setup with speaker audio and Smart TV for group hangouts without hotel lobby friction.",
    imageUrl: "/images/movietelle/twin-bunk-room.jpg",
  },
  {
    id: "day-stay-and-chill",
    title: "Day-Stay & Chill",
    category: "Sofa Lounge & Kitchenette",
    duration: "8 hrs",
    description:
      "Spread out with a sectional sofa, dining and work counter, and mini-fridge for a full day reset.",
    imageUrl: "/images/movietelle/lobby-lounge.jpg",
  },
];
