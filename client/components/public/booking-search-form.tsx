"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { StaySearchBar } from "@/components/public/stay-search-bar";
import { CustomSelect } from "@/components/ui/custom-select";
import { usePublicHref } from "@/hooks/use-public-href";
import { useToday } from "@/hooks/use-today";
import { addDays } from "@/lib/dates";
import { useRouter } from "next/navigation";
import { useState } from "react";

export interface BookingSearchValues {
  property: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
}

function searchHref(values: BookingSearchValues): string {
  const params = new URLSearchParams();
  if (values.property) params.set("property", values.property);
  params.set("checkIn", values.checkIn);
  params.set("checkOut", values.checkOut);
  params.set("adults", String(values.adults));
  params.set("children", String(values.children));
  return `/search?${params.toString()}`;
}

export function BookingSearchForm({
  initial,
  variant = "card",
  layout = "horizontal",
  submitLabel = "Check availability",
  autoApply,
  className,
}: {
  initial?: Partial<BookingSearchValues>;
  variant?: "hero" | "card" | "inline";
  layout?: "horizontal" | "stacked";
  submitLabel?: string;
  autoApply?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const publicHref = usePublicHref();
  const today = useToday();
  const { data, ready } = useAppData();
  const isAutoApply = autoApply ?? variant === "inline";
  const [values, setValues] = useState<BookingSearchValues>({
    property: initial?.property ?? "",
    checkIn: initial?.checkIn ?? "",
    checkOut: initial?.checkOut ?? "",
    adults: initial?.adults ?? 2,
    children: initial?.children ?? 0,
  });
  const [error, setError] = useState("");
  const effectiveCheckIn = values.checkIn || today;
  const effectiveValues: BookingSearchValues = {
    ...values,
    checkIn: effectiveCheckIn,
    checkOut:
      values.checkOut || (effectiveCheckIn ? addDays(effectiveCheckIn, 2) : ""),
  };

  const propertyOptions = !ready
    ? [{ value: "", label: "Loading properties…" }]
    : data.properties.length === 0
      ? [{ value: "", label: "Any property" }]
      : [
          { value: "", label: "Any property" },
          ...data.properties.map((property) => ({
            value: property.slug,
            label: `${property.name} · ${property.city}`,
          })),
        ];

  const applyNow = (next: BookingSearchValues) => {
    const resolvedCheckIn = next.checkIn || today;
    const resolvedCheckOut =
      next.checkOut || (resolvedCheckIn ? addDays(resolvedCheckIn, 2) : "");
    if (
      !resolvedCheckIn ||
      !resolvedCheckOut ||
      resolvedCheckOut <= resolvedCheckIn ||
      (today && resolvedCheckIn < today)
    ) {
      return;
    }
    router.replace(
      publicHref(
        searchHref({
          ...next,
          checkIn: resolvedCheckIn,
          checkOut: resolvedCheckOut,
        }),
      ),
      { scroll: false },
    );
  };

  const update = <K extends keyof BookingSearchValues>(
    key: K,
    value: BookingSearchValues[K],
  ) => {
    const next = { ...values, [key]: value };
    setValues(next);
    setError("");
    if (isAutoApply) {
      applyNow(next);
    }
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!effectiveValues.checkIn || !effectiveValues.checkOut) {
      setError("Choose your check-in and check-out dates.");
      return;
    }
    if (effectiveValues.checkOut <= effectiveValues.checkIn) {
      setError("Check-out must be after check-in.");
      return;
    }
    if (today && effectiveValues.checkIn < today) {
      setError("Check-in cannot be in the past.");
      return;
    }
    router.push(publicHref(searchHref(effectiveValues)));
  };

  const summaryNote =
    ready && data.properties.length === 0
      ? "No properties published yet"
      : "Instant confirmation";

  return (
    <StaySearchBar
      idPrefix="search"
      ariaLabel="Search room availability"
      onSubmit={submit}
      whereLabel="Where"
      whereHtmlFor="search-property"
      whereField={
        <CustomSelect
          id="search-property"
          value={values.property}
          onChange={(next) => update("property", next)}
          options={propertyOptions}
          ariaLabel="Select property"
          searchable
          searchPlaceholder="Search property or city…"
        />
      }
      checkIn={effectiveValues.checkIn}
      checkOut={effectiveValues.checkOut}
      minDate={today || undefined}
      onDatesChange={({ checkIn, checkOut }) => {
        const next = { ...values, checkIn, checkOut };
        setValues(next);
        setError("");
        if (isAutoApply) {
          applyNow(next);
        }
      }}
      adults={values.adults}
      onAdultsChange={(next) => update("adults", next)}
      childrenCount={values.children}
      onChildrenChange={(next) => update("children", next)}
      submitLabel={submitLabel}
      hideSubmit={isAutoApply}
      summaryNote={summaryNote}
      error={error}
      variant={variant}
      layout={layout}
      className={className}
    />
  );
}
