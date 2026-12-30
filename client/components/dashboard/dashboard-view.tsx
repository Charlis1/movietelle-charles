"use client";

import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { ArrivalDeparturePanel } from "@/components/dashboard/arrival-departure-panel";
import { OccupancyChart } from "@/components/dashboard/occupancy-chart";
import { OverviewCheckInQueue } from "@/components/dashboard/overview-check-in-queue";
import { OverviewEmptyState } from "@/components/dashboard/overview-empty-state";
import { OverviewSetupRibbon } from "@/components/dashboard/overview-setup-ribbon";
import { StaffOperations } from "@/components/dashboard/staff-operations";
import { useAppData } from "@/components/providers/app-data-provider";
import { useOrganizationScope } from "@/components/providers/organization-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { useToday } from "@/hooks/use-today";
import {
  datePart,
  formatDate,
  formatMonthYear,
  manilaDateOf,
} from "@/lib/dates";
import { formatCurrency, formatPercent } from "@/lib/format";
import { isOccupiedOn } from "@/controllers/app-data-queries";
import { useMemo } from "react";

function OccupancyChartFallback() {
  return (
    <div className="space-y-3 px-6 py-5 sm:px-7">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-heading text-lg font-normal text-ink">
          Operational trend
        </h3>
        <span className="text-xs text-muted">
          <Skeleton>Occupancy · Revenue</Skeleton>
        </span>
      </div>
      <Skeleton className="h-44 w-full rounded-control" />
    </div>
  );
}

function ActivityFeedFallback() {
  return (
    <div className="px-6 py-5 sm:px-7">
      <h3 className="mb-3 font-heading text-lg font-normal text-ink">
        Recent activity
      </h3>
      <div className="divide-y divide-line">
        {[0, 1, 2].map((row) => (
          <div key={row} className="space-y-1 py-2.5 first:pt-0 last:pb-0">
            <p className="text-xs font-medium">
              <Skeleton>Reservation status updated</Skeleton>
            </p>
            <p className="text-[11px]">
              <Skeleton>Just now · Front desk</Skeleton>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardView() {
  const { data, ready } = useAppData();
  const { hostSlug } = useOrganizationScope();
  const { selectedPropertyId } = usePropertyFilter();
  const todayValue = useToday();
  const { isStaffOnly } = useActiveOrganizationRole();
  const today = todayValue || "2026-01-15";
  const isLoading = !ready || !hostSlug || todayValue.length === 0;

  const scoped = useMemo(() => {
    const reservations = data.reservations.filter(
      (reservation) =>
        selectedPropertyId === "all" ||
        reservation.propertyId === selectedPropertyId,
    );
    const ids = new Set(reservations.map((reservation) => reservation.id));
    return {
      reservations,
      rooms: data.rooms.filter(
        (room) =>
          selectedPropertyId === "all" ||
          room.propertyId === selectedPropertyId,
      ),
      payments: data.payments.filter((payment) =>
        ids.has(payment.reservationId),
      ),
      activities: data.activities,
    };
  }, [data, selectedPropertyId]);

  if (!isLoading && data.properties.length === 0) {
    return <OverviewEmptyState />;
  }

  const activeReservations = scoped.reservations.filter(
    (item) => !["cancelled", "expired"].includes(item.operationalStatus),
  );
  const arrivals = activeReservations.filter(
    (item) => datePart(item.checkIn) === today,
  );
  const departures = activeReservations.filter(
    (item) => datePart(item.checkOut) === today,
  );
  const occupied = new Set(
    activeReservations
      .filter((item) => isOccupiedOn(item, today))
      .map((item) => item.roomId),
  ).size;
  const occupancy = scoped.rooms.length
    ? Math.round((occupied / scoped.rooms.length) * 100)
    : 0;
  const month = today.slice(0, 7);
  const revenue = scoped.payments
    .filter(
      (payment) =>
        payment.status === "paid" &&
        manilaDateOf(payment.paidAt).startsWith(month),
    )
    .reduce((total, payment) => total + payment.amount, 0);
  const needsReview = activeReservations.filter(
    (item) => item.registrationStatus === "under_review",
  ).length;

  const selectedProperty =
    selectedPropertyId === "all"
      ? null
      : data.properties.find((property) => property.id === selectedPropertyId);

  const scopeLabel = isLoading
    ? "3 properties"
    : selectedProperty
      ? selectedProperty.name
      : `${data.properties.length} ${data.properties.length === 1 ? "property" : "properties"}`;

  const monthLabel = formatMonthYear(today);

  return (
    <div
      className="flex flex-1 flex-col border-b border-line bg-surface"
      aria-busy={isLoading || undefined}
      aria-label={isLoading ? "Loading workspace overview" : undefined}
    >
      {!isLoading ? <OverviewSetupRibbon /> : null}

      <div className="grid flex-1 grid-cols-1 xl:grid-cols-[1.38fr_1fr]">
        <div className="min-w-0 border-b border-line xl:border-r xl:border-b-0">
          <section className="border-b border-line bg-canvas px-6 py-6 sm:px-7">
            <p className="font-mono text-[11px] tracking-[0.06em] text-muted uppercase">
              <Skeleton loading={isLoading}>{formatDate(today)}</Skeleton>
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-4">
              <h1 className="font-sans text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-[28px]">
                Live{" "}
                <span className="font-heading font-normal italic">shift</span>
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
                <span className="text-ink">
                  <Skeleton loading={isLoading}>
                    <span className="font-semibold">
                      {isLoading ? 4 : arrivals.length}
                    </span>
                  </Skeleton>{" "}
                  <span className="text-muted">
                    {arrivals.length === 1 && !isLoading
                      ? "Arrival"
                      : "Arrivals"}
                  </span>
                </span>
                <span className="text-muted/60" aria-hidden>
                  ·
                </span>
                <span className="text-ink">
                  <Skeleton loading={isLoading}>
                    <span className="font-semibold">
                      {isLoading ? 2 : departures.length}
                    </span>
                  </Skeleton>{" "}
                  <span className="text-muted">
                    {departures.length === 1 && !isLoading
                      ? "Departure"
                      : "Departures"}
                  </span>
                </span>
                <span className="text-muted/60" aria-hidden>
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={
                      !isLoading && needsReview > 0
                        ? "size-1.5 bg-danger"
                        : "size-1.5 bg-muted/40"
                    }
                    aria-hidden
                  />
                  <span
                    className={
                      !isLoading && needsReview > 0
                        ? "font-semibold text-danger"
                        : "font-medium text-muted"
                    }
                  >
                    <Skeleton loading={isLoading}>
                      {isLoading ? 1 : needsReview}
                    </Skeleton>{" "}
                    Needs review
                  </span>
                </span>
              </div>
            </div>
          </section>

          <div className="border-b border-line">
            {isLoading ? (
              <div className="px-6 py-5 sm:px-7">
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h2 className="font-heading text-lg font-normal text-ink">
                    Check-in operations queue
                  </h2>
                  <span className="text-xs text-muted">
                    <Skeleton>View all 5</Skeleton>
                  </span>
                </div>
                <div className="divide-y divide-line">
                  {[0, 1, 2].map((row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-medium leading-snug">
                          <Skeleton>Guest Check-in Queue</Skeleton>
                        </p>
                        <p className="text-xs leading-snug">
                          <Skeleton>
                            RES-2026-0001 · Suite 101 · ID pending
                          </Skeleton>
                        </p>
                      </div>
                      <span className="text-xs font-medium">
                        <Skeleton>Needs review</Skeleton>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <OverviewCheckInQueue />
            )}
          </div>

          <div className="border-b border-line">
            {isLoading ? (
              <div className="px-6 py-5 sm:px-7">
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h2 className="font-heading text-lg font-normal text-ink">
                    Arrivals &amp; departures
                  </h2>
                </div>
                <div className="divide-y divide-line">
                  {[0, 1].map((row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-medium leading-snug">
                          <Skeleton>Arrival & Departure</Skeleton>
                        </p>
                        <p className="text-xs leading-snug">
                          <Skeleton>Deluxe Suite · Check-in 2:00 PM</Skeleton>
                        </p>
                      </div>
                      <span className="text-xs font-medium">
                        <Skeleton>Confirmed</Skeleton>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <ArrivalDeparturePanel />
            )}
          </div>

          {isLoading ? null : <StaffOperations />}
        </div>

        <aside className="min-w-0 bg-surface">
          <section className="border-b border-line bg-canvas px-6 py-6 sm:px-7">
            <p className="font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
              Portfolio summary
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-heading text-xl font-normal text-ink sm:text-[22px]">
                Business pulse
              </h2>
              <p className="min-w-0 max-w-full truncate text-xs text-muted">
                <Skeleton loading={isLoading}>
                  {monthLabel} · {scopeLabel}
                </Skeleton>
              </p>
            </div>
          </section>

          <dl
            className={
              isStaffOnly
                ? "grid grid-cols-1 border-b border-line bg-surface"
                : "grid grid-cols-1 border-b border-line bg-surface sm:grid-cols-[0.82fr_1.18fr]"
            }
          >
            <div
              className={
                isStaffOnly
                  ? "min-w-0 px-6 py-5 sm:px-7"
                  : "min-w-0 border-b border-line px-6 py-5 sm:border-r sm:border-b-0 sm:px-7"
              }
            >
              <dt className="text-xs text-muted">Occupancy</dt>
              <dd className="mt-1.5 font-heading text-3xl font-normal tabular-nums text-ink sm:text-[34px]">
                <Skeleton loading={isLoading}>
                  {formatPercent(isLoading ? 72 : occupancy)}
                </Skeleton>
              </dd>
              <p className="mt-1 text-xs tabular-nums text-muted">
                <Skeleton loading={isLoading}>
                  {isLoading ? 6 : occupied} of{" "}
                  {isLoading ? 8 : scoped.rooms.length}{" "}
                  {scoped.rooms.length === 1 && !isLoading ? "room" : "rooms"}{" "}
                  occupied
                </Skeleton>
              </p>
            </div>

            {!isStaffOnly ? (
              <div className="min-w-0 px-6 py-5 sm:px-7">
                <dt className="text-xs text-muted">Month revenue</dt>
                <dd className="mt-1.5 break-words font-heading text-2xl font-normal tabular-nums text-ink sm:text-[34px]">
                  <Skeleton loading={isLoading}>
                    {formatCurrency(isLoading ? 124500 : revenue)}
                  </Skeleton>
                </dd>
                <p className="mt-1 truncate text-xs text-muted">
                  <Skeleton loading={isLoading}>{scopeLabel}</Skeleton>
                </p>
              </div>
            ) : null}
          </dl>

          <div className="border-b border-line">
            {isLoading ? <OccupancyChartFallback /> : <OccupancyChart />}
          </div>

          {isLoading ? (
            <ActivityFeedFallback />
          ) : (
            <ActivityFeed activities={scoped.activities} />
          )}
        </aside>
      </div>
    </div>
  );
}
