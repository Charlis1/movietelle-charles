"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/cn";
import dynamic from "next/dynamic";
import {
  datePart,
  formatShortDate,
  formatTimeLabel,
  normalizeStayTimestamp,
} from "@/lib/dates";
import {
  enrichReservation,
  filterReservations,
  stayHours,
  type EnrichedReservation,
} from "@/controllers/app-data-queries";
import type { RegistrationStatus } from "@/controllers/domain-types";
import { ChevronRight, ClipboardCheck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

const ReservationDetailDrawer = dynamic(
  () =>
    import("@/components/check-in/reservation-detail-drawer").then(
      (mod) => mod.ReservationDetailDrawer,
    ),
  { ssr: false },
);

type QueueBucket = "all" | "needs_review" | "pending" | "pre_registered";

function bucketForRegistration(
  status: RegistrationStatus,
): Exclude<QueueBucket, "all"> {
  if (status === "under_review") {
    return "needs_review";
  }
  if (status === "not_started" || status === "in_progress") {
    return "pending";
  }
  return "pre_registered";
}

const bucketPriority: Record<Exclude<QueueBucket, "all">, number> = {
  needs_review: 0,
  pending: 1,
  pre_registered: 2,
};

const bucketBadge: Record<
  Exclude<QueueBucket, "all">,
  { label: string; tone: BadgeTone }
> = {
  needs_review: { label: "Needs review", tone: "danger" },
  pending: { label: "Pending forms", tone: "warning" },
  pre_registered: { label: "Pre-registered", tone: "success" },
};

export function OverviewCheckInQueue() {
  const { data } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const deskHref = useHostDeskHref();
  const today = useToday();
  const [filter, setFilter] = useState<QueueBucket>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const enrichedAll = useMemo(() => {
    const reservations = filterReservations(data, {
      propertyId: selectedPropertyId,
    }).filter(
      (reservation) =>
        !["cancelled", "expired", "checked_in", "checked_out"].includes(
          reservation.operationalStatus,
        ),
    );

    const items = reservations
      .map((reservation) => enrichReservation(data, reservation))
      .filter((item): item is EnrichedReservation => item !== null);

    return items.toSorted((a, b) => {
      const pA =
        bucketPriority[bucketForRegistration(a.reservation.registrationStatus)];
      const pB =
        bucketPriority[bucketForRegistration(b.reservation.registrationStatus)];
      if (pA !== pB) {
        return pA - pB;
      }
      return a.reservation.checkIn.localeCompare(b.reservation.checkIn);
    });
  }, [data, selectedPropertyId]);

  const counts = useMemo(() => {
    let needsReview = 0;
    let pending = 0;
    let preRegistered = 0;
    for (const item of enrichedAll) {
      const bucket = bucketForRegistration(item.reservation.registrationStatus);
      if (bucket === "needs_review") needsReview += 1;
      else if (bucket === "pending") pending += 1;
      else preRegistered += 1;
    }
    return {
      all: enrichedAll.length,
      needs_review: needsReview,
      pending,
      pre_registered: preRegistered,
    };
  }, [enrichedAll]);

  const visibleRows = useMemo(() => {
    const filtered =
      filter === "all"
        ? enrichedAll
        : enrichedAll.filter(
            (item) =>
              bucketForRegistration(item.reservation.registrationStatus) ===
              filter,
          );
    return filtered.slice(0, 4);
  }, [enrichedAll, filter]);

  const tabs: Array<{ value: QueueBucket; label: string; count: number }> = [
    { value: "all", label: "All", count: counts.all },
    {
      value: "needs_review",
      label: "Needs review",
      count: counts.needs_review,
    },
    { value: "pending", label: "Pending", count: counts.pending },
    {
      value: "pre_registered",
      label: "Pre-registered",
      count: counts.pre_registered,
    },
  ];

  return (
    <section aria-labelledby="check-in-queue-heading">
      <div className="flex items-center justify-between gap-3 border-b border-line bg-mt-bg-alt/60 px-6 py-3.5 sm:px-7">
        <h2
          id="check-in-queue-heading"
          className="font-heading text-lg font-normal text-ink"
        >
          Check-in operations queue
        </h2>
        {counts.all > 0 ? (
          <Link
            href={deskHref("/admin/check-in")}
            className="text-xs font-medium text-ink transition-colors hover:text-primary hover:underline tabular-nums"
          >
            View all {counts.all}
          </Link>
        ) : null}
      </div>

      <div
        role="tablist"
        aria-label="Filter check-in queue"
        className="flex flex-wrap items-center gap-5 border-b border-line bg-canvas/50 px-6 sm:px-7"
      >
        {tabs.map((tab) => {
          const active = filter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.value)}
              className={cn(
                "-mb-px border-b-2 py-2.5 text-xs transition-colors",
                active
                  ? "border-primary font-semibold text-ink"
                  : "border-transparent font-normal text-muted hover:text-ink",
              )}
            >
              <span>{tab.label}</span>{" "}
              <span className="font-mono text-[11px] tabular-nums text-muted">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {visibleRows.length > 0 ? (
        <ul className="divide-y divide-line bg-surface">
          {visibleRows.map(({ reservation, guest, property, room }) => {
            const bucket = bucketForRegistration(
              reservation.registrationStatus,
            );
            const badge = bucketBadge[bucket];
            const hours = stayHours(reservation);
            const isTodayArrival =
              Boolean(today) && datePart(reservation.checkIn) === today;
            const timeLabel = isTodayArrival
              ? `${formatTimeLabel(normalizeStayTimestamp(reservation.checkIn).slice(11, 16))} ETA`
              : formatShortDate(reservation.checkIn);

            return (
              <li key={reservation.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(reservation.id)}
                  className="group flex w-full cursor-pointer items-center justify-between gap-4 bg-surface px-6 py-4 text-left transition-colors hover:bg-mt-bg-alt/60 focus-visible:bg-mt-bg-alt/60 sm:px-7"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {guest.fullName}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {room.name} · {property.name} · {hours}{" "}
                      {hours === 1 ? "hour" : "hours"}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 pr-1">
                    <div className="flex flex-col items-end gap-1">
                      <Badge
                        tone={badge.tone}
                        className="rounded-control px-2 py-0.5 text-[11px]"
                      >
                        {badge.label}
                      </Badge>
                      <span className="font-mono text-[11px] tabular-nums text-muted">
                        {timeLabel}
                      </span>
                    </div>
                    <ChevronRight
                      className="size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                      aria-hidden
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center justify-center bg-surface px-6 py-10 text-center">
          <span className="flex size-8 items-center justify-center rounded-control border border-line bg-canvas text-muted">
            <ClipboardCheck className="size-4" aria-hidden />
          </span>
          <p className="mt-3 text-sm font-medium text-ink">
            {filter === "all"
              ? "No arrivals in queue"
              : "No reservations match this status"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {filter === "all"
              ? "Upcoming and active reservations will appear here."
              : "Switch tabs or clear the filter to view the full queue."}
          </p>
          {filter !== "all" ? (
            <button
              type="button"
              onClick={() => setFilter("all")}
              className="mt-3 text-xs font-medium text-primary hover:underline"
            >
              Show all ({counts.all})
            </button>
          ) : null}
        </div>
      )}

      {selectedId ? (
        <ReservationDetailDrawer
          reservationId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </section>
  );
}
