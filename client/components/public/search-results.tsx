"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Search, SlidersHorizontal } from "lucide-react";
import { BookingSearchForm } from "@/components/public/booking-search-form";
import { RoomTypeCard } from "@/components/public/room-type-card";
import { PublicContainer } from "@/components/layout/public/public-container";
import { PublicPageHeading } from "@/components/layout/public/public-page-heading";
import { useAppData } from "@/components/providers/app-data-provider";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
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

      <div className="mt-6">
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
        <div className="mt-6 rounded-[27px] border border-white/20 !bg-[rgba(41,35,33,0.78)] px-5 py-4 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_18px_55px_rgba(20,15,14,0.20)] backdrop-blur-2xl backdrop-saturate-150 sm:px-7">
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-4 flex size-14 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#FFB6D2] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-2xl backdrop-saturate-150">
              <Search className="size-5" aria-hidden />
            </div>
            <p className="text-[15px] font-bold !text-[#FFB6D2]">
              No rooms available for these dates
            </p>
            <p className="mt-2 max-w-sm text-[13px] leading-5 text-[#FFB6D2]/85">
              Try different dates or another property. Rooms held by another
              booking are not shown.
            </p>
            <Link
              href="/properties"
              className="mt-5 inline-flex h-[52px] min-w-[190px] items-center justify-center gap-2 rounded-[15px] border border-white/35 bg-[linear-gradient(120deg,rgba(255,182,210,0.92)_0%,rgba(255,192,203,0.82)_100%)] px-6 text-sm font-bold text-[#292321] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_10px_24px_rgba(255,182,210,0.14)] backdrop-blur-xl transition-[transform,background-color,box-shadow] hover:-translate-y-0.5 hover:bg-[linear-gradient(120deg,rgba(255,192,203,0.96)_0%,rgba(255,182,210,0.88)_100%)] hover:shadow-[0_14px_28px_rgba(255,182,210,0.20)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFC0CB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#292321]"
            >
              Browse properties
            </Link>
          </div>
        </div>
      )}

      <p className="mt-8 flex items-center gap-1.5 text-[11px] text-muted">
        <CalendarDays className="size-3.5" aria-hidden />
        Check-out day is free for the next arrival
      </p>
    </PublicContainer>
  );
}
