"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Minus, Plus, Search, X } from "lucide-react";
import { useAppData } from "@/components/providers/app-data-provider";
import { useToday } from "@/hooks/use-today";
import { CustomDateRangePicker } from "@/components/ui/custom-date-range-picker";
import { CustomSelect } from "@/components/ui/custom-select";
import { StayTimeFields } from "@/components/ui/stay-time-fields";
import {
  addHours,
  hoursBetween,
  normalizeStayTimestamp,
} from "@/lib/dates";

const emptySubscribe = () => () => {};

export function MobileSearchSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const today = useToday();
  const { data } = useAppData();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [propertyId, setPropertyId] = useState("all");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(2);

  const minimumHours = data.settings.minimumHours;
  const effectiveCheckIn =
    normalizeStayTimestamp(checkIn) || (today ? `${today}T14:00` : "");
  const effectiveCheckOut =
    normalizeStayTimestamp(checkOut) ||
    (effectiveCheckIn ? addHours(effectiveCheckIn, minimumHours) : "");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!mounted || !open) return null;

  const propertyOptions = [
    { value: "all", label: "All properties" },
    ...data.properties.map((p) => ({
      value: p.slug,
      label: `${p.name} · ${p.city}`,
    })),
  ];

  const hours =
    effectiveCheckIn && effectiveCheckOut
      ? hoursBetween(effectiveCheckIn, effectiveCheckOut)
      : 0;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (propertyId !== "all") params.set("property", propertyId);
    if (effectiveCheckIn) params.set("checkIn", effectiveCheckIn);
    if (effectiveCheckOut && effectiveCheckOut > effectiveCheckIn) {
      params.set("checkOut", effectiveCheckOut);
    }
    params.set("adults", String(guests));
    params.set("children", "0");
    onClose();
    router.push(`/search?${params.toString()}`);
  }

  return createPortal(
    <div
      id="mtMobileSearchSheet"
      className={`fixed inset-0 z-[100] transition-opacity duration-300 ${
        open
          ? "pointer-events-auto opacity-100"
          : "pointer-events-none opacity-0"
      }`}
      aria-hidden={!open}
    >
      <button
        type="button"
        aria-label="Close search"
        className="absolute inset-0 cursor-pointer bg-mt-ink-deep/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <section
        aria-label="Search stays"
        className={`absolute inset-x-0 bottom-0 rounded-t-[14px] border-t border-mt-line bg-mt-bg p-5 pb-7 shadow-[0_-16px_48px_rgba(20,16,16,0.22)] transition-transform duration-[320ms] ease-in-out ${
          open ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-[10.5px] font-semibold tracking-[0.16em] text-mt-rose-ink uppercase">
              Direct booking
            </p>
            <h2 className="font-heading text-xl font-medium text-mt-ink">
              Find your stay
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex size-9 cursor-pointer items-center justify-center rounded-[10px] text-mt-muted transition-colors hover:text-mt-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <p className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-mt-muted uppercase">
              Property
            </p>
            <CustomSelect
              value={propertyId}
              onChange={setPropertyId}
              options={propertyOptions}
              ariaLabel="Select property"
            />
          </div>

          <div>
            <p className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-mt-muted uppercase">
              Stay dates
            </p>
            <CustomDateRangePicker
              checkIn={effectiveCheckIn}
              checkOut={effectiveCheckOut}
              min={today || undefined}
              minimumHours={minimumHours}
              onChange={({ checkIn: nextIn, checkOut: nextOut }) => {
                setCheckIn(nextIn);
                setCheckOut(nextOut);
              }}
              ariaLabel="Select stay dates and times"
            />
            <StayTimeFields
              idPrefix="mobile-search"
              checkIn={effectiveCheckIn}
              checkOut={effectiveCheckOut}
              minimumHours={minimumHours}
              onChange={({ checkIn: nextIn, checkOut: nextOut }) => {
                setCheckIn(nextIn);
                setCheckOut(nextOut);
              }}
              className="mt-2.5"
            />
            <p className="mt-1.5 text-[11px] text-mt-muted">
              Minimum {minimumHours} hours · Choose 24 hours for a full day
            </p>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-[13.5px] font-semibold text-mt-ink">Guests</p>
              <p className="text-[12px] text-mt-muted">Adults &amp; children</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease guests"
                onClick={() => setGuests((g) => Math.max(1, g - 1))}
                className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-mt-line text-mt-ink transition-colors hover:border-mt-ink"
              >
                <Minus className="size-3.5" aria-hidden />
              </button>
              <span className="min-w-5 text-center text-sm font-semibold text-mt-ink">
                {guests}
              </span>
              <button
                type="button"
                aria-label="Increase guests"
                onClick={() => setGuests((g) => Math.min(8, g + 1))}
                className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-mt-line text-mt-ink transition-colors hover:border-mt-ink"
              >
                <Plus className="size-3.5" aria-hidden />
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={hours < minimumHours}
            className="flex h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-mt-burgundy text-[13.5px] font-semibold text-white transition-colors hover:bg-mt-burgundy-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Search className="size-4" aria-hidden />
            <span>Search stays</span>
          </button>
        </form>
      </section>
    </div>,
    document.body,
  );
}
