"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/cn";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseIsoDate(value: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1 };
}

function formatDisplay(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return "Select date";
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const shortMonth = MONTH_NAMES[monthIdx]?.slice(0, 3) ?? m[2];
  return `${shortMonth} ${day}, ${m[1]}`;
}

export function CustomDatePicker({
  id,
  value,
  min,
  onChange,
  ariaLabel,
  className,
}: {
  id?: string;
  value: string;
  min?: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const today = useToday();
  // Dates before today are never selectable, even if the caller omits `min`.
  const effectiveMin = [min ?? "", today].toSorted().at(-1) ?? "";
  const minParts = parseIsoDate(effectiveMin);
  const initial = parseIsoDate(value) ?? minParts ?? { year: 2026, month: 11 };
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: Array<{ day: number | null; iso: string }> = [];
    for (let i = 0; i < firstDay; i += 1) {
      list.push({ day: null, iso: `empty-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      list.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d) });
    }
    return list;
  }, [viewMonth, viewYear]);

  function toggle() {
    if (!open) {
      const parsed = parseIsoDate(value) ?? minParts;
      if (parsed) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      }
      if (rootRef.current) {
        const rect = rootRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        setDropUp(spaceBelow < 320 && rect.top > spaceBelow);
      }
    }
    setOpen((prev) => !prev);
  }

  const atMinMonth =
    minParts !== null &&
    (viewYear < minParts.year ||
      (viewYear === minParts.year && viewMonth <= minParts.month));

  function prevMonth() {
    if (atMinMonth) return;
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={ariaLabel}
        onClick={toggle}
        className="flex h-[42px] w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-mt-line bg-mt-surface px-3.5 text-left text-[13.5px] font-medium text-mt-ink transition-colors hover:border-mt-ink/40 focus-visible:outline-2 focus-visible:outline-mt-burgundy"
      >
        <span className="truncate">{formatDisplay(value)}</span>
        <CalendarDays className="size-4 shrink-0 text-mt-muted" aria-hidden />
      </button>

      {open ? (
        <div
          id={panelId}
          className={cn(
            "absolute right-0 left-0 z-50 min-w-[272px] rounded-[16px] border border-mt-line bg-mt-surface p-3.5 text-mt-ink shadow-[0_18px_44px_rgba(28,23,23,0.14)]",
            dropUp ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]",
          )}
        >
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              disabled={atMinMonth}
              aria-label="Previous month"
              className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-mt-line text-mt-ink transition-colors hover:border-mt-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" aria-hidden />
            </button>
            <span className="text-[13px] font-semibold text-mt-ink">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-mt-line text-mt-ink transition-colors hover:border-mt-ink"
            >
              <ChevronRight className="size-3.5" aria-hidden />
            </button>
          </div>

          <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-medium text-mt-muted">
            {WEEKDAYS.map((day) => (
              <span key={day} className="py-1">
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              if (cell.day === null) {
                return <span key={cell.iso} className="h-8" />;
              }
              const disabled = Boolean(effectiveMin && cell.iso < effectiveMin);
              const selected = cell.iso === value;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex h-8 w-full items-center justify-center rounded-[8px] text-[12.5px] font-medium transition-colors",
                    selected
                      ? "cursor-pointer bg-mt-burgundy font-semibold text-white"
                      : disabled
                        ? "cursor-not-allowed text-mt-muted/40"
                        : "cursor-pointer text-mt-ink hover:bg-mt-rose-soft hover:text-mt-burgundy",
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
