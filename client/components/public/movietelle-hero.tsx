"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppData } from "@/components/providers/app-data-provider";
import { MobileSearchSheet } from "@/components/layout/public/mobile-search-sheet";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/cn";
import {
  DEFAULT_MINIMUM_BOOKING_HOURS,
  addHours,
  formatTimeLabel,
} from "@/lib/dates";

const HERO_SUITES = [
  {
    id: "cinema-suite",
    label: "Signature Cinema Suite · Cebu IT Park",
    image: "/images/movietelle/it-park-cinema-suite.jpg",
  },
  {
    id: "main-suite",
    label: "Main Suite · Maribago, Mactan",
    image: "/images/movietelle/suite-bedroom.jpg",
  },
  {
    id: "bunk-loft",
    label: "Bunk Loft · Lapu-Lapu",
    image: "/images/movietelle/lapu-lapu-bunk-loft.jpg",
  },
  {
    id: "soaking-bath",
    label: "Private Soaking Bath · Cebu City",
    image: "/images/movietelle/bathroom-bathtub.jpg",
  },
] as const;

function fmtShortDate(d: Date) {
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function toYmd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local-midnight Date for a YYYY-MM-DD calendar date. */
function parseYmd(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function sameDay(a: Date | null, b: Date | null) {
  return (
    Boolean(a && b) &&
    a!.getFullYear() === b!.getFullYear() &&
    a!.getMonth() === b!.getMonth() &&
    a!.getDate() === b!.getDate()
  );
}

export function MovietelleHero() {
  const router = useRouter();
  const { data } = useAppData();

  const [activeSlide, setActiveSlide] = useState(0);
  const [isFading, setIsFading] = useState(false);
  const [thumbsHovered, setThumbsHovered] = useState(false);

  const today = useToday();
  const [propertyId, setPropertyId] = useState("all");
  const [whereQuery, setWhereQuery] = useState("");
  // Null until the user picks dates; the effective values default check-in
  // to today 2:00 PM and the stay to the workspace minimum hours.
  const [checkin, setCheckin] = useState<Date | null>(null);
  const [checkout, setCheckout] = useState<Date | null>(null);
  const [startHour, setStartHour] = useState(14);
  const minimumHours =
    data.settings.minimumHours || DEFAULT_MINIMUM_BOOKING_HOURS;
  const [durationHours, setDurationHours] = useState(minimumHours);
  const todayDate = useMemo(() => parseYmd(today), [today]);
  const effectiveCheckin = checkin ?? todayDate;
  const duration = Math.max(minimumHours, durationHours);
  const effectiveCheckout = useMemo(() => {
    if (checkout) return checkout;
    if (!effectiveCheckin) return null;
    return parseYmd(
      addHours(
        `${toYmd(effectiveCheckin)}T${String(startHour).padStart(2, "0")}:00`,
        duration,
      ).slice(0, 10),
    );
  }, [checkout, effectiveCheckin, startHour, duration]);
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11);
  const [draftStart, setDraftStart] = useState<Date | null>(null);
  const [draftEnd, setDraftEnd] = useState<Date | null>(null);
  const [dragAnchor, setDragAnchor] = useState<Date | null>(null);
  const [hoverDate, setHoverDate] = useState<Date | null>(null);
  const isDraggingRef = useRef(false);
  const dragAnchorRef = useRef<Date | null>(null);
  const dragMovedRef = useRef(false);
  const hoverDateRef = useRef<Date | null>(null);
  const suppressNextClickRef = useRef(false);
  const [adults, setAdults] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);

  const [openField, setOpenField] = useState<
    "where" | "checkin" | "guests" | null
  >(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const dockRef = useRef<HTMLFormElement>(null);
  const fadeTimerRef = useRef<number | null>(null);

  function goToSlide(nextIdx: number) {
    const normalized = (nextIdx + HERO_SUITES.length) % HERO_SUITES.length;
    if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    setIsFading(true);
    fadeTimerRef.current = window.setTimeout(() => {
      setActiveSlide(normalized);
      setIsFading(false);
    }, 170);
  }

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;
    const id = window.setInterval(() => {
      if (!thumbsHovered) {
        setActiveSlide((prev) => (prev + 1) % HERO_SUITES.length);
      }
    }, 6000);
    return () => window.clearInterval(id);
  }, [thumbsHovered]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!openField) return;
    const onOutside = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpenField(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenField(null);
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
      setHoverDate(null);

      if (moved && anchor && target && !sameDay(anchor, target)) {
        const start = anchor < target ? anchor : target;
        const end = anchor < target ? target : anchor;
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
        setDraftStart(start);
        setDraftEnd(end);
      }
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [openField]);

  const current = HERO_SUITES[activeSlide] ?? HERO_SUITES[0];
  const selectedProperty = data.properties.find(
    (p) => p.slug === propertyId || p.id === propertyId,
  );
  const filteredProperties = useMemo(() => {
    const q = whereQuery.trim().toLowerCase();
    if (!q) return data.properties;
    return data.properties.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q),
    );
  }, [data.properties, whereQuery]);
  const totalGuests = adults + childrenCount;
  const hours = effectiveCheckin ? duration : 0;

  const previewStart =
    dragAnchor && hoverDate && !sameDay(dragAnchor, hoverDate)
      ? dragAnchor < hoverDate
        ? dragAnchor
        : hoverDate
      : draftStart;
  const previewEnd =
    dragAnchor && hoverDate && !sameDay(dragAnchor, hoverDate)
      ? dragAnchor < hoverDate
        ? hoverDate
        : dragAnchor
      : draftStart && !draftEnd && hoverDate && hoverDate > draftStart
        ? hoverDate
        : draftEnd;

  const previewHours =
    previewStart && previewEnd
      ? previewStart.getTime() === previewEnd.getTime()
        ? duration
        : Math.max(
            minimumHours,
            Math.round(
              (previewEnd.getTime() - previewStart.getTime()) / 86_400_000,
            ) * 24,
          )
      : 0;

  const calendarCells = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const startDay = first.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const minDate = todayDate ?? new Date(2026, 11, 22);
    const blanks = Array.from({ length: startDay }, (_, i) => i);
    const days = Array.from({ length: daysInMonth }, (_, i) => {
      const dayNum = i + 1;
      const cur = new Date(calYear, calMonth, dayNum);
      return {
        dayNum,
        date: cur,
        disabled: cur < minDate,
        isEdge: sameDay(cur, previewStart) || sameDay(cur, previewEnd),
        inRange:
          Boolean(previewStart && previewEnd) &&
          cur > previewStart! &&
          cur < previewEnd!,
      };
    });
    return {
      monthLabel: first.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
      blanks,
      days,
    };
  }, [calYear, calMonth, previewStart, previewEnd, todayDate]);

  const atMinMonth =
    todayDate !== null &&
    (calYear < todayDate.getFullYear() ||
      (calYear === todayDate.getFullYear() &&
        calMonth <= todayDate.getMonth()));

  function openDatesCalendar() {
    setOpenField((f) => {
      if (f === "checkin") return null;
      setDraftStart(null);
      setDraftEnd(null);
      setHoverDate(null);
      setDragAnchor(null);
      if (effectiveCheckin) {
        setCalYear(effectiveCheckin.getFullYear());
        setCalMonth(effectiveCheckin.getMonth());
      }
      return "checkin";
    });
  }

  function handleDayPointerDown(
    e: React.PointerEvent<HTMLButtonElement>,
    picked: Date,
    disabled: boolean,
  ) {
    if (disabled || e.button !== 0) return;
    isDraggingRef.current = true;
    dragAnchorRef.current = picked;
    dragMovedRef.current = false;
    hoverDateRef.current = picked;
    setDragAnchor(picked);
    setHoverDate(picked);
  }

  function handleDayPointerEnter(picked: Date, disabled: boolean) {
    if (disabled) return;
    hoverDateRef.current = picked;
    setHoverDate(picked);
    if (
      isDraggingRef.current &&
      dragAnchorRef.current &&
      !sameDay(picked, dragAnchorRef.current)
    ) {
      dragMovedRef.current = true;
    }
  }

  function handleDayPick(picked: Date) {
    if (todayDate && picked < todayDate) return;
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (!draftStart || (draftStart && draftEnd) || picked <= draftStart) {
      setDraftStart(picked);
      setDraftEnd(null);
    } else {
      setDraftEnd(picked);
    }
  }

  function handlePrevMonth() {
    if (atMinMonth) return;
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setOpenField(null);
    const params = new URLSearchParams();
    if (effectiveCheckin) {
      const checkIn = `${toYmd(effectiveCheckin)}T${String(startHour).padStart(2, "0")}:00`;
      params.set("checkIn", checkIn);
      params.set("checkOut", addHours(checkIn, duration));
    }
    params.set("adults", String(adults));
    params.set("children", String(childrenCount));

    const trimmedWhere = whereQuery.trim();
    if (propertyId !== "all") {
      params.set("property", selectedProperty?.slug ?? propertyId);
      router.push(`/search?${params.toString()}`);
      return;
    }
    if (trimmedWhere) {
      if (filteredProperties.length === 1) {
        params.set("property", filteredProperties[0].slug);
        router.push(`/search?${params.toString()}`);
        return;
      }
      params.set("q", trimmedWhere);
      router.push(`/explore/search?${params.toString()}`);
      return;
    }
    router.push(`/search?${params.toString()}`);
  }

  const guestsLabel =
    childrenCount > 0
      ? `${adults} ${adults === 1 ? "adult" : "adults"}, ${childrenCount} ${childrenCount === 1 ? "child" : "children"}`
      : `${adults} ${adults === 1 ? "adult" : "adults"}`;

  return (
    <section className="hero-cinema">
      <div className="hero-bg-clip">
        <Image
          id="heroBgPhoto"
          className={cn("hero-bg-photo", isFading && "is-fading")}
          src={current.image}
          alt={current.label}
          fill
          priority
          sizes="100vw"
        />
        <div className="hero-scrim" aria-hidden="true" />
      </div>

      <div className="pub-container hero-inner">
        <div className="hero-headline-block">
          <h1 className="hero-h1">
            <span className="hero-h1-sans">Stays in Cebu &amp; Mactan,</span>
            <span className="hero-h1-serif">booked direct.</span>
          </h1>
          <p className="hero-sub">
            Apartments and suites with keyless arrival.
          </p>
        </div>

        <div className="hero-thumbs-block">
          <div
            id="heroLocationCaption"
            className={cn("hero-thumb-caption", isFading && "is-fading")}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--mt-rose)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <span id="heroLocText">{current.label}</span>
          </div>

          <div
            id="heroThumbs"
            className="hero-thumbs"
            aria-label="Featured suites"
          >
            {HERO_SUITES.map((suite, idx) => {
              const active = idx === activeSlide;
              return (
                <button
                  key={suite.id}
                  type="button"
                  className={cn("hero-thumb-btn", active && "is-active")}
                  aria-label={suite.label}
                  onClick={() => goToSlide(idx)}
                  onMouseEnter={() => setThumbsHovered(true)}
                  onMouseLeave={() => setThumbsHovered(false)}
                >
                  <Image
                    src={suite.image}
                    alt={suite.label}
                    fill
                    sizes="80px"
                  />
                  <span className="hero-thumb-progress">
                    <span
                      key={active ? `run-${activeSlide}` : `idle-${suite.id}`}
                      className={cn(
                        "hero-thumb-progress-fill",
                        active && "is-running",
                      )}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          id="mobileSearchPill"
          type="button"
          className="mobile-search-pill"
          aria-label="Search stays"
          onClick={() => setMobileSheetOpen(true)}
        >
          <span className="msp-text">
            <span className="msp-title">
              {selectedProperty
                ? selectedProperty.name
                : "Search stays in Cebu & Mactan"}
            </span>
            <span className="msp-sub">
              Any dates · {totalGuests} {totalGuests === 1 ? "guest" : "guests"}
            </span>
          </span>
          <span className="msp-icon" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </span>
        </button>

        <form
          ref={dockRef}
          id="heroBookingDock"
          className="hero-dock-card"
          onSubmit={handleSearchSubmit}
        >
          <div className="dock-grid">
            <div
              id="dockFieldWhere"
              className={cn("dock-field", openField === "where" && "is-open")}
            >
              <span className="dock-label">Where or host</span>
              <button
                id="dockWhereTrigger"
                type="button"
                className="dock-trigger"
                aria-expanded={openField === "where"}
                onClick={() =>
                  setOpenField((f) => (f === "where" ? null : "where"))
                }
              >
                <span id="dockWhereVal">
                  {selectedProperty
                    ? selectedProperty.name
                    : "Cebu City, Lapu-Lapu, or host"}
                </span>
                <svg
                  className="dock-trigger-chevron"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <div
                className="dock-popover"
                aria-label="Select destination or host"
              >
                <div className="mb-2">
                  <input
                    type="search"
                    value={whereQuery}
                    onChange={(e) => setWhereQuery(e.target.value)}
                    placeholder="Search property or city…"
                    aria-label="Search property or city"
                    className="h-8 w-full rounded-[8px] border border-mt-line bg-mt-bg px-2.5 text-[12.5px] text-mt-ink outline-none placeholder:text-mt-muted focus:border-mt-burgundy"
                  />
                </div>
                {!whereQuery.trim() ? (
                  <button
                    type="button"
                    className={cn(
                      "pop-opt-btn",
                      propertyId === "all" && "is-selected",
                    )}
                    onClick={() => {
                      setPropertyId("all");
                      setWhereQuery("");
                      setOpenField(null);
                    }}
                  >
                    <span className="pop-opt-title">All Cebu &amp; Mactan</span>
                    <span className="pop-opt-sub">
                      Browse all verified direct hosts
                    </span>
                  </button>
                ) : null}
                {filteredProperties.map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    className={cn(
                      "pop-opt-btn",
                      propertyId === prop.slug && "is-selected",
                    )}
                    onClick={() => {
                      setPropertyId(prop.slug);
                      setWhereQuery("");
                      setOpenField(null);
                    }}
                  >
                    <span className="pop-opt-title">{prop.name}</span>
                    <span className="pop-opt-sub">{prop.city}</span>
                  </button>
                ))}
                {whereQuery.trim() && filteredProperties.length === 0 ? (
                  <p className="px-2.5 py-2 text-[12px] text-mt-muted">
                    No matching properties
                  </p>
                ) : null}
              </div>
            </div>

            <div
              id="dockFieldCheckin"
              className={cn("dock-field", openField === "checkin" && "is-open")}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="dock-label">Check-in &rarr; Check-out</span>
                <span className="text-[11px] font-medium text-mt-rose">
                  {hours} {hours === 1 ? "hour" : "hours"}
                  {hours === 24 ? " · Full day" : ""}
                </span>
              </div>
              <button
                id="dockCheckinTrigger"
                type="button"
                className="dock-trigger"
                aria-label="Select check-in and check-out dates"
                aria-expanded={openField === "checkin"}
                onClick={openDatesCalendar}
              >
                <span
                  id="dockCheckinVal"
                  className="flex items-center gap-1.5 truncate"
                >
                  <span>
                    {effectiveCheckin ? fmtShortDate(effectiveCheckin) : "—"}
                  </span>
                  <span className="text-mt-muted" aria-hidden="true">
                    {formatTimeLabel(
                      `${String(startHour).padStart(2, "0")}:00`,
                    )}
                  </span>
                  <span className="text-mt-muted" aria-hidden="true">
                    &rarr;
                  </span>
                  <span id="dockCheckoutVal">
                    {effectiveCheckout ? fmtShortDate(effectiveCheckout) : "—"}
                  </span>
                </span>
                <svg
                  className="dock-trigger-chevron"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="18" height="18" x="3" y="4" rx="2" />
                  <path d="M16 2v4" />
                  <path d="M8 2v4" />
                  <path d="M3 10h18" />
                </svg>
              </button>
              <div
                id="dockCalendarPopover"
                className="dock-popover cal-popover select-none"
                aria-label="Select stay dates, check-in time, and duration"
                onMouseLeave={() => {
                  if (!isDraggingRef.current) {
                    setHoverDate(null);
                    hoverDateRef.current = null;
                  }
                }}
              >
                <div className="cal-head">
                  <button
                    id="calPrevBtn"
                    type="button"
                    className="cal-nav-btn"
                    aria-label="Previous month"
                    disabled={atMinMonth}
                    onClick={handlePrevMonth}
                  >
                    ‹
                  </button>
                  <span id="calMonthLabel" className="cal-month-title">
                    {calendarCells.monthLabel}
                  </span>
                  <button
                    id="calNextBtn"
                    type="button"
                    className="cal-nav-btn"
                    aria-label="Next month"
                    onClick={handleNextMonth}
                  >
                    ›
                  </button>
                </div>
                <div className="cal-weekdays">
                  <span>Su</span>
                  <span>Mo</span>
                  <span>Tu</span>
                  <span>We</span>
                  <span>Th</span>
                  <span>Fr</span>
                  <span>Sa</span>
                </div>
                <div id="calDaysGrid" className="cal-days">
                  {calendarCells.blanks.map((b) => (
                    <span key={`blank-${b}`} />
                  ))}
                  {calendarCells.days.map((d) => (
                    <button
                      key={d.dayNum}
                      type="button"
                      disabled={d.disabled}
                      className={cn(
                        "flex h-[34px] w-full items-center justify-center text-[12.5px] font-medium transition-colors",
                        d.isEdge
                          ? "cursor-pointer rounded-[8px] bg-mt-burgundy font-semibold text-white"
                          : d.inRange
                            ? "cursor-pointer rounded-[4px] bg-mt-burgundy/10 font-medium text-mt-burgundy"
                            : d.disabled
                              ? "cursor-default rounded-[8px] text-mt-ink opacity-30"
                              : "cursor-pointer rounded-[8px] text-mt-ink hover:bg-mt-bg-alt",
                      )}
                      onPointerDown={(e) =>
                        handleDayPointerDown(e, d.date, d.disabled)
                      }
                      onPointerEnter={() =>
                        handleDayPointerEnter(d.date, d.disabled)
                      }
                      onClick={() => handleDayPick(d.date)}
                    >
                      {d.dayNum}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-mt-line pt-3">
                  <label className="flex flex-col gap-1 text-[10.5px] font-medium text-mt-muted">
                    Check-in time
                    <select
                      aria-label="Check-in time"
                      value={String(startHour).padStart(2, "0")}
                      onChange={(e) => {
                        setStartHour(Number(e.target.value));
                        setCheckout(null);
                      }}
                      className="h-8 rounded-[8px] border border-mt-line bg-mt-bg px-2 text-[12px] text-mt-ink"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={String(h).padStart(2, "0")}>
                          {formatTimeLabel(`${String(h).padStart(2, "0")}:00`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[10.5px] font-medium text-mt-muted">
                    Duration
                    <select
                      aria-label="Stay duration in hours"
                      value={String(duration)}
                      onChange={(e) => {
                        setDurationHours(Number(e.target.value));
                        setCheckout(null);
                        setDraftEnd(null);
                      }}
                      className="h-8 rounded-[8px] border border-mt-line bg-mt-bg px-2 text-[12px] text-mt-ink"
                    >
                      {Array.from(
                        new Set([
                          ...Array.from(
                            { length: 25 - minimumHours },
                            (_, i) => minimumHours + i,
                          ),
                          36,
                          48,
                          72,
                          duration,
                        ]),
                      )
                        .toSorted((a, b) => a - b)
                        .map((h) => (
                          <option key={h} value={String(h)}>
                            {h === 24 ? "24 hours · Full day" : `${h} hours`}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
                <div className="cal-foot-hint">
                  <span id="calRangeSummary">
                    {draftStart && !draftEnd
                      ? `${fmtShortDate(draftStart)} · ${duration} hrs`
                      : previewHours > 0
                        ? `${previewHours} ${previewHours === 1 ? "hour" : "hours"} selected`
                        : `${duration} ${duration === 1 ? "hour" : "hours"} stay`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (draftStart && draftEnd) {
                        const spanHours = Math.max(
                          minimumHours,
                          Math.round(
                            (draftEnd.getTime() - draftStart.getTime()) /
                              86_400_000,
                          ) * 24,
                        );
                        setCheckin(draftStart);
                        setCheckout(draftEnd);
                        setDurationHours(spanHours);
                      } else if (draftStart) {
                        setCheckin(draftStart);
                        setCheckout(null);
                      }
                      setOpenField(null);
                    }}
                    className="cursor-pointer rounded-full bg-mt-burgundy px-3 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>

            <div
              id="dockFieldGuests"
              className={cn("dock-field", openField === "guests" && "is-open")}
            >
              <span className="dock-label">Guests</span>
              <button
                id="dockGuestsTrigger"
                type="button"
                className="dock-trigger"
                aria-expanded={openField === "guests"}
                onClick={() =>
                  setOpenField((f) => (f === "guests" ? null : "guests"))
                }
              >
                <span id="dockGuestsVal">{guestsLabel}</span>
                <svg
                  className="dock-trigger-chevron"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <div
                className="dock-popover align-right"
                aria-label="Select guests"
              >
                <div className="guest-row">
                  <div>
                    <div className="pop-opt-title">Adults</div>
                    <div className="pop-opt-sub">Ages 13+</div>
                  </div>
                  <div className="guest-stepper">
                    <button
                      id="adultsDec"
                      type="button"
                      className="step-btn"
                      aria-label="Decrease adults"
                      onClick={() => setAdults((a) => Math.max(1, a - 1))}
                    >
                      −
                    </button>
                    <span id="adultsCount" className="step-val">
                      {adults}
                    </span>
                    <button
                      id="adultsInc"
                      type="button"
                      className="step-btn"
                      aria-label="Increase adults"
                      onClick={() => setAdults((a) => Math.min(8, a + 1))}
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="guest-row">
                  <div>
                    <div className="pop-opt-title">Children</div>
                    <div className="pop-opt-sub">Ages 2–12</div>
                  </div>
                  <div className="guest-stepper">
                    <button
                      id="childrenDec"
                      type="button"
                      className="step-btn"
                      aria-label="Decrease children"
                      onClick={() =>
                        setChildrenCount((c) => Math.max(0, c - 1))
                      }
                    >
                      −
                    </button>
                    <span id="childrenCount" className="step-val">
                      {childrenCount}
                    </span>
                    <button
                      id="childrenInc"
                      type="button"
                      className="step-btn"
                      aria-label="Increase children"
                      onClick={() =>
                        setChildrenCount((c) => Math.min(6, c + 1))
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <button type="submit" className="dock-submit-full">
            <span>Search stays</span>
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M7 7h10v10" />
              <path d="M7 17 17 7" />
            </svg>
          </button>
        </form>

        <div className="hero-foot-links flex flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[12px] sm:text-[13px]">
          <Link
            href="/explore"
            className="underline-offset-4 transition-colors hover:text-white hover:underline"
          >
            Browse independent hosts ↗
          </Link>
          <Link
            href="/auth/sign-up"
            className="underline-offset-4 transition-colors hover:text-white hover:underline"
          >
            Host on MovieTelle ↗
          </Link>
        </div>
      </div>

      <MobileSearchSheet
        open={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
      />
    </section>
  );
}
