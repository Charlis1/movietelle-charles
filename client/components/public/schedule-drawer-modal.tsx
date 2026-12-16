"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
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

const HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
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
  const [selectedRoomId, setSelectedRoomId] = useState(
    location.rooms[0]?.id ?? "",
  );
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragEnd, setDragEnd] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const [mobileTab, setMobileTab] = useState<"schedule" | "photos">("schedule");

  const activeRoom =
    location.rooms.find((r) => r.id === selectedRoomId) ?? location.rooms[0];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointerUp = () => setIsDragging(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [open, onClose]);

  const bookedSet = new Set(activeRoom?.bookedHours ?? []);

  const selectedHours = (() => {
    if (dragStart === null || dragEnd === null) return [];
    const low = Math.min(dragStart, dragEnd);
    const high = Math.max(dragStart, dragEnd);
    const range: number[] = [];
    for (let h = low; h <= high; h++) {
      if (!bookedSet.has(h)) range.push(h);
    }
    return range;
  })();

  const hoursCount = selectedHours.length;
  const baseRate = activeRoom?.hourlyRate ?? 0;
  const subtotal = hoursCount * baseRate;
  const discount = hoursCount >= 4 ? Math.round(subtotal * 0.1) : 0;
  const estimatedTotal = subtotal - discount;

  const images = activeRoom?.images ?? [];
  const currentImage = images[imageIndex % Math.max(1, images.length)];

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-end gap-3 p-3 sm:p-5 lg:flex-row lg:items-stretch lg:justify-between lg:pt-20"
          aria-label={`Today's schedule for ${location.name}`}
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

          {/* LEFT SLIDE-IN PANEL (Mobile: unified sheet with Schedule | Photos tabs; Desktop: Left Schedule Panel) */}
          <motion.aside
            initial={{ x: "-108%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "-108%", opacity: 0 }}
            transition={{ type: "spring", stiffness: 290, damping: 30 }}
            className="pointer-events-auto relative z-10 flex max-h-[82svh] w-full flex-col rounded-[24px] border border-white/65 bg-white/20 p-2 shadow-[0_24px_64px_rgb(28_23_23/0.22)] backdrop-blur-md sm:p-2.5 lg:max-h-none lg:w-[460px] lg:rounded-[26px]"
          >
            <div className="flex flex-1 flex-col justify-between overflow-y-auto rounded-[18px] border border-white/12 bg-[#1C1717]/92 p-4 text-left text-[#FAF7F2] shadow-inner backdrop-blur-xl sm:p-5">
            <div>
              {/* Mobile drag handle */}
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 lg:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D2A09F]">
                    <MapPin className="size-3.5" aria-hidden />
                    <span>
                      {location.name} · {location.availableToday} open today
                    </span>
                  </div>
                  <h2 className="mt-1 font-heading text-xl font-medium text-[#FAF7F2]">
                    Drag to estimate your stay
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close schedule"
                  className="inline-flex size-9 items-center justify-center rounded-full bg-white/10 text-[#FAF7F2]/80 transition-colors hover:bg-white/20 hover:text-white lg:size-8"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>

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

              {/* Room Switcher Pills */}
              <div className="mt-3.5 flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin sm:flex-wrap sm:overflow-visible sm:pb-0">
                {location.rooms.map((room) => {
                  const isSelected = room.id === activeRoom?.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => {
                        setSelectedRoomId(room.id);
                        setDragStart(null);
                        setDragEnd(null);
                        setImageIndex(0);
                      }}
                      className={
                        isSelected
                          ? "shrink-0 rounded-full bg-[#FAF7F2] px-3 py-1.5 text-[11.5px] font-semibold text-[#1C1717] transition-colors"
                          : "shrink-0 rounded-full bg-white/8 px-3 py-1.5 text-[11.5px] font-medium text-[#FAF7F2]/75 transition-colors hover:bg-white/15 hover:text-white"
                      }
                    >
                      {room.name} · ₱{room.hourlyRate}/hr
                    </button>
                  );
                })}
              </div>

              {/* Mobile Photos View (when Photos tab active on < lg) */}
              {mobileTab === "photos" ? (
                <div className="mt-4 lg:hidden">
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#141010]">
                    {currentImage ? (
                      <Image
                        src={currentImage.src}
                        alt={currentImage.caption}
                        fill
                        sizes="100vw"
                        className="object-cover"
                      />
                    ) : null}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1C1717]/80 via-transparent to-transparent" />
                    {currentImage ? (
                      <p className="absolute bottom-2.5 left-3 text-[12px] font-medium text-[#FAF7F2]">
                        {currentImage.caption}
                      </p>
                    ) : null}
                  </div>
                  {images.length > 1 ? (
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {images.map((img, idx) => (
                        <button
                          key={img.src}
                          type="button"
                          onClick={() => setImageIndex(idx)}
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
              <div className={`mt-4 ${mobileTab === "photos" ? "hidden lg:block" : "block"}`}>
                <div className="mb-2 flex items-center justify-between text-[11px] text-[#FAF7F2]/60">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-3 text-[#D2A09F]" aria-hidden />
                    Click &amp; drag open hours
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
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 select-none sm:grid-cols-4">
                  {HOURS.map((hour) => {
                    const isBooked = bookedSet.has(hour);
                    const isSelected = selectedHours.includes(hour);
                    return (
                      <button
                        key={hour}
                        type="button"
                        disabled={isBooked}
                        onPointerDown={() => {
                          if (isBooked) return;
                          setIsDragging(true);
                          setDragStart(hour);
                          setDragEnd(hour);
                        }}
                        onPointerEnter={() => {
                          if (!isDragging || isBooked) return;
                          setDragEnd(hour);
                        }}
                        className={
                          isBooked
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
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-medium tracking-wider text-[#FAF7F2]/55 uppercase">
                    {hoursCount > 0
                      ? `${formatHour(selectedHours[0])} – ${formatHour(selectedHours[selectedHours.length - 1] + 1)} · ${hoursCount} ${hoursCount === 1 ? "hr" : "hrs"}`
                      : "Drag hours to estimate"}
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
                </div>
                <Link
                  href="/search"
                  onClick={onClose}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FAF7F2] px-4 py-2 text-[12px] font-semibold text-[#1C1717] transition-colors hover:bg-white"
                >
                  Book now
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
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
            className="pointer-events-auto relative z-10 hidden w-full flex-col justify-between rounded-[24px] border border-white/65 bg-white/20 p-3 shadow-[0_24px_64px_rgb(28_23_23/0.2)] backdrop-blur-md lg:flex lg:w-[400px]"
          >
            <div className="relative flex-1 overflow-hidden rounded-[18px] border border-white/25 bg-[#1C1717]">
              {currentImage ? (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentImage.src}
                    initial={{ opacity: 0, scale: 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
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
                            onClick={() =>
                              setImageIndex(
                                (i) => (i - 1 + images.length) % images.length,
                              )
                            }
                            aria-label="Previous photo"
                            className="inline-flex size-7 items-center justify-center rounded-full bg-[#1C1717]/75 text-[#FAF7F2] backdrop-blur hover:bg-[#1C1717]"
                          >
                            <ChevronLeft className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setImageIndex((i) => (i + 1) % images.length)
                            }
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
                    onClick={() => setImageIndex(idx)}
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
