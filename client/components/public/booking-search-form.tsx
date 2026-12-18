"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/cn";
import { addDays } from "@/lib/dates";
import { CalendarDays, Search, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export interface BookingSearchValues {
  property: string;
  checkIn: string;
  checkOut: string;
}

function searchHref(values: BookingSearchValues): string {
  const params = new URLSearchParams();
  if (values.property) params.set("property", values.property);
  params.set("checkIn", values.checkIn);
  params.set("checkOut", values.checkOut);
  return `/search?${params.toString()}`;
}

export function BookingSearchForm({
  initial,
  variant = "card",
  submitLabel = "Check availability",
  className,
}: {
  initial?: Partial<BookingSearchValues>;
  variant?: "hero" | "card" | "inline";
  submitLabel?: string;
  className?: string;
}) {
  const router = useRouter();
  const today = useToday();
  const { data } = useAppData();
  const [values, setValues] = useState<BookingSearchValues>({
    property: initial?.property ?? "",
    checkIn: initial?.checkIn ?? "",
    checkOut: initial?.checkOut ?? "",
  });
  const [error, setError] = useState("");
  // Dates are derived until the guest edits them. This keeps the form stable
  // during prerender, when the current day is not yet available.
  const effectiveValues: BookingSearchValues = {
    ...values,
    checkIn: values.checkIn || (today ? addDays(today, 1) : ""),
    checkOut: values.checkOut || (today ? addDays(today, 3) : ""),
  };

  const update = <K extends keyof BookingSearchValues>(
    key: K,
    value: BookingSearchValues[K],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
    setError("");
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
    router.push(searchHref(effectiveValues));
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Search room availability"
      className={cn(
        "grid gap-4",
        variant === "hero" &&
          "rounded-card border border-line bg-surface p-5 shadow-raised sm:p-6",
        variant === "card" &&
          "rounded-card border border-line bg-surface p-5 shadow-subtle",
        className,
      )}
    >
      <div
        className={cn(
          "grid gap-4",
          variant === "inline"
            ? "sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto] lg:items-end"
            : "sm:grid-cols-2",
        )}
      >
        <Field
          label="Where"
          htmlFor="search-property"
          className={variant === "inline" ? undefined : "sm:col-span-2"}
        >
          <Select
            id="search-property"
            value={values.property}
            onChange={(event) => update("property", event.target.value)}
          >
            <option value="">Any property</option>
            {data.properties.map((property) => (
              <option key={property.id} value={property.slug}>
                {property.name} · {property.city}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Check-in"
          htmlFor="search-check-in"
          hint={variant === "hero" ? "From 3:00 PM" : undefined}
        >
          <Input
            id="search-check-in"
            type="date"
            min={today || undefined}
            value={effectiveValues.checkIn}
            onChange={(event) => update("checkIn", event.target.value)}
          />
        </Field>
        <Field
          label="Check-out"
          htmlFor="search-check-out"
          hint={variant === "hero" ? "By 11:00 AM" : undefined}
        >
          <Input
            id="search-check-out"
            type="date"
            min={effectiveValues.checkIn || today || undefined}
            value={effectiveValues.checkOut}
            onChange={(event) => update("checkOut", event.target.value)}
          />
        </Field>
        {variant === "inline" ? (
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full sm:col-span-2 lg:col-span-1 lg:w-auto"
          >
            <Search className="size-4" aria-hidden />
            {submitLabel}
          </Button>
        ) : null}
      </div>
      {variant === "inline" ? null : (
        <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="size-3.5" aria-hidden />
              Flexible dates
            </span>
            <span className="flex items-center gap-1.5">
              <Zap className="size-3.5" aria-hidden />
              Instant confirmation
            </span>
          </p>
          <Button type="submit" variant="primary" size="lg">
            <Search className="size-4" aria-hidden />
            {submitLabel}
          </Button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
