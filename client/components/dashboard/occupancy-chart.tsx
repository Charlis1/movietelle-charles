"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/cn";
import { formatCompactCurrency } from "@/lib/format";
import { buildOperationsSeries } from "@/controllers/app-data-queries";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Metric = "occupancy" | "revenue";

export function OccupancyChart() {
  const { data } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const { isStaffOnly } = useActiveOrganizationRole();
  const today = useToday();
  const [selectedMetric, setSelectedMetric] = useState<Metric>("occupancy");
  const metric: Metric = isStaffOnly ? "occupancy" : selectedMetric;

  const scoped =
    selectedPropertyId === "all"
      ? data
      : {
          ...data,
          rooms: data.rooms.filter(
            (room) => room.propertyId === selectedPropertyId,
          ),
          reservations: data.reservations.filter(
            (reservation) => reservation.propertyId === selectedPropertyId,
          ),
          payments: data.payments.filter((payment) =>
            data.reservations.some(
              (reservation) =>
                reservation.id === payment.reservationId &&
                reservation.propertyId === selectedPropertyId,
            ),
          ),
        };
  const series = today ? buildOperationsSeries(scoped, today, 14) : [];
  const rangeLabel =
    series.length >= 2
      ? `${series[0].label}–${series[series.length - 1].label}`
      : "";

  return (
    <section aria-labelledby="operational-trend-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-mt-bg-alt/60 px-6 py-3.5 sm:px-7">
        <div className="min-w-0">
          <h3
            id="operational-trend-heading"
            className="font-heading text-lg font-normal text-ink"
          >
            Operational trend
          </h3>
          <p className="mt-0.5 text-xs tabular-nums text-muted">
            14-day{" "}
            {metric === "occupancy" ? "room occupancy" : "collected revenue"}
            {rangeLabel ? ` · ${rangeLabel}` : ""}
          </p>
        </div>
        {!isStaffOnly ? (
          <div
            role="tablist"
            aria-label="Trend metric"
            className="flex shrink-0 rounded-control border border-line bg-canvas p-0.5"
          >
            {(["occupancy", "revenue"] as const).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={metric === item}
                onClick={() => setSelectedMetric(item)}
                className={cn(
                  "rounded-control px-2.5 py-1 text-xs capitalize transition-colors",
                  metric === item
                    ? "bg-surface font-medium text-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                {item}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="bg-surface px-4 py-5 sm:px-6">
        {!today ? (
          <Skeleton className="h-48 w-full rounded-control bg-canvas" />
        ) : null}
        <div className={`h-48 w-full min-w-0 ${today ? "" : "hidden"}`}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={series}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <defs>
                <linearGradient id="metricFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--m-primary)"
                    stopOpacity={0.18}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--m-primary)"
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--m-line)"
                strokeDasharray="2 2"
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
                tick={{ fontSize: 11, fill: "var(--m-muted)" }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={metric === "revenue" ? 60 : 48}
                domain={metric === "occupancy" ? [0, 100] : [0, "auto"]}
                ticks={
                  metric === "occupancy" ? [0, 25, 50, 75, 100] : undefined
                }
                tick={{ fontSize: 11, fill: "var(--m-muted)" }}
                tickFormatter={(value: number) =>
                  metric === "occupancy"
                    ? `${value}%`
                    : formatCompactCurrency(value)
                }
              />
              <Tooltip
                contentStyle={{
                  border: "1px solid var(--m-line)",
                  borderRadius: 2,
                  fontSize: 12,
                  boxShadow: "none",
                  backgroundColor: "var(--m-surface)",
                }}
                labelStyle={{ color: "var(--m-muted)", fontSize: 11 }}
                formatter={(value) => {
                  const numeric = Number(value ?? 0);
                  return [
                    metric === "occupancy"
                      ? `${numeric}% occupied`
                      : formatCompactCurrency(numeric),
                    metric === "occupancy" ? "Occupancy" : "Revenue",
                  ];
                }}
              />
              <Area
                type="monotone"
                dataKey={metric}
                stroke="var(--m-primary)"
                strokeWidth={2}
                fill="url(#metricFill)"
                activeDot={{
                  r: 3.5,
                  fill: "var(--m-primary)",
                  stroke: "var(--m-surface)",
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
