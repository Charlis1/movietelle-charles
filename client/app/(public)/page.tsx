import { ArrivalRitualSection } from "@/components/public/arrival-ritual-section";
import { FaqSection } from "@/components/public/faq-section";
import { GuestHostSplit } from "@/components/public/guest-host-split";
import { MovietelleHero } from "@/components/public/movietelle-hero";
import { SpacesCarouselSection } from "@/components/public/spaces-carousel-section";

export default function HomePage() {
  return (
    <>
      <MovietelleHero />
      <SpacesCarouselSection />
      <ArrivalRitualSection />
      <GuestHostSplit />
      <FaqSection />
    </>
  );
}
