import { ArrivalRitualSection } from "@/components/public/arrival-ritual-section";
import { FaqSection } from "@/components/public/faq-section";
import { GuestHostSplit } from "@/components/public/guest-host-split";
import { MovietelleHero } from "@/components/public/movietelle-hero";

export default function HomePage() {
  return (
    <>
      <MovietelleHero />
      <ArrivalRitualSection />
      <GuestHostSplit />
      <FaqSection />
    </>
  );
}
