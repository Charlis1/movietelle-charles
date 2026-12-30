"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { StaySearchBar } from "@/components/public/stay-search-bar";
import { CustomSelect } from "@/components/ui/custom-select";
import { Input } from "@/components/ui/input";
import { useToday } from "@/hooks/use-today";
import { addHours, normalizeStayTimestamp } from "@/lib/dates";
import { validateStayWindow } from "@/controllers/stay-pricing";
import { MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const BUDGET_OPTIONS = [
  { value: "", label: "Any budget" },
  { value: "2000", label: "Up to ₱2,000" },
  { value: "4000", label: "Up to ₱4,000" },
  { value: "6000", label: "Up to ₱6,000" },
  { value: "10000", label: "Up to ₱10,000" },
  { value: "15000", label: "Up to ₱15,000" },
];

export type MarketplaceExploreSearchDefaults = {
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  children?: number;
  location?: string;
  maxTotal?: string;
};

export function MarketplaceExploreSearch({
  className,
  defaultValues,
}: {
  className?: string;
  defaultValues?: MarketplaceExploreSearchDefaults;
}) {
  const router = useRouter();
  const today = useToday();
  const { data } = useAppData();
  const minimumHours = data.settings.minimumHours;
  const [checkIn, setCheckIn] = useState(
    normalizeStayTimestamp(defaultValues?.checkIn ?? ""),
  );
  const [checkOut, setCheckOut] = useState(
    normalizeStayTimestamp(defaultValues?.checkOut ?? ""),
  );
  const [adults, setAdults] = useState(defaultValues?.adults ?? 2);
  const [children, setChildren] = useState(defaultValues?.children ?? 0);
  const [location, setLocation] = useState(defaultValues?.location ?? "");
  const [maxTotal, setMaxTotal] = useState(defaultValues?.maxTotal ?? "");
  const [error, setError] = useState("");

  const effectiveCheckIn =
    normalizeStayTimestamp(checkIn) || (today ? `${today}T14:00` : "");
  const effectiveCheckOut =
    normalizeStayTimestamp(checkOut) ||
    (effectiveCheckIn ? addHours(effectiveCheckIn, minimumHours) : "");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateStayWindow(
      effectiveCheckIn,
      effectiveCheckOut,
      today || undefined,
      minimumHours,
    );
    if (!validation.valid) {
      setError(validation.message ?? "Choose a valid stay window.");
      return;
    }
    const params = new URLSearchParams();
    params.set("checkIn", effectiveCheckIn);
    params.set("checkOut", effectiveCheckOut);
    params.set("adults", String(adults));
    params.set("children", String(children));
    if (location.trim()) {
      params.set("q", location.trim());
    }
    const budget = Number(maxTotal);
    if (maxTotal.trim() && Number.isFinite(budget) && budget > 0) {
      params.set("maxTotal", String(Math.round(budget)));
    }
    router.push(`/explore/search?${params.toString()}`);
  }

  return (
    <StaySearchBar
      idPrefix="explore"
      ariaLabel="Search marketplace stays"
      onSubmit={submit}
      whereLabel="Where"
      whereHtmlFor="explore-location"
      whereField={
        <div className="relative">
          <MapPin
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mt-muted"
            aria-hidden
          />
          <Input
            id="explore-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="City or property"
            className="h-[42px] rounded-[10px] border-mt-line bg-mt-surface pl-9 text-[13.5px] font-medium text-mt-ink"
          />
        </div>
      }
      checkIn={effectiveCheckIn}
      checkOut={effectiveCheckOut}
      minDate={today || undefined}
      minimumHours={minimumHours}
      datesRequired
      onDatesChange={({ checkIn: nextIn, checkOut: nextOut }) => {
        setCheckIn(nextIn);
        setCheckOut(nextOut);
        setError("");
      }}
      adults={adults}
      onAdultsChange={setAdults}
      childrenCount={children}
      onChildrenChange={setChildren}
      extraField={
        <div className="inline-flex items-center gap-2 text-[12px] text-mt-muted">
          <span>Budget</span>
          <CustomSelect
            id="explore-max-total"
            value={maxTotal}
            onChange={setMaxTotal}
            options={BUDGET_OPTIONS}
            ariaLabel="Maximum stay budget"
            className="w-36"
            buttonClassName="h-8 rounded-[8px] px-2.5 text-[12.5px]"
          />
        </div>
      }
      submitLabel="Apply filters"
      error={error}
      className={className}
    />
  );
}
