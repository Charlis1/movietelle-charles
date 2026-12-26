"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { useToday } from "@/hooks/use-today";
import { addDays, formatShortDate, manilaDateOf } from "@/lib/dates";
import type { Activity } from "@/types/domain";
import { Clock } from "lucide-react";

function formatActivityStamp(at: string, today: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  const isoDay = manilaDateOf(at);
  if (today && isoDay === today) {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Manila",
    }).format(date);
  }
  if (today && isoDay === addDays(today, -1)) {
    return "Yesterday";
  }
  return isoDay ? formatShortDate(isoDay) : "—";
}

export function ActivityFeed({ activities }: { activities: Activity[] }) {
  const { data } = useAppData();
  const today = useToday();

  return (
    <section aria-labelledby="recent-activity-heading">
      <div className="border-b border-line bg-mt-bg-alt/60 px-6 py-3.5 sm:px-7">
        <h3
          id="recent-activity-heading"
          className="font-heading text-lg font-normal text-ink"
        >
          Recent activity
        </h3>
      </div>

      {activities.length > 0 ? (
        <ul className="divide-y divide-line bg-surface">
          {activities.slice(0, 4).map((item) => {
            const reservation = item.reservationId
              ? data.reservations.find((r) => r.id === item.reservationId)
              : undefined;
            const property = reservation
              ? data.properties.find((p) => p.id === reservation.propertyId)
              : undefined;

            return (
              <li
                key={item.id}
                className="px-6 py-3.5 transition-colors hover:bg-mt-bg-alt/60 sm:px-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] tabular-nums text-muted">
                    {formatActivityStamp(item.at, today)}
                  </span>
                  {property ? (
                    <span className="truncate text-[11px] text-muted">
                      {property.name}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 break-words text-xs leading-5 text-ink">
                  {item.description || item.title}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center justify-center bg-surface px-6 py-9 text-center">
          <span className="flex size-8 items-center justify-center rounded-control border border-line bg-canvas text-muted">
            <Clock className="size-4" aria-hidden />
          </span>
          <p className="mt-2.5 text-sm font-medium text-ink">
            No recent activity
          </p>
          <p className="mt-1 text-xs text-muted">
            Registrations, check-ins, and payment updates will appear here.
          </p>
        </div>
      )}
    </section>
  );
}
