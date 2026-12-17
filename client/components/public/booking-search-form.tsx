"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, MapPin, Search, Zap } from "lucide-react";
import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { useToday } from "@/hooks/use-today";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/cn";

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

const inlineControlClasses =
  "h-[52px] w-full rounded-full border border-white/20 !bg-[rgba(41,35,33,0.42)] px-4 !pl-11 text-[13px] font-medium !text-[#FFB6D2] [text-shadow:0_1px_2px_rgba(41,35,33,0.65)] placeholder:!text-[#FFB6D2]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_12px_30px_rgba(20,15,14,0.12)] backdrop-blur-2xl backdrop-saturate-150 transition-[border-color,background-color,box-shadow,transform] hover:border-white/35 focus:border-[#FFC0CB] focus:!bg-[rgba(41,35,33,0.58)] focus:outline-none focus:ring-0 focus:shadow-[0_0_0_3px_rgba(255,182,210,0.18),inset_0_1px_0_rgba(255,255,255,0.24)]";

const inlineSubmitClasses =
  "inline-flex h-[52px] min-w-[190px] shrink-0 items-center justify-center gap-2 rounded-[15px] border border-white/35 bg-[linear-gradient(120deg,rgba(255,182,210,0.92)_0%,rgba(255,192,203,0.82)_100%)] px-6 text-sm font-bold text-[#292321] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_10px_24px_rgba(255,182,210,0.14)] backdrop-blur-xl transition-[transform,background-color,box-shadow] hover:-translate-y-0.5 hover:bg-[linear-gradient(120deg,rgba(255,192,203,0.96)_0%,rgba(255,182,210,0.88)_100%)] hover:shadow-[0_14px_28px_rgba(255,182,210,0.20)] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFC0CB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#292321] sm:w-auto";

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
        variant === "inline" &&
          "rounded-[27px] border border-white/20 !bg-[rgba(41,35,33,0.78)] p-5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_18px_55px_rgba(20,15,14,0.20)] backdrop-blur-2xl backdrop-saturate-150 sm:px-7 sm:pt-6 sm:pb-[22px]",
        variant === "inline" && "gap-0",
        variant === "hero" &&
          "rounded-card border border-line bg-surface p-5 shadow-raised sm:p-6",
        variant === "card" &&
          "rounded-card border border-line bg-surface p-5 shadow-subtle",
        className,
      )}
    >
      <div
        className={cn(
          "grid grid-cols-1 gap-[14px]",
          variant === "inline"
            ? "min-[391px]:grid-cols-2 min-[701px]:grid-cols-3 lg:grid-cols-[1.35fr_1fr_1fr]"
            : "sm:grid-cols-2",
        )}
      >
        <Field
          label={variant === "inline" ? "Destination" : "Where"}
          htmlFor="search-property"
          className={
            variant === "inline"
              ? "gap-2 min-[391px]:col-span-2 min-[701px]:col-span-3 lg:col-span-1"
              : "sm:col-span-2"
          }
          labelClassName={
            variant === "inline"
              ? "text-[13px] font-bold !text-white"
              : undefined
          }
        >
          <div className={variant === "inline" ? "relative" : undefined}>
            {variant === "inline" ? (
              <MapPin
                className="pointer-events-none absolute top-1/2 left-4 z-10 size-5 -translate-y-1/2 text-[#FFB6D2]"
                strokeWidth={2.25}
                aria-hidden
              />
            ) : null}
            <Select
              id="search-property"
              className={
                variant === "inline" ? inlineControlClasses : undefined
              }
              iconClassName={
                variant === "inline" ? "size-4 text-[#FFB6D2]" : undefined
              }
              value={values.property}
              onChange={(event) => update("property", event.target.value)}
            >
              <option value="">
                {variant === "inline" ? "All properties" : "Any property"}
              </option>
              {data.properties.map((property) => (
                <option key={property.id} value={property.slug}>
                  {property.name} · {property.city}
                </option>
              ))}
            </Select>
          </div>
        </Field>
        <Field
          label="Check-in"
          htmlFor="search-check-in"
          className={variant === "inline" ? "gap-2" : undefined}
          labelClassName={
            variant === "inline"
              ? "text-[13px] font-bold !text-white"
              : undefined
          }
          hint={variant === "hero" ? "From 3:00 PM" : undefined}
        >
          <div className={variant === "inline" ? "relative" : undefined}>
            {variant === "inline" ? (
              <CalendarDays
                className="pointer-events-none absolute top-1/2 left-4 z-10 size-5 -translate-y-1/2 text-[#FFB6D2]"
                strokeWidth={2.25}
                aria-hidden
              />
            ) : null}
            <Input
              id="search-check-in"
              className={
                variant === "inline" ? inlineControlClasses : undefined
              }
              type="date"
              min={today || undefined}
              value={effectiveValues.checkIn}
              onChange={(event) => update("checkIn", event.target.value)}
            />
          </div>
        </Field>
        <Field
          label="Check-out"
          htmlFor="search-check-out"
          className={variant === "inline" ? "gap-2" : undefined}
          labelClassName={
            variant === "inline"
              ? "text-[13px] font-bold !text-white"
              : undefined
          }
          hint={variant === "hero" ? "By 11:00 AM" : undefined}
        >
          <div className={variant === "inline" ? "relative" : undefined}>
            {variant === "inline" ? (
              <CalendarDays
                className="pointer-events-none absolute top-1/2 left-4 z-10 size-5 -translate-y-1/2 text-[#FFB6D2]"
                strokeWidth={2.25}
                aria-hidden
              />
            ) : null}
            <Input
              id="search-check-out"
              className={
                variant === "inline" ? inlineControlClasses : undefined
              }
              type="date"
              min={effectiveValues.checkIn || today || undefined}
              value={effectiveValues.checkOut}
              onChange={(event) => update("checkOut", event.target.value)}
            />
          </div>
        </Field>
      </div>
      {variant === "inline" ? (
        <div className="mt-5 flex flex-col gap-3 border-t border-white/10 pt-[18px] sm:flex-row sm:items-center sm:justify-between">
          <p className="flex flex-wrap items-center gap-x-[22px] gap-y-1 text-[13px] text-[#e8dcde]">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="size-4 text-[#FFB6D2]" aria-hidden />
              Flexible dates
            </span>
            <span className="flex items-center gap-1.5">
              <Zap className="size-4 text-[#FFB6D2]" aria-hidden />
              Instant confirmation
            </span>
          </p>
          <button type="submit" className={inlineSubmitClasses}>
            <Search className="size-4" aria-hidden />
            {submitLabel}
          </button>
        </div>
      ) : (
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
