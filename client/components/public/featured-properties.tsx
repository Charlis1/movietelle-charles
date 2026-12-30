"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { useAppData } from "@/components/providers/app-data-provider";
import { PropertyCard } from "@/components/public/property-card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicHref } from "@/hooks/use-public-href";
import { ArrowRight, BedDouble, MapPin } from "lucide-react";
import Link from "next/link";

function PropertyCardSkeleton() {
  return (
    <article
      className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-subtle"
      aria-busy="true"
      aria-label="Loading property"
    >
      <Skeleton className="h-52 w-full shrink-0 rounded-none" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold tracking-[-0.01em] text-ink">
              <Skeleton>The Courtyard Makati</Skeleton>
            </h3>
            <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-muted">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <Skeleton>Makati, Metro Manila</Skeleton>
            </p>
          </div>
          <Badge tone="primary" className="shrink-0">
            <BedDouble className="size-3" aria-hidden />
            <Skeleton>3 room types</Skeleton>
          </Badge>
        </div>
        <p className="mt-3 line-clamp-2 min-h-[3rem] text-xs leading-6 text-muted">
          <Skeleton className="block">
            Thoughtfully kept suites with flexible hourly stays and seamless
            digital check-in.
          </Skeleton>
        </p>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <Badge tone="neutral">
            <Skeleton>Fast Wi-Fi</Skeleton>
          </Badge>
          <Badge tone="neutral">
            <Skeleton>Smart lock</Skeleton>
          </Badge>
          <Badge tone="neutral">
            <Skeleton>Air conditioning</Skeleton>
          </Badge>
        </div>
        <div className="mt-auto pt-5">
          <div className="flex items-end justify-between gap-3 border-t border-line pt-4">
            <div>
              <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
                From
              </p>
              <p className="text-lg font-semibold text-ink tabular-nums">
                <Skeleton>₱1,500</Skeleton>
                <span className="text-xs font-normal text-muted"> / hour</span>
              </p>
            </div>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs font-medium text-muted">
              View property <ArrowRight className="size-3.5" aria-hidden />
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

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
            ? Array.from({ length: 3 }, (_, index) => (
                <PropertyCardSkeleton key={index} />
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
