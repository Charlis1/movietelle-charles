"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { useAppData } from "@/components/providers/app-data-provider";
import { PropertyCard } from "@/components/public/property-card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicHref } from "@/hooks/use-public-href";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

export function FeaturedProperties() {
  const { data, ready } = useAppData();
  const publicHref = usePublicHref();
  const featured = data.properties.slice(0, 3);

  const startingRate = (propertyId: string) => {
    const roomTypeRates = data.roomTypes
      .filter((rt) => rt.propertyId === propertyId && rt.baseRate > 0)
      .map((rt) => rt.baseRate);
    if (roomTypeRates.length) {
      return Math.min(...roomTypeRates);
    }
    const roomRates = data.rooms
      .filter(
        (room) =>
          room.propertyId === propertyId &&
          room.status !== "blocked" &&
          room.status !== "maintenance",
      )
      .map((room) => room.ratePerNight);
    return roomRates.length ? Math.min(...roomRates) : 0;
  };

  if (ready && featured.length === 0) return null;

  return (
    <section>
      <PublicContainer padding={false} className="py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">
              Our properties
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
              A small collection, thoughtfully kept
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
              Published properties from your portfolio—each with its own rates,
              room types, and guest policies.
            </p>
          </div>
          <Link
            href={publicHref("/properties")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            All properties <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {!ready
            ? Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-72 w-full rounded-card" />
              ))
            : featured.map((property) => {
                const typeCount = data.roomTypes.filter(
                  (rt) => rt.propertyId === property.id,
                ).length;
                return (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    startingRate={startingRate(property.id)}
                    roomTypeCount={typeCount}
                  />
                );
              })}
        </div>
      </PublicContainer>
    </section>
  );
}
