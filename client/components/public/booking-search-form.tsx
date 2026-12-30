"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { StaySearchBar } from "@/components/public/stay-search-bar";
import { CustomSelect } from "@/components/ui/custom-select";
import { usePublicHref } from "@/hooks/use-public-href";
import { useToday } from "@/hooks/use-today";
import { addHours, normalizeStayTimestamp } from "@/lib/dates";
import { validateStayWindow } from "@/controllers/stay-pricing";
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
  const minimumHours = data.settings.minimumHours;
  const [values, setValues] = useState<BookingSearchValues>({
    property: initial?.property ?? "",
    checkIn: normalizeStayTimestamp(initial?.checkIn ?? ""),
    checkOut: normalizeStayTimestamp(initial?.checkOut ?? ""),
    adults: initial?.adults ?? 2,
    children: initial?.children ?? 0,
  });
  const [error, setError] = useState("");
  const effectiveCheckIn =
    normalizeStayTimestamp(values.checkIn) ||
    (today ? `${today}T14:00` : "");
  const effectiveValues: BookingSearchValues = {
    ...values,
    checkIn: effectiveCheckIn,
    checkOut:
      normalizeStayTimestamp(values.checkOut) ||
      (effectiveCheckIn ? addHours(effectiveCheckIn, minimumHours) : ""),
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
      next.checkOut ||
      (resolvedCheckIn
        ? addHours(resolvedCheckIn, Math.max(4, minimumHours))
        : "");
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
    const validation = validateStayWindow(
      effectiveValues.checkIn,
      effectiveValues.checkOut,
      today || undefined,
      minimumHours,
    );
    if (!validation.valid) {
      setError(validation.message ?? "Choose a valid stay window.");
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
      minimumHours={minimumHours}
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
