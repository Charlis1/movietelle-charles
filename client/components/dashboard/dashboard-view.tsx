"use client";

import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { ArrivalDeparturePanel } from "@/components/dashboard/arrival-departure-panel";
import { OccupancyChart } from "@/components/dashboard/occupancy-chart";
import { OverviewCheckInQueue } from "@/components/dashboard/overview-check-in-queue";
import { OverviewEmptyState } from "@/components/dashboard/overview-empty-state";
import { OverviewSetupRibbon } from "@/components/dashboard/overview-setup-ribbon";
import { StaffOperations } from "@/components/dashboard/staff-operations";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/use-today";
import { formatDate, manilaDateOf } from "@/lib/dates";
import { formatCurrency, formatPercent } from "@/lib/format";
import { isOccupiedOn } from "@/services/selectors";
import { useMemo } from "react";

function formatShortMonthYear(isoDate: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    year: "numeric",
    timeZone: "Asia/Manila",
  }).format(new Date(`${isoDate}T12:00:00Z`));
}

function OverviewSkeleton() {
  return (
    <div
      className="flex flex-1 flex-col border-b border-line bg-surface"
      aria-busy="true"
      aria-label="Loading workspace overview"
    >
      <div className="grid flex-1 grid-cols-1 xl:grid-cols-[1.38fr_1fr]">
        <div className="border-b border-line xl:border-r xl:border-b-0">
          <div className="border-b border-line bg-canvas px-6 py-6 sm:px-7">
            <Skeleton className="h-3 w-28 rounded-control" />
            <Skeleton className="mt-3 h-7 w-44 rounded-control" />
          </div>
          <div className="divide-y divide-line">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="flex items-center justify-between gap-4 px-6 py-4 sm:px-7"
              >
                <div className="space-y-2">
                  <Skeleton className="h-4 w-40 rounded-control" />
                  <Skeleton className="h-3 w-56 rounded-control" />
                </div>
                <Skeleton className="h-5 w-20 rounded-control" />
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="border-b border-line bg-canvas px-6 py-6 sm:px-7">
            <Skeleton className="h-3 w-32 rounded-control" />
            <Skeleton className="mt-2 h-6 w-36 rounded-control" />
          </div>
          <div className="grid grid-cols-2 border-b border-line">
            <div className="border-r border-line px-6 py-5">
              <Skeleton className="h-3 w-20 rounded-control" />
              <Skeleton className="mt-3 h-8 w-20 rounded-control" />
            </div>
            <div className="px-6 py-5">
              <Skeleton className="h-3 w-24 rounded-control" />
              <Skeleton className="mt-3 h-8 w-32 rounded-control" />
            </div>
          </div>
          <div className="px-6 py-5">
            <Skeleton className="h-48 w-full rounded-control" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function DashboardView() {
  const { data, ready } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const todayValue = useToday();
  const today = todayValue || "2000-01-01";
  const dateReady = todayValue.length > 0;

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

  if (!ready || !dateReady) {
    return <OverviewSkeleton />;
  }

  // State 1: Empty workspace (0 properties)
  if (data.properties.length === 0) {
    return <OverviewEmptyState />;
  }

  const activeReservations = scoped.reservations.filter(
    (item) => !["cancelled", "expired"].includes(item.operationalStatus),
  );
  const arrivals = activeReservations.filter((item) => item.checkIn === today);
  const departures = activeReservations.filter(
    (item) => item.checkOut === today,
  );
  const occupied = activeReservations.filter((item) =>
    isOccupiedOn(item, today),
  ).length;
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

  const scopeLabel = selectedProperty
    ? selectedProperty.name
    : `${data.properties.length} ${data.properties.length === 1 ? "property" : "properties"}`;

  const monthLabel = formatShortMonthYear(today);

  // States 2 & 3: In-progress (1–3/4 with slim ribbon) or Steady live (4/4)
  return (
    <div className="flex flex-1 flex-col border-b border-line bg-surface">
      <OverviewSetupRibbon />

      <div className="grid flex-1 grid-cols-1 xl:grid-cols-[1.38fr_1fr]">
        {/* Left Column (58%): Live shift operations */}
        <div className="min-w-0 border-b border-line xl:border-r xl:border-b-0">
          {/* Live Shift Header */}
          <section className="relative border-b border-line bg-canvas px-6 py-6 sm:px-7">
            <div
              className="absolute top-0 left-0 h-0.5 w-14 bg-primary"
              aria-hidden
            />
            <p className="font-mono text-[11px] tracking-[0.06em] text-muted uppercase">
              {formatDate(today)}
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-4">
              <h1 className="font-sans text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-[28px]">
                Live{""}
                <span className="font-heading font-normal italic">shift</span>
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
                <span className="text-ink">
                  <span className="font-semibold">{arrivals.length}</span>
                  {""}
                  <span className="text-muted">
                    {arrivals.length === 1 ? "Arrival" : "Arrivals"}
                  </span>
                </span>
                <span className="text-muted/60" aria-hidden>
                  ·
                </span>
                <span className="text-ink">
                  <span className="font-semibold">{departures.length}</span>
                  {""}
                  <span className="text-muted">
                    {departures.length === 1 ? "Departure" : "Departures"}
                  </span>
                </span>
                <span className="text-muted/60" aria-hidden>
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={
                      needsReview > 0
                        ? "size-1.5 bg-danger"
                        : "size-1.5 bg-muted/40"
                    }
                    aria-hidden
                  />
                  <span
                    className={
                      needsReview > 0
                        ? "font-semibold text-danger"
                        : "font-medium text-muted"
                    }
                  >
                    {needsReview} Needs review
                  </span>
                </span>
              </div>
            </div>
          </section>

          {/* Check-in Operations Queue */}
          <div className="border-b border-line">
            <OverviewCheckInQueue />
          </div>

          {/* Arrivals & Departures */}
          <div className="border-b border-line">
            <ArrivalDeparturePanel />
          </div>

          {/* Room & Staff Readiness */}
          <StaffOperations />
        </div>

        {/* Right Column (42%): Business Pulse */}
        <aside className="min-w-0 bg-surface">
          {/* Business Pulse Header (quieter, no top accent edge) */}
          <section className="border-b border-line bg-canvas px-6 py-6 sm:px-7">
            <p className="font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
              Portfolio summary
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-heading text-xl font-normal text-ink sm:text-[22px]">
                Business pulse
              </h2>
              <p className="min-w-0 max-w-full truncate text-xs text-muted">
                {monthLabel} · {scopeLabel}
              </p>
            </div>
          </section>

          {/* 2-Column KPI Strip (wider revenue cell for 7-figure values) */}
          <dl className="grid grid-cols-1 border-b border-line bg-surface sm:grid-cols-[0.82fr_1.18fr]">
            <div className="min-w-0 border-b border-line px-6 py-5 sm:border-r sm:border-b-0 sm:px-7">
              <dt className="text-xs text-muted">Occupancy</dt>
              <dd className="mt-1.5 font-heading text-3xl font-normal tabular-nums text-ink sm:text-[34px]">
                {formatPercent(occupancy)}
              </dd>
              <p className="mt-1 text-xs tabular-nums text-muted">
                {occupied} of {scoped.rooms.length}
                {""}
                {scoped.rooms.length === 1 ? "room" : "rooms"} occupied
              </p>
            </div>

            <div className="min-w-0 px-6 py-5 sm:px-7">
              <dt className="text-xs text-muted">Month revenue</dt>
              <dd className="mt-1.5 break-words font-heading text-2xl font-normal tabular-nums text-ink sm:text-[34px]">
                {formatCurrency(revenue)}
              </dd>
              <p className="mt-1 truncate text-xs text-muted">{scopeLabel}</p>
            </div>
          </dl>

          {/* 14-day Operational Trend */}
          <div className="border-b border-line">
            <OccupancyChart />
          </div>

          {/* Recent Activity */}
          <ActivityFeed activities={scoped.activities} />
        </aside>
      </div>
    </div>
  );
}
