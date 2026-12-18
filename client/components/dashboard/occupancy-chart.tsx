"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/cn";
import { formatCompactCurrency } from "@/lib/format";
import { buildOperationsSeries } from "@/services/selectors";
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
  const today = useToday();
  const [metric, setMetric] = useState<Metric>("occupancy");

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

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-ink">Operational trend</h3>
          <p className="mt-0.5 text-xs text-muted">
            Last 14 days ·{" "}
            {metric === "occupancy" ? "room occupancy" : "collected revenue"}
          </p>
        </div>
        <div className="flex shrink-0 rounded-control bg-canvas p-0.5">
          {(["occupancy", "revenue"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setMetric(item)}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-[11px] font-medium capitalize transition-colors",
                metric === item
                  ? "bg-surface text-ink shadow-subtle"
                  : "text-muted hover:text-ink",
              )}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      {!today ? <Skeleton className="mt-4 h-55 w-full bg-canvas" /> : null}
      <div className={`mt-4 h-55 w-full min-w-0 ${today ? "" : "hidden"}`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart
            data={series}
            margin={{ top: 8, right: 6, bottom: 0, left: -14 }}
          >
            <defs>
              <linearGradient id="metricFill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--m-primary)"
                  stopOpacity={0.22}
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
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              interval={2}
              tick={{ fontSize: 10, fill: "var(--m-muted)" }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={48}
              tick={{ fontSize: 10, fill: "var(--m-muted)" }}
              tickFormatter={(value: number) =>
                metric === "occupancy"
                  ? `${value}%`
                  : formatCompactCurrency(value)
              }
            />
            <Tooltip
              contentStyle={{
                border: "1px solid var(--m-line)",
                borderRadius: 8,
                fontSize: 12,
                boxShadow: "var(--m-shadow-raised)",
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
                r: 4,
                fill: "var(--m-primary)",
                stroke: "var(--m-surface)",
                strokeWidth: 2,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
