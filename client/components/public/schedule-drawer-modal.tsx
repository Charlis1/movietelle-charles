"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useToday } from "@/hooks/use-today";
import { formatDate } from "@/lib/dates";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  X,
} from "lucide-react";

export interface HeroLocation {
  id: string;
  name: string;
  city: string;
  availableToday: number;
  rooms: {
    id: string;
    name: string;
    hourlyRate: number;
    bookedHours: number[];
    images: { src: string; caption: string }[];
  }[];
}

// Open 24/7 — every hour of the selected day is listed.
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const AUTOPLAY_MS = 4000;
/** Shared section-label style so the Location and Room type pickers match. */
const PICKER_LABEL_CLASS =
  "text-[10px] font-medium tracking-[0.14em] text-[#FAF7F2]/45 uppercase";

function formatHour(hour: number): string {
  const h24 = hour % 24;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:00 ${suffix}`;
}

export function ScheduleDrawerModal({
  open,
  onClose,
  location,
}: {
  open: boolean;
  onClose: () => void;
  location: HeroLocation;
}) {
  // Mandated multi-select split: coarse pointers (touch/mobile) toggle by
  // tap only — drag-painting fights sheet scrolling there — while fine
  // pointers (web/desktop) keep tap + drag-paint.
  const coarsePointer = useSyncExternalStore(
    (onStoreChange) => {
      const query = window.matchMedia("(pointer: coarse)");
      query.addEventListener("change", onStoreChange);
      return () => query.removeEventListener("change", onStoreChange);
    },
    () => window.matchMedia("(pointer: coarse)").matches,
    () => false,
  );
  const [selectedRoomId, setSelectedRoomId] = useState(
    location.rooms[0]?.id ?? "",
  );
  // Multi-select: committed hour set, plus a drag preview computed from a
  // snapshot (base) so tap toggles and drag-paint both work across ranges.
  const [selectedSlots, setSelectedSlots] = useState<ReadonlySet<number>>(
    new Set(),
  );
  const [dragBase, setDragBase] = useState<ReadonlySet<number> | null>(null);
  const [dragMode, setDragMode] = useState<"add" | "remove">("add");
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragEnd, setDragEnd] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const [mobileTab, setMobileTab] = useState<"schedule" | "photos">("schedule");
  const [direction, setDirection] = useState(1);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const reduceMotion = useReducedMotion();
  const today = useToday();
  const [nowHour] = useState(() => new Date().getHours());

  const activeRoom =
    location.rooms.find((r) => r.id === selectedRoomId) ?? location.rooms[0];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const bookedSet = useMemo(() => {
    if (!activeRoom) return new Set<number>();
    return new Set(activeRoom.bookedHours);
  }, [activeRoom]);

  const images = activeRoom?.images ?? [];
  const currentImage = images[imageIndex % Math.max(1, images.length)];

  const lastInteractionRef = useRef(0);
  const noteInteraction = () => {
    lastInteractionRef.current = Date.now();
  };

  const goToImage = (nextIndex: number) => {
    if (images.length <= 1) return;
    noteInteraction();
    setDirection(nextIndex > imageIndex ? 1 : -1);
    setImageIndex(nextIndex % images.length);
  };

  // Autoplay the photo carousel while the drawer is open: advance every
  // AUTOPLAY_MS since the last manual navigation, pausing on hover/focus
  // or when the user prefers reduced motion.
  useEffect(() => {
    if (!open || carouselPaused || reduceMotion || images.length <= 1) return;
    lastInteractionRef.current = Date.now();
    const id = window.setInterval(() => {
      if (Date.now() - lastInteractionRef.current < AUTOPLAY_MS) return;
      lastInteractionRef.current = Date.now();
      setDirection(1);
      setImageIndex((i) => (i + 1) % images.length);
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, carouselPaused, reduceMotion, images.length]);

  // Effective selection: committed slots with the active drag range applied
  // (add paints in, remove paints out, always skipping booked/past hours).
  const selectedHours = useMemo(() => {
    const base = dragBase ?? selectedSlots;
    if (dragStart === null || dragEnd === null) {
      return [...base].toSorted((a, b) => a - b);
    }
    const low = Math.min(dragStart, dragEnd);
    const high = Math.max(dragStart, dragEnd);
    const next = new Set(base);
    for (let h = low; h <= high; h++) {
      if (bookedSet.has(h) || h <= nowHour) continue;
      if (dragMode === "add") next.add(h);
      else next.delete(h);
    }
    return [...next].toSorted((a, b) => a - b);
  }, [
    dragBase,
    selectedSlots,
    dragStart,
    dragEnd,
    dragMode,
    bookedSet,
    nowHour,
  ]);

  // Commit the drag preview on pointer-up (fine pointers); a plain click is
  // a one-hour drag, so it toggles that slot via the add/remove mode.
  // pointercancel (scroll takeover) commits the same way instead of leaving
  // a stuck drag state behind.
  useEffect(() => {
    if (!open) return;
    const commitDrag = () => {
      setIsDragging(false);
      if (dragStart !== null && dragBase !== null) {
        setSelectedSlots(new Set(selectedHours));
        setDragStart(null);
        setDragEnd(null);
        setDragBase(null);
      }
    };
    window.addEventListener("pointerup", commitDrag);
    window.addEventListener("pointercancel", commitDrag);
    return () => {
      window.removeEventListener("pointerup", commitDrag);
      window.removeEventListener("pointercancel", commitDrag);
    };
  }, [open, selectedHours, dragStart, dragBase]);

  const toggleSlot = (hour: number) => {
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(hour)) next.delete(hour);
      else next.add(hour);
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedSlots(new Set());
    setDragStart(null);
    setDragEnd(null);
    setDragBase(null);
    setIsDragging(false);
  };

  // Contiguous ranges for the estimate summary, e.g. ["10:00 AM – 12:00 PM", ...]
  const slotRanges = useMemo(() => {
    const ranges: [number, number][] = [];
    for (const hour of selectedHours) {
      const last = ranges[ranges.length - 1];
      if (last && hour === last[1] + 1) last[1] = hour;
      else ranges.push([hour, hour]);
    }
    return ranges;
  }, [selectedHours]);

  const hoursCount = selectedHours.length;
  const baseRate = activeRoom?.hourlyRate ?? 0;
  const subtotal = hoursCount * baseRate;
  const discount = hoursCount >= 4 ? Math.round(subtotal * 0.1) : 0;
  const estimatedTotal = subtotal - discount;

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-end gap-3 p-0 lg:flex-row lg:items-stretch lg:justify-between lg:p-5 lg:pt-20"
          aria-label={`Room schedule for ${location.name}, open 24/7`}
        >
          {/* Subtle click-outside backdrop inside the hero */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="pointer-events-auto absolute inset-0 bg-[#1C1717]/25 backdrop-blur-[2px]"
          />

          {/* LEFT SLIDE-IN PANEL (Mobile: bottom sheet 3/4 height, no liquid glass; Desktop: Left Schedule Panel) */}
          <motion.aside
            initial={isMobile ? { y: "100%" } : { x: "-108%", opacity: 0 }}
            animate={isMobile ? { y: 0 } : { x: 0, opacity: 1 }}
            exit={isMobile ? { y: "100%" } : { x: "-108%", opacity: 0 }}
            transition={
              isMobile
                ? { duration: 0.32, ease: [0.22, 1, 0.36, 1] }
                : { type: "spring", stiffness: 290, damping: 30 }
            }
            className="pointer-events-auto relative z-10 flex h-[75svh] w-full flex-col rounded-t-[24px] rounded-b-none border-0 bg-transparent p-0 shadow-none backdrop-blur-none lg:h-[min(640px,82svh)] lg:w-[440px] lg:rounded-[26px] lg:border lg:border-white/65 lg:bg-white/20 lg:p-2.5 lg:shadow-[0_24px_64px_rgb(28_23_23/0.22)] lg:backdrop-blur-md"
          >
            <div className="scrollbar-dark flex flex-1 flex-col justify-between overflow-y-auto rounded-t-[24px] rounded-b-none border-0 bg-[#1C1717] p-4 text-left text-[#FAF7F2] shadow-inner sm:p-5 lg:rounded-[18px] lg:border lg:border-white/12 lg:bg-[#1C1717]/95">
              <div>
                {/* Mobile drag handle */}
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 lg:hidden" />

                <div className="sticky top-0 z-20 -mx-4 -mt-4 flex items-center justify-between gap-3 rounded-t-[24px] bg-[#1C1717] px-4 pt-4 pb-2 sm:-mx-5 sm:-mt-5 sm:px-5 sm:pt-5 lg:static lg:mx-0 lg:mt-0 lg:rounded-none lg:bg-transparent lg:p-0">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D2A09F]">
                    <MapPin className="size-3.5" aria-hidden />
                    <span>{location.name} · Open 24/7</span>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close schedule"
                    className="inline-flex items-center justify-center p-1 text-[#FAF7F2]/80 transition-colors hover:text-white"
                  >
                    <X className="size-4.5" aria-hidden />
                  </button>
                </div>
                <h2 className="mt-1 font-heading text-xl font-medium text-[#FAF7F2]">
                  Select hours to estimate your stay
                </h2>

                {/* Mobile-only Tab Switcher: Schedule | Photos */}
                <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-white/8 p-1 lg:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileTab("schedule")}
                    className={`rounded-full py-1.5 text-[12px] font-semibold transition-colors ${
                      mobileTab === "schedule"
                        ? "bg-[#FAF7F2] text-[#1C1717]"
                        : "text-[#FAF7F2]/75"
                    }`}
                  >
                    Schedule
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileTab("photos")}
                    className={`rounded-full py-1.5 text-[12px] font-semibold transition-colors ${
                      mobileTab === "photos"
                        ? "bg-[#FAF7F2] text-[#1C1717]"
                        : "text-[#FAF7F2]/75"
                    }`}
                  >
                    Photos ({images.length})
                  </button>
                </div>

                {/* Room type picker — equal-width cells, uniform with the
                    date picker below (same label, height, radius, tokens). */}
                <div className="mt-3.5">
                  <p className={PICKER_LABEL_CLASS}>Room type</p>
                  <div
                    className="mt-1.5 grid gap-1.5"
                    style={{
                      gridTemplateColumns: `repeat(${location.rooms.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {location.rooms.map((room) => {
                      const isSelected = room.id === activeRoom?.id;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            noteInteraction();
                            setSelectedRoomId(room.id);
                            clearSelection();
                            setDirection(1);
                            setImageIndex(0);
                          }}
                          className={
                            isSelected
                              ? "flex min-h-[46px] min-w-0 flex-col items-center justify-center rounded-xl bg-[#FAF7F2] px-2 py-2 text-center text-[#1C1717]"
                              : "flex min-h-[46px] min-w-0 flex-col items-center justify-center rounded-xl bg-white/8 px-2 py-2 text-center text-[#FAF7F2]/80 transition-colors hover:bg-white/15 hover:text-white"
                          }
                        >
                          <span className="block w-full truncate text-[12px] leading-tight font-semibold">
                            {room.name}
                          </span>
                          <span className="mt-0.5 block text-[10px] leading-tight opacity-60">
                            ₱{room.hourlyRate}/hr
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile Photos View (when Photos tab active on < lg) */}
                {mobileTab === "photos" ? (
                  <div
                    className="mt-4 lg:hidden"
                    onPointerEnter={() => setCarouselPaused(true)}
                    onPointerLeave={() => setCarouselPaused(false)}
                    onFocus={() => setCarouselPaused(true)}
                    onBlur={() => setCarouselPaused(false)}
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#141010]">
                      <AnimatePresence
                        mode="wait"
                        custom={direction}
                        initial={false}
                      >
                        {currentImage ? (
                          <motion.div
                            key={imageIndex}
                            custom={direction}
                            variants={{
                              enter: (d: number) => ({ opacity: 0, x: d * 32 }),
                              center: { opacity: 1, x: 0 },
                              exit: (d: number) => ({ opacity: 0, x: d * -32 }),
                            }}
                            initial="enter"
                            animate="center"
                            exit="exit"
                            transition={{
                              duration: 0.3,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="absolute inset-0"
                          >
                            <Image
                              src={currentImage.src}
                              alt={currentImage.caption}
                              fill
                              sizes="100vw"
                              className="object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#1C1717]/80 via-transparent to-transparent" />
                            <p className="absolute bottom-2.5 left-3 text-[12px] font-medium text-[#FAF7F2]">
                              {currentImage.caption}
                            </p>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                    {images.length > 1 ? (
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {images.map((img, idx) => (
                          <button
                            key={img.src}
                            type="button"
                            onClick={() => goToImage(idx)}
                            className={`relative aspect-[16/10] overflow-hidden rounded-xl border ${
                              idx === imageIndex
                                ? "border-[#D2A09F] ring-1 ring-[#D2A09F]"
                                : "border-white/15 opacity-70"
                            }`}
                          >
                            <Image
                              src={img.src}
                              alt={img.caption}
                              fill
                              sizes="120px"
                              className="object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Drag-to-Select Multi-Box Hourly Grid (always visible on lg+, toggled on mobile) */}
                <div
                  className={`mt-4 ${mobileTab === "photos" ? "hidden lg:block" : "block"}`}
                >
                  <div className="mb-2 flex flex-col gap-1.5 text-[11px] text-[#FAF7F2]/60 sm:flex-row sm:items-center sm:justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="size-3 text-[#D2A09F]" aria-hidden />
                      {coarsePointer ? "Tap hours" : "Tap or drag hours"} · 24/7
                      <span className="text-[#FAF7F2]/45">
                        · {today ? `Today, ${formatDate(today)}` : "Today"}
                      </span>
                    </span>
                    <span className="flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1">
                        <span className="size-2 rounded-full bg-[#D2A09F]" />
                        Selected
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="size-2 rounded-full bg-white/15" />
                        Booked
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="size-2 rounded-full bg-white/5 ring-1 ring-white/15" />
                        Passed
                      </span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 select-none sm:grid-cols-4">
                    {HOURS.map((hour) => {
                      const isBooked = bookedSet.has(hour);
                      const isPast = hour <= nowHour;
                      const isUnavailable = isBooked || isPast;
                      const isSelected = selectedHours.includes(hour);
                      return (
                        <button
                          key={hour}
                          type="button"
                          disabled={isUnavailable}
                          aria-label={`${formatHour(hour)}${isPast ? " (already passed)" : isBooked ? " (booked)" : ""}`}
                          aria-pressed={isSelected}
                          onPointerDown={() => {
                            if (coarsePointer || isUnavailable) return;
                            setIsDragging(true);
                            setDragBase(selectedSlots);
                            setDragMode(
                              selectedSlots.has(hour) ? "remove" : "add",
                            );
                            setDragStart(hour);
                            setDragEnd(hour);
                          }}
                          onClick={(event: MouseEvent<HTMLButtonElement>) => {
                            // Coarse pointers (mobile/touch) always tap-to-toggle so
                            // sheet scrolling is unobstructed; fine pointers use drag
                            // above, with detail === 0 for keyboard activation.
                            if (
                              (coarsePointer || event.detail === 0) &&
                              !isUnavailable
                            ) {
                              toggleSlot(hour);
                            }
                          }}
                          onPointerEnter={() => {
                            if (coarsePointer || !isDragging || isUnavailable) {
                              return;
                            }
                            setDragEnd(hour);
                          }}
                          className={
                            isPast
                              ? "cursor-not-allowed rounded-xl border border-white/5 bg-transparent px-2 py-2 text-center text-[11.5px] text-[#FAF7F2]/20"
                              : isBooked
                                ? "cursor-not-allowed rounded-xl border border-white/5 bg-white/5 px-2 py-2 text-center text-[11.5px] text-[#FAF7F2]/30 line-through"
                                : isSelected
                                  ? "rounded-xl border border-[#D2A09F] bg-[#D2A09F] px-2 py-2 text-center text-[11.5px] font-semibold text-[#1C1717] shadow-sm transition-transform active:scale-95"
                                  : "rounded-xl border border-white/12 bg-white/6 px-2 py-2 text-center text-[11.5px] font-medium text-[#FAF7F2]/85 transition-colors hover:border-[#D2A09F]/60 hover:bg-white/12"
                          }
                        >
                          {formatHour(hour)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Auto-Estimation Footer */}
              <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[10.5px] font-medium tracking-wider text-[#FAF7F2]/55 uppercase">
                      {hoursCount > 0
                        ? `${slotRanges.map(([start, end]) => `${formatHour(start)} – ${formatHour(end + 1)}`).join(", ")} · ${hoursCount} ${hoursCount === 1 ? "hr" : "hrs"}`
                        : "Tap or drag hours to estimate"}
                    </p>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <span className="text-xl font-semibold text-[#FAF7F2]">
                        ₱{estimatedTotal.toLocaleString()}
                      </span>
                      {discount > 0 ? (
                        <span className="text-[11px] font-medium text-[#D2A09F]">
                          -₱{discount} (10% off)
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#FAF7F2]/50">
                          4+ hrs saves 10%
                        </span>
                      )}
                    </div>
                    {hoursCount > 0 ? (
                      <button
                        type="button"
                        onClick={clearSelection}
                        className="mt-1 text-[11px] font-medium text-[#D2A09F] underline decoration-[#D2A09F]/40 underline-offset-2 transition-colors hover:text-white"
                      >
                        Clear selection
                      </button>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-row-reverse items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-1">
                    <Link
                      href="/search"
                      onClick={onClose}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] px-4 py-2 text-[12px] font-semibold text-[#1C1717] transition-colors hover:bg-white"
                    >
                      Check Room
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                    <Link
                      href="/rooms"
                      onClick={onClose}
                      className="text-[10.5px] font-medium text-[#FAF7F2]/55 underline decoration-[#FAF7F2]/25 underline-offset-2 transition-colors hover:text-[#FAF7F2]"
                    >
                      Other dates? Browse rooms
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </motion.aside>

          {/* RIGHT SLIDE-IN PANEL: Frosted-Glass Paired Image Carousel (matches search room container) */}
          <motion.aside
            initial={{ x: "108%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "108%", opacity: 0 }}
            transition={{ type: "spring", stiffness: 290, damping: 30 }}
            className="pointer-events-auto relative z-10 hidden w-full flex-col justify-between rounded-[24px] border border-white/65 bg-white/20 p-2 shadow-[0_24px_64px_rgb(28_23_23/0.2)] backdrop-blur-md sm:p-2.5 lg:flex lg:h-[min(640px,82svh)] lg:w-[440px] lg:rounded-[26px]"
            onPointerEnter={() => setCarouselPaused(true)}
            onPointerLeave={() => setCarouselPaused(false)}
            onFocus={() => setCarouselPaused(true)}
            onBlur={() => setCarouselPaused(false)}
          >
            <div className="relative flex-1 overflow-hidden rounded-[18px] border border-white/25 bg-[#1C1717]">
              {currentImage ? (
                <AnimatePresence mode="wait" custom={direction} initial={false}>
                  <motion.div
                    key={imageIndex}
                    custom={direction}
                    variants={{
                      enter: (d: number) => ({
                        opacity: 0,
                        x: d * 40,
                        scale: 1.02,
                      }),
                      center: { opacity: 1, x: 0, scale: 1 },
                      exit: (d: number) => ({ opacity: 0, x: d * -40 }),
                    }}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0"
                  >
                    <Image
                      src={currentImage.src}
                      alt={currentImage.caption}
                      fill
                      sizes="400px"
                      className="object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1C1717]/85 via-transparent to-transparent" />
                    <div className="absolute inset-x-3.5 bottom-3.5 flex items-end justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium text-[#D2A09F]">
                          {activeRoom?.name}
                        </p>
                        <p className="text-[12.5px] font-medium text-[#FAF7F2]">
                          {currentImage.caption}
                        </p>
                      </div>
                      {images.length > 1 ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              noteInteraction();
                              setDirection(-1);
                              setImageIndex(
                                (i) => (i - 1 + images.length) % images.length,
                              );
                            }}
                            aria-label="Previous photo"
                            className="inline-flex size-7 items-center justify-center rounded-full bg-[#1C1717]/75 text-[#FAF7F2] backdrop-blur hover:bg-[#1C1717]"
                          >
                            <ChevronLeft className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              noteInteraction();
                              setDirection(1);
                              setImageIndex((i) => (i + 1) % images.length);
                            }}
                            aria-label="Next photo"
                            className="inline-flex size-7 items-center justify-center rounded-full bg-[#1C1717]/75 text-[#FAF7F2] backdrop-blur hover:bg-[#1C1717]"
                          >
                            <ChevronRight className="size-3.5" aria-hidden />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </motion.div>
                </AnimatePresence>
              ) : null}
            </div>

            {/* Frosted-Glass Thumbnail Strip */}
            {images.length > 1 ? (
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {images.map((img, idx) => (
                  <button
                    key={img.src}
                    type="button"
                    onClick={() => goToImage(idx)}
                    className={`relative aspect-[16/10] overflow-hidden rounded-xl border transition-all ${
                      idx === imageIndex
                        ? "border-[#1C1717] ring-2 ring-[#FAF7F2]"
                        : "border-white/40 opacity-75 hover:opacity-100"
                    }`}
                  >
                    <Image
                      src={img.src}
                      alt={img.caption}
                      fill
                      sizes="130px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
