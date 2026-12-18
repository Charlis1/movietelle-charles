"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { PublicPageHeading } from "@/components/layout/public/public-page-heading";
import { useAppData } from "@/components/providers/app-data-provider";
import { BookingSearchForm } from "@/components/public/booking-search-form";
import { RoomTypeCard } from "@/components/public/room-type-card";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useNow } from "@/hooks/use-now";
import { useToday } from "@/hooks/use-today";
import { addDays, formatDate, nightsBetween } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import {
  searchAvailability,
  validateStayDates,
} from "@/services/booking/availability";
import { configuredDepositAmount } from "@/services/booking/pricing";
import { CalendarDays, Search, SlidersHorizontal, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";

export function SearchResultsView() {
  const params = useSearchParams();
  const today = useToday();
  const { data, ready } = useAppData();
  const now = useNow();

  const checkIn = params.get("checkIn") || (today ? addDays(today, 1) : "");
  const checkOut = params.get("checkOut") || (today ? addDays(today, 3) : "");
  const propertySlug = params.get("property") ?? "";

  const validation = validateStayDates(checkIn, checkOut, today || undefined);

  const results = useMemo(() => {
    if (!ready || !validation.valid) {
      return [];
    }
    // Guest counts are not part of the customer flow. The availability helper
    // still filters by capacity, so pass the smallest valid party (1 guest).
    return searchAvailability(data, {
      checkIn,
      checkOut,
      adults: 1,
      children: 0,
      propertySlug: propertySlug || undefined,
      now,
    });
  }, [checkIn, checkOut, data, now, propertySlug, ready, validation.valid]);

  const propertyName = propertySlug
    ? data.properties.find(
        (property) =>
          property.slug === propertySlug || property.id === propertySlug,
      )?.name
    : "All properties";

  if (!ready || !today) {
    return <PageSkeleton contentClassName="h-[620px]" />;
  }

  const depositAmount = (total: number) =>
    configuredDepositAmount(total, data.settings);

  return (
    <PublicContainer>
      <PublicPageHeading
        eyebrow="Rooms"
        title="Available rooms"
        description={
          <>
            {propertyName}
            {validation.valid ? (
              <>
                {" "}
                · {formatDate(checkIn)} to {formatDate(checkOut)}
              </>
            ) : null}
          </>
        }
      />

      <div className="mt-6 rounded-card border border-line bg-surface p-4 shadow-subtle sm:p-5">
        <BookingSearchForm
          variant="inline"
          submitLabel="Search"
          initial={{
            property: propertySlug,
            checkIn,
            checkOut,
          }}
        />
      </div>

      {!validation.valid ? (
        <div className="mt-6 rounded-card border border-danger/20 bg-danger/6">
          <EmptyState
            icon={<CalendarDays className="size-4 text-danger" aria-hidden />}
            title="Check your dates"
            description={validation.message}
          />
        </div>
      ) : results.length ? (
        <div className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              <SlidersHorizontal className="size-4 text-primary" aria-hidden />
              {results.length} {results.length === 1 ? "room" : "rooms"}{" "}
              available
              <span className="font-normal text-muted">
                · {nightsBetween(checkIn, checkOut)}{" "}
                {nightsBetween(checkIn, checkOut) === 1 ? "night" : "nights"}
              </span>
            </p>
            <Badge tone="success">Instant confirmation</Badge>
          </div>
          <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {results.map(({ roomType, property, availableCount, total }) => {
              const deposit = depositAmount(total);
              return (
                <RoomTypeCard
                  key={roomType.id}
                  roomType={roomType}
                  property={property}
                  showProperty
                  availableCount={availableCount}
                  nightlyRate={roomType.baseRate}
                  total={total}
                  action={
                    <div className="flex w-full flex-col gap-1.5 sm:w-auto">
                      <Link
                        href={`/book/${roomType.id}?${new URLSearchParams({
                          checkIn,
                          checkOut,
                        }).toString()}`}
                        className={buttonStyles({
                          variant: "primary",
                          size: "sm",
                        })}
                      >
                        Reserve
                      </Link>
                      <p className="text-center text-[10px] text-muted sm:text-right">
                        or {formatCurrency(deposit)} deposit
                      </p>
                    </div>
                  }
                />
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-6 rounded-card border border-line bg-surface">
          <EmptyState
            icon={<Search className="size-4" aria-hidden />}
            title="No rooms available for these dates"
            description="Try different dates or another property. Rooms held by another booking are not shown."
            action={
              <Link href="/properties" className={buttonStyles({ size: "sm" })}>
                Browse properties
              </Link>
            }
          />
        </div>
      )}

      <p className="mt-8 flex items-center gap-1.5 text-[11px] text-muted">
        <CalendarDays className="size-3.5" aria-hidden />
        Check-out day is free for the next arrival
      </p>
    </PublicContainer>
  );
}
