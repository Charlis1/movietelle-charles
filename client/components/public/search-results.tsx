"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import {
  PublicActionLink,
  PublicPageHeading,
} from "@/components/layout/public/public-page-heading";
import { useAppData } from "@/components/providers/app-data-provider";
import { BookingSearchForm } from "@/components/public/booking-search-form";
import { usePublicHref } from "@/hooks/use-public-href";
import { RoomTypeCard } from "@/components/public/room-type-card";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useNow } from "@/hooks/use-now";
import { useToday } from "@/hooks/use-today";
import {
  addHours,
  formatStayWindow,
  hoursBetween,
  normalizeStayTimestamp,
} from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import {
  configuredDepositAmount,
  depositIsAvailable,
  searchAvailability,
  validateStayWindow,
} from "@/controllers/stay-pricing";
import {
  BedDouble,
  CalendarDays,
  Expand,
  Search,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";

function SearchRoomTypeSkeleton() {
  return (
    <article
      className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-subtle"
      aria-busy="true"
      aria-label="Loading available room"
    >
      <Skeleton className="h-40 w-full shrink-0 rounded-none" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold tracking-[-0.01em] text-ink">
              <Skeleton>Deluxe Queen Suite</Skeleton>
            </h3>
            <p className="mt-1 text-xs text-muted">
              <Skeleton>The Courtyard Makati · Makati</Skeleton>
            </p>
          </div>
          <Badge tone="success">
            <Skeleton>2 available</Skeleton>
          </Badge>
        </div>
        <p className="mt-3 line-clamp-2 min-h-[3rem] text-xs leading-6 text-muted">
          <Skeleton className="block">
            Quiet corner suite with blackout curtains, work desk, and smart lock
            entry.
          </Skeleton>
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-muted">
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <Users className="size-3.5" aria-hidden />
            <Skeleton>Sleeps 2</Skeleton>
          </span>
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <BedDouble className="size-3.5" aria-hidden />
            <Skeleton>1 Queen Bed</Skeleton>
          </span>
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <Expand className="size-3.5" aria-hidden />
            <Skeleton>28 m²</Skeleton>
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge tone="neutral">
            <Skeleton>Wi-Fi</Skeleton>
          </Badge>
          <Badge tone="neutral">
            <Skeleton>Smart TV</Skeleton>
          </Badge>
        </div>
        <div className="mt-auto pt-5">
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
            <div>
              <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
                Per hour
              </p>
              <p className="text-lg font-semibold text-ink tabular-nums">
                <Skeleton>₱1,500</Skeleton>
              </p>
              <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                <Skeleton>₱6,000 total stay</Skeleton>
              </p>
            </div>
            <span className="inline-flex h-8 items-center rounded-control border border-line bg-surface px-3 text-xs font-medium text-muted">
              Reserve
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function SearchResultsView() {
  const params = useSearchParams();
  const today = useToday();
  const { data, ready } = useAppData();
  const now = useNow();
  const publicHref = usePublicHref();

  const checkIn =
    normalizeStayTimestamp(params.get("checkIn") || "") ||
    (today ? `${today}T14:00` : "");
  const checkOut =
    normalizeStayTimestamp(params.get("checkOut") || "") ||
    (checkIn ? addHours(checkIn, Math.max(4, data.settings.minimumHours)) : "");
  const adults = Math.max(
    1,
    Math.floor(Number(params.get("adults") ?? 2)) || 1,
  );
  const children = Math.max(
    0,
    Math.floor(Number(params.get("children") ?? 0)) || 0,
  );
  const propertySlug = params.get("property") ?? "";

  const validation = validateStayWindow(
    checkIn,
    checkOut,
    today || undefined,
    data.settings.minimumHours,
  );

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

  const matchedProperty = propertySlug
    ? data.properties.find(
        (property) =>
          property.slug === propertySlug || property.id === propertySlug,
      )
    : undefined;
  const propertyName = propertySlug
    ? (matchedProperty?.name ?? "Selected property")
    : "All properties";

  const isLoading = !ready || !today;

  const depositAmount = (total: number) =>
    configuredDepositAmount(total, data.settings);

  return (
    <PublicContainer>
      <PublicPageHeading
        eyebrow="Availability"
        title="Rooms for your dates"
        description={
          <Skeleton loading={isLoading}>
            {isLoading ? (
              "All properties · Dec 30, 2:00 PM – 6:00 PM · 2 adults"
            ) : (
              <>
                {propertyName} ·{" "}
                {validation.valid && (
                  <>{formatStayWindow(checkIn, checkOut)} · </>
                )}
                {adults} {adults === 1 ? "adult" : "adults"}
                {children
                  ? `, ${children} ${children === 1 ? "child" : "children"}`
                  : ""}
              </>
            )}
          </Skeleton>
        }
        actions={
          <PublicActionLink
            href={publicHref("/properties")}
            label="Browse properties"
          />
        }
      />

      <div className="mt-6">
        <BookingSearchForm
          key={params.toString()}
          variant="inline"
          submitLabel="Apply filters"
          initial={{
            property: matchedProperty?.slug ?? propertySlug,
            checkIn,
            checkOut,
            adults,
            children,
          }}
        />
      </div>

      {isLoading ? (
        <div
          className="mt-8"
          aria-busy="true"
          aria-label="Loading availability"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              <SlidersHorizontal className="size-4 text-primary" aria-hidden />
              <Skeleton>4 room types available</Skeleton>
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="success">Instant confirmation</Badge>
              <Badge tone="neutral">
                <Skeleton>4 hours</Skeleton>
              </Badge>
            </div>
          </div>
          <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <SearchRoomTypeSkeleton key={index} />
            ))}
          </div>
        </div>
      ) : !validation.valid ? (
        <div className="mt-6 rounded-card border border-danger/20 bg-danger/6">
          <EmptyState
            icon={<CalendarDays className="size-4 text-danger" aria-hidden />}
            title="Check your stay times"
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
                {hoursBetween(checkIn, checkOut)} hours
                {hoursBetween(checkIn, checkOut) === 24 ? " · Full day" : ""}
              </Badge>
            </div>
          </div>
          <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {results.map(({ roomType, property, availableCount, total }) => {
              const deposit = depositAmount(total);
              const showDeposit = depositIsAvailable(total, data.settings);
              return (
                <RoomTypeCard
                  key={roomType.id}
                  roomType={roomType}
                  property={property}
                  showProperty
                  availableCount={availableCount}
                  hourlyRate={roomType.baseRate}
                  total={total}
                  action={
                    <div className="flex flex-col gap-1.5">
                      <Link
                        href={`${publicHref(`/book/${roomType.id}`)}?${new URLSearchParams(
                          {
                            checkIn,
                            checkOut,
                            adults: String(adults),
                            children: String(children),
                          },
                        ).toString()}`}
                        className={buttonStyles({
                          variant: "primary",
                          size: "sm",
                        })}
                      >
                        Reserve
                      </Link>
                      {showDeposit ? (
                        <p className="text-right text-[10px] text-muted">
                          or {formatCurrency(deposit)} deposit
                        </p>
                      ) : null}
                    </div>
                  }
                />
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-8 rounded-[14px] border border-mt-line bg-mt-surface">
          <EmptyState
            icon={<Search className="size-4 text-mt-muted" aria-hidden />}
            title="No rooms available for these times"
            description="Try a different time slot, a larger property, or fewer guests. Rooms held by another booking are not shown."
            action={
              <Link
                href={publicHref("/properties")}
                className={buttonStyles({ size: "sm" })}
              >
                Browse properties
              </Link>
            }
          />
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-4 rounded-card border border-line bg-surface/60 px-4 py-3 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">
          <Users className="size-3.5" aria-hidden />
          Room capacity includes adults and children
        </span>
        <span className="flex items-center gap-1.5">
          <CalendarDays className="size-3.5" aria-hidden />
          Hourly slots start on the hour · Choose 24 hours for a full day
        </span>
      </div>
    </PublicContainer>
  );
}
