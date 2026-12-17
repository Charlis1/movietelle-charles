"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Search, SlidersHorizontal, Users } from "lucide-react";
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
  const adults = Math.max(1, Number(params.get("adults") ?? 2) || 1);
  const children = Math.max(0, Number(params.get("children") ?? 0) || 0);
  const propertySlug = params.get("property") ?? "";

  const validation = validateStayDates(checkIn, checkOut, today || undefined);

  const results = useMemo(() => {
    if (!ready || !validation.valid) {
      return [];
    }
    return searchAvailability(data, {
      checkIn,
      checkOut,
      adults,
      children,
      propertySlug: propertySlug || undefined,
      now,
    });
  }, [
    adults,
    checkIn,
    checkOut,
    children,
    data,
    now,
    propertySlug,
    ready,
    validation.valid,
  ]);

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
        eyebrow="Availability"
        title={
          <>
            Rooms for your <span className="text-primary">dates</span>
          </>
        }
        description={
          <>
            {propertyName} ·{" "}
            {validation.valid && (
              <>
                <span className="font-semibold text-ink">
                  {formatDate(checkIn)} to {formatDate(checkOut)}
                </span>{" "}
                ·{" "}
              </>
            )}
            {adults} {adults === 1 ? "adult" : "adults"}
            {children
              ? `, ${children} ${children === 1 ? "child" : "children"}`
              : ""}
          </>
        }
      />

      <div className="mt-6">
        <BookingSearchForm
          variant="inline"
          submitLabel="Update search"
          initial={{
            property: propertySlug,
            checkIn,
            checkOut,
            adults,
            children,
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
              {results.length} room {results.length === 1 ? "type" : "types"}{" "}
              available
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="success">Instant confirmation</Badge>
              <Badge tone="neutral">
                {nightsBetween(checkIn, checkOut)} nights
              </Badge>
            </div>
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
                    <div className="flex flex-col gap-1.5">
                      <Link
                        href={`/book/${roomType.id}?${new URLSearchParams({
                          checkIn,
                          checkOut,
                          adults: String(adults),
                          children: String(children),
                        }).toString()}`}
                        className={buttonStyles({
                          variant: "primary",
                          size: "sm",
                        })}
                      >
                        Reserve
                      </Link>
                      <p className="text-right text-[10px] text-muted">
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
        <div className="relative isolate mt-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-5 z-0 rounded-[32px] bg-[radial-gradient(ellipse_at_20%_30%,rgba(210,160,159,0.42),transparent_58%),radial-gradient(ellipse_at_80%_70%,rgba(148,151,160,0.32),transparent_58%)] opacity-80 blur-2xl"
          />
          <div className="relative z-10 rounded-[18px] border border-white/55 bg-[#D2A09F]/15 [background-image:radial-gradient(ellipse_at_18%_12%,rgba(210,160,159,0.32),transparent_58%),radial-gradient(ellipse_at_86%_86%,rgba(148,151,160,0.2),transparent_58%)] text-ink shadow-[0_8px_28px_rgba(28,23,23,0.1)] backdrop-blur-2xl">
            <EmptyState
              icon={<Search className="size-4" aria-hidden />}
              title="No rooms available for these dates"
              description="Try different dates, a larger property, or fewer guests. Rooms held by another booking are not shown."
              iconClassName="rounded-full bg-white/30 text-ink/70"
              titleClassName="text-sm font-medium text-ink"
              descriptionClassName="mt-1 max-w-sm text-xs leading-5 text-ink/65"
              action={
                <Link
                  href="/properties"
                  className={buttonStyles({
                    size: "sm",
                    className:
                      "rounded-xl border border-ink/15 bg-white/10 text-ink hover:border-ink/30 hover:bg-white/35",
                  })}
                >
                  Browse properties
                </Link>
              }
            />
          </div>
        </div>
      )}

      <div className="relative isolate mt-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-4 z-0 rounded-[32px] bg-[radial-gradient(ellipse_at_18%_40%,rgba(210,160,159,0.34),transparent_58%),radial-gradient(ellipse_at_82%_60%,rgba(148,151,160,0.28),transparent_58%)] opacity-80 blur-2xl"
        />
        <div className="relative z-10 flex flex-wrap items-center gap-4 rounded-[18px] border border-white/55 bg-white/15 px-4 py-3 text-[11px] text-ink/65 shadow-[0_8px_28px_rgba(28,23,23,0.1)] backdrop-blur-2xl">
          <span className="flex items-center gap-1.5">
            <Users className="size-3.5" aria-hidden />
            Room capacity includes adults and children
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden />
            Check-out day is free for the next arrival
          </span>
        </div>
      </div>
    </PublicContainer>
  );
}
