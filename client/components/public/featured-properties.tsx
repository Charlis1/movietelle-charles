"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAppData } from "@/components/providers/app-data-provider";
import { PublicContainer } from "@/components/layout/public/public-container";
import { PropertyCard } from "@/components/public/property-card";
import { Skeleton } from "@/components/ui/skeleton";

export function FeaturedProperties() {
  const { data, ready } = useAppData();
  const featured = data.properties.slice(0, 3);

  const startingRate = (propertyId: string) => {
    const rates = data.rooms
      .filter((room) => room.propertyId === propertyId)
      .map((room) => room.ratePerNight);
    return rates.length ? Math.min(...rates) : 0;
  };

  return (
    <section>
      <PublicContainer padding={false} className="py-16">
        <div className="max-w-2xl">
          <p className="inline-flex items-center rounded-full border border-primary/15 bg-primary/[0.06] px-3 py-1 text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">
            Our properties
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl">
            A small collection,{" "}
            <span className="font-heading font-medium italic text-primary">
              thoughtfully kept
            </span>
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-muted sm:text-[15px]">
            City residences, island rooms, and a cool hillside retreat&mdash;each with its own character and a team ready to welcome you.
          </p>
          <Link
            href="/properties"
            className="group mt-5 inline-flex h-11 items-center gap-3 rounded-control border border-primary/20 bg-primary/[0.07] px-4 text-sm font-semibold text-primary shadow-subtle transition-[gap,background-color,border-color,transform] hover:gap-4 hover:border-primary/35 hover:bg-primary/12 active:translate-y-px"
          >
            All properties
            <span className="flex size-7 items-center justify-center rounded-full border border-primary/20 bg-surface/70 transition-colors duration-200 group-hover:border-primary/35 group-hover:bg-surface">
              <ArrowRight
                className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden
              />
            </span>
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
