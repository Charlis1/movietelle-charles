"use client";

import {
  DEFAULT_MINIMUM_BOOKING_HOURS,
  addHours,
  datePart,
  formatTimeLabel,
  hoursBetween,
} from "@/lib/dates";
import { cn } from "@/lib/cn";

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour).padStart(2, "0"),
  label: formatTimeLabel(`${String(hour).padStart(2, "0")}:00`),
}));

function durationOptions(
  minimumHours: number,
  selectedHours: number,
): Array<{
  value: string;
  label: string;
}> {
  const hours = new Set<number>();
  for (let h = Math.max(1, minimumHours); h <= 24; h += 1) {
    hours.add(h);
  }
  hours.add(36);
  hours.add(48);
  hours.add(72);
  if (selectedHours >= Math.max(1, minimumHours)) {
    hours.add(selectedHours);
  }
  return [...hours]
    .toSorted((a, b) => a - b)
    .map((h) => ({
      value: String(h),
      label:
        h === 24
          ? "24 hours · Full day"
          : h > 24
            ? `${h} hours · ${h % 24 === 0 ? h / 24 : Number((h / 24).toFixed(1))} days`
            : `${h} ${h === 1 ? "hour" : "hours"}`,
    }));
}

/** Hourly check-in time and duration controls for a Manila-local stay. */
export function StayTimeFields({
  idPrefix,
  checkIn,
  checkOut,
  minimumHours = DEFAULT_MINIMUM_BOOKING_HOURS,
  onChange,
  className,
}: {
  idPrefix: string;
  checkIn: string;
  checkOut: string;
  minimumHours?: number;
  onChange: (next: { checkIn: string; checkOut: string }) => void;
  className?: string;
}) {
  const startHour = checkIn.slice(11, 13) || "14";
  const duration = hoursBetween(checkIn, checkOut) || minimumHours;
  const effectiveDuration = Math.max(minimumHours, duration);
  const durations = durationOptions(minimumHours, effectiveDuration);

  return (
    <div className={cn("grid grid-cols-2 gap-2.5", className)}>
      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-start-hour`}
          className="mb-1 block text-[11px] font-medium text-mt-muted"
        >
          Check-in time
        </label>
        <select
          id={`${idPrefix}-start-hour`}
          value={startHour}
          onChange={(event) => {
            const date = datePart(checkIn);
            const nextIn = `${date}T${event.target.value}:00`;
            const nextDuration = Math.max(minimumHours, duration);
            onChange({
              checkIn: nextIn,
              checkOut: addHours(nextIn, nextDuration),
            });
          }}
          className="h-[42px] w-full cursor-pointer rounded-[10px] border border-mt-line bg-mt-surface px-2.5 text-[13.5px] font-medium text-mt-ink focus-visible:outline-2 focus-visible:outline-mt-burgundy"
        >
          {HOUR_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-duration`}
          className="mb-1 block text-[11px] font-medium text-mt-muted"
        >
          Duration
        </label>
        <select
          id={`${idPrefix}-duration`}
          value={String(Math.max(minimumHours, duration))}
          onChange={(event) => {
            onChange({
              checkIn,
              checkOut: addHours(checkIn, Number(event.target.value)),
            });
          }}
          className="h-[42px] w-full cursor-pointer rounded-[10px] border border-mt-line bg-mt-surface px-2.5 text-[13.5px] font-medium text-mt-ink focus-visible:outline-2 focus-visible:outline-mt-burgundy"
        >
          {durations.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
