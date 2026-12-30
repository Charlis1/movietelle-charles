"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useToday } from "@/hooks/use-today";
import {
  DEFAULT_MINIMUM_BOOKING_HOURS,
  addHours,
  datePart,
  formatTimeLabel,
  hoursBetween,
  normalizeStayTimestamp,
} from "@/lib/dates";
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

function formatShortDateOnly(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return "Select";
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const shortMonth = MONTH_NAMES[monthIdx]?.slice(0, 3) ?? m[2];
  return `${shortMonth} ${day}`;
}

export function CustomDateRangePicker({
  id,
  checkIn,
  checkOut,
  min,
  minimumHours = DEFAULT_MINIMUM_BOOKING_HOURS,
  onChange,
  ariaLabel = "Select stay dates and times",
  className,
}: {
  id?: string;
  checkIn: string;
  checkOut: string;
  min?: string;
  minimumHours?: number;
  onChange: (next: { checkIn: string; checkOut: string }) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [draftStart, setDraftStart] = useState<string | null>(null);
  const [draftEnd, setDraftEnd] = useState<string | null>(null);
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [dragAnchor, setDragAnchor] = useState<string | null>(null);

  const isDraggingRef = useRef(false);
  const dragAnchorRef = useRef<string | null>(null);
  const dragMovedRef = useRef(false);
  const hoverDateRef = useRef<string | null>(null);
  const suppressNextClickRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);

  const today = useToday();
  const effectiveMin = [min ?? "", today].toSorted().at(-1) ?? "";
  const minParts = parseIsoDate(effectiveMin);
  const startLocal = normalizeStayTimestamp(checkIn || "");
  const endLocal = normalizeStayTimestamp(checkOut || "");
  const startHour = startLocal.slice(11, 16) || "14:00";
  const duration = Math.max(
    minimumHours,
    hoursBetween(startLocal, endLocal) || minimumHours,
  );
  const initial = parseIsoDate(datePart(startLocal)) ??
    minParts ?? { year: 2026, month: 11 };
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setDraftStart(null);
        setDraftEnd(null);
        setHoverDate(null);
        setDragAnchor(null);
        isDraggingRef.current = false;
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setDraftStart(null);
        setDraftEnd(null);
        setHoverDate(null);
        setDragAnchor(null);
        isDraggingRef.current = false;
      }
    };
    const onPointerUp = () => {
      if (!isDraggingRef.current) return;
      const anchor = dragAnchorRef.current;
      const target = hoverDateRef.current;
      const moved = dragMovedRef.current;
      isDraggingRef.current = false;
      dragAnchorRef.current = null;
      dragMovedRef.current = false;
      setDragAnchor(null);

      if (moved && anchor && target && target !== anchor) {
        const start = anchor < target ? anchor : target;
        const end = anchor < target ? target : anchor;
        suppressNextClickRef.current = true;
        setDraftStart(start);
        setDraftEnd(end);
        setHoverDate(null);
      }
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
      }
      suppressResetTimerRef.current = window.setTimeout(() => {
        suppressNextClickRef.current = false;
        suppressResetTimerRef.current = null;
      }, 0);
    };
    const updatePosition = () => {
      if (!rootRef.current) return;
      const rect = rootRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setDropUp(spaceBelow < 380 && spaceAbove > spaceBelow);
      setAlignRight(rect.left + 304 > window.innerWidth - 16);
    };
    updatePosition();
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("resize", updatePosition, { passive: true });
    window.addEventListener("scroll", updatePosition, { passive: true });
    return () => {
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
        suppressResetTimerRef.current = null;
      }
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition);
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

  let previewStart = draftStart ?? "";
  let previewEnd = draftEnd ?? "";
  if (dragAnchor && hoverDate && hoverDate !== dragAnchor) {
    previewStart = dragAnchor < hoverDate ? dragAnchor : hoverDate;
    previewEnd = dragAnchor < hoverDate ? hoverDate : dragAnchor;
  } else if (draftStart && !draftEnd && hoverDate && hoverDate > draftStart) {
    previewStart = draftStart;
    previewEnd = hoverDate;
  }

  const hours = startLocal && endLocal ? hoursBetween(startLocal, endLocal) : 0;
  const previewHours =
    previewStart && previewEnd
      ? previewStart === previewEnd
        ? duration
        : Math.max(
            minimumHours,
            hoursBetween(
              `${previewStart}T${startHour}`,
              `${previewEnd}T${startHour}`,
            ),
          )
      : 0;

  function toggle() {
    if (!open) {
      const parsed = parseIsoDate(datePart(startLocal)) ?? minParts;
      if (parsed) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      }
      if (rootRef.current) {
        const rect = rootRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        setDropUp(spaceBelow < 380 && spaceAbove > spaceBelow);
        setAlignRight(rect.left + 304 > window.innerWidth - 16);
      }
      setDraftStart(null);
      setDraftEnd(null);
      setHoverDate(null);
      setDragAnchor(null);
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

  function handleDayPointerDown(
    e: React.PointerEvent<HTMLButtonElement>,
    iso: string,
    disabled: boolean,
  ) {
    if (disabled || e.pointerType !== "mouse" || e.button !== 0) return;
    if (draftStart && !draftEnd && iso > draftStart) return;
    isDraggingRef.current = true;
    dragAnchorRef.current = iso;
    dragMovedRef.current = false;
    hoverDateRef.current = iso;
    setDragAnchor(iso);
    setHoverDate(iso);
    setDraftStart(iso);
    setDraftEnd(null);
    suppressNextClickRef.current = true;
  }

  function handleDayPointerEnter(iso: string, disabled: boolean) {
    if (disabled) return;
    hoverDateRef.current = iso;
    setHoverDate(iso);
    if (
      isDraggingRef.current &&
      dragAnchorRef.current &&
      iso !== dragAnchorRef.current
    ) {
      dragMovedRef.current = true;
    }
  }

  function handleDayClick(iso: string) {
    if (effectiveMin && iso < effectiveMin) return;
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (!draftStart || (draftStart && draftEnd) || iso <= draftStart) {
      setDraftStart(iso);
      setDraftEnd(null);
      setHoverDate(iso);
      return;
    }
    setDraftEnd(iso);
    setHoverDate(null);
  }

  function applySelection(startDate: string, endDate: string | null) {
    const nextIn = `${startDate}T${startHour}`;
    const nextOut =
      endDate && endDate !== startDate
        ? `${endDate}T${startHour}`
        : addHours(nextIn, duration);
    onChange({ checkIn: nextIn, checkOut: nextOut });
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      {hours > 0 ? (
        <span className="pointer-events-none absolute -top-2.5 right-2.5 z-10 rounded-full border border-mt-line bg-mt-surface px-2 py-0.5 text-[10.5px] leading-none font-semibold text-mt-burgundy">
          {hours} {hours === 1 ? "hour" : "hours"}
        </span>
      ) : null}
      <button
        id={id}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={ariaLabel}
        onClick={toggle}
        className="flex h-[42px] w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-mt-line bg-mt-surface px-3.5 text-left text-[13.5px] font-medium text-mt-ink transition-colors hover:border-mt-ink/40 focus-visible:outline-2 focus-visible:outline-mt-burgundy"
      >
        <span className="truncate">
          {startLocal && endLocal
            ? `${formatShortDateOnly(datePart(startLocal))} ${formatTimeLabel(startLocal.slice(11, 16))} → ${formatShortDateOnly(datePart(endLocal))} ${formatTimeLabel(endLocal.slice(11, 16))}`
            : startLocal
              ? `${formatShortDateOnly(datePart(startLocal))} · ${formatTimeLabel(startLocal.slice(11, 16))}`
              : "Select stay date"}
        </span>
        <CalendarDays className="size-4 shrink-0 text-mt-muted" aria-hidden />
      </button>

      {open ? (
        <div
          id={panelId}
          onMouseLeave={() => {
            if (!isDraggingRef.current) {
              setHoverDate(null);
              hoverDateRef.current = null;
            }
          }}
          className={cn(
            "absolute z-50 max-h-[min(80dvh,420px)] w-[304px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-[16px] border border-mt-line bg-mt-surface p-4 text-mt-ink shadow-[0_20px_50px_rgba(28,23,23,0.14)] select-none",
            alignRight ? "right-0" : "left-0",
            dropUp ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]",
          )}
        >
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              disabled={atMinMonth}
              aria-label="Previous month"
              className="flex size-7 cursor-pointer items-center justify-center rounded-[8px] border border-mt-line bg-mt-bg text-mt-ink transition-colors hover:border-mt-burgundy hover:text-mt-burgundy disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" aria-hidden />
            </button>
            <span className="font-[family-name:var(--font-brand)] text-[12px] font-bold tracking-[0.1em] text-mt-ink uppercase">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="flex size-7 cursor-pointer items-center justify-center rounded-[8px] border border-mt-line bg-mt-bg text-mt-ink transition-colors hover:border-mt-burgundy hover:text-mt-burgundy"
            >
              <ChevronRight className="size-3.5" aria-hidden />
            </button>
          </div>

          <div className="mb-1.5 grid grid-cols-7 gap-[3px] text-center text-[10.5px] font-semibold text-mt-muted">
            {WEEKDAYS.map((day) => (
              <span key={day} className="pb-1.5">
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-[3px]">
            {cells.map((cell) => {
              if (cell.day === null) {
                return <span key={cell.iso} className="h-[34px]" />;
              }
              const disabled = Boolean(effectiveMin && cell.iso < effectiveMin);
              const isStart = cell.iso === previewStart;
              const isEnd = Boolean(previewEnd) && cell.iso === previewEnd;
              const isEdge = isStart || isEnd;
              const inRange =
                Boolean(previewStart && previewEnd) &&
                cell.iso > previewStart &&
                cell.iso < previewEnd;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={disabled}
                  onPointerDown={(e) =>
                    handleDayPointerDown(e, cell.iso, disabled)
                  }
                  onPointerEnter={() =>
                    handleDayPointerEnter(cell.iso, disabled)
                  }
                  onClick={() => handleDayClick(cell.iso)}
                  className={cn(
                    "flex h-[34px] w-full items-center justify-center text-[12.5px] font-medium transition-colors",
                    isEdge
                      ? "cursor-pointer rounded-[8px] bg-mt-burgundy font-semibold text-white"
                      : inRange
                        ? "cursor-pointer rounded-[4px] bg-mt-burgundy/10 font-medium text-mt-burgundy"
                        : disabled
                          ? "cursor-default rounded-[8px] text-mt-ink opacity-30"
                          : "cursor-pointer rounded-[8px] text-mt-ink hover:bg-mt-bg-alt",
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-mt-line pt-2.5 text-[11.5px] text-mt-muted">
            <span>
              {draftStart && !draftEnd
                ? "Pick end date, or Save for selected duration"
                : previewHours > 0
                  ? `${previewHours} ${previewHours === 1 ? "hour" : "hours"} · ${formatShortDateOnly(previewStart)} → ${formatShortDateOnly(previewEnd)}`
                  : "Pick or drag check-in"}
            </span>
            <button
              type="button"
              disabled={!draftStart}
              onClick={() => {
                if (draftStart) applySelection(draftStart, draftEnd);
              }}
              className="cursor-pointer rounded-full bg-mt-burgundy px-3 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
