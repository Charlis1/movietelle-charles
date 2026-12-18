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
    adults: initial?.adults ?? 2,
    children: initial?.children ?? 0,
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
            ? "sm:grid-cols-2 lg:grid-cols-5"
            : "sm:grid-cols-2 lg:grid-cols-4",
        )}
      >
        <Field label="Where" htmlFor="search-property">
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
        <div className="grid grid-cols-2 gap-3">
          <Field label="Adults" htmlFor="search-adults">
            <Select
              id="search-adults"
              value={values.adults}
              onChange={(event) => update("adults", Number(event.target.value))}
            >
              {[1, 2, 3, 4, 5, 6].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Children" htmlFor="search-children">
            <Select
              id="search-children"
              value={values.children}
              onChange={(event) =>
                update("children", Number(event.target.value))
              }
            >
              {[0, 1, 2, 3, 4].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden />
            Flexible dates
          </span>
          <span className="flex items-center gap-1.5">
            <Users className="size-3.5" aria-hidden />
            Instant confirmation
          </span>
        </p>
        <Button type="submit" variant="primary" size="lg">
          <Search className="size-4" aria-hidden />
          {submitLabel}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
