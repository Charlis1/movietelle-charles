"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { useAppData } from "@/components/providers/app-data-provider";
import { PropertyCard } from "@/components/public/property-card";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

export function FeaturedProperties() {
  const { data, ready } = useAppData();
  const featured = data.properties.slice(0, 3);

  const startingRate = (propertyId: string) => {
    const rates = data.rooms
      .filter((room) => room.propertyId === propertyId)
      .map((room) => room.ratePerNight);
    return rates.length ? Math.min(...rates) : 0;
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
            href="/properties"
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
            : featured.map((property) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  startingRate={startingRate(property.id)}
                  roomTypeCount={
                    new Set(
                      data.rooms
                        .filter((room) => room.propertyId === property.id)
                        .map((room) => room.type),
                    ).size
                  }
                />
              ))}
        </div>
      </PublicContainer>
    </section>
  );
}
