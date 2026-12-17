"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Baby,
  CalendarDays,
  ChevronRight,
  Hotel,
  Search,
  UserRound,
  Users,
} from "lucide-react";
import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { useNow } from "@/hooks/use-now";
import { useToday } from "@/hooks/use-today";
import { addDays } from "@/lib/dates";
import {
  searchAvailability,
  validateStayDates,
} from "@/services/booking/availability";
import { cn } from "@/lib/cn";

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

/**
 * Inline (rooms) variant copies the hero location-picker button
 * (MovietelleHero) exactly, as a label-less transparent row per field:
 * the button's own flex/h-9/px-3.5 classes, a left group (icon + value,
 * gap-1.5) and a right group (meta + chevron). Controls carry
 * aria-labels in place of visible labels, and keep the UA focus outline
 * like the hero button. The section uses the hero picker's light
 * liquid-glass style — translucent white fill, white border and
 * backdrop-blur — with dark ink-token text/icons, so the form and the hero
 * button share one style. Applied directly to native controls (no
 * descendant overrides) so the shared light primitives' utilities cannot
 * conflict.
 */
const inlineRowClasses =
  "flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-ink/15 bg-white/10 px-3.5 text-[12.5px] font-medium text-ink transition-colors hover:border-ink/30 hover:bg-white/35 focus-within:border-ink/35 focus-within:bg-white/45 focus-within:ring-2 focus-within:ring-ink/10";

const inlineFieldClasses =
  "min-w-0 flex-1 cursor-pointer bg-transparent text-[12.5px] font-medium text-ink scheme-light [&::-webkit-calendar-picker-indicator]:opacity-50 focus:outline-none";

const inlineSubmitClasses =
  "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/20 bg-ink px-3.5 text-[12.5px] font-semibold text-canvas shadow-sm transition-all hover:-translate-y-0.5 hover:border-white/35 hover:bg-ink/90 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/35 focus-visible:ring-offset-2 focus-visible:ring-offset-white/60";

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
  const now = useNow();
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
  const isInline = variant === "inline";
  // Real counterpart to the hero picker's "N open" meta: rooms available
  // for the selected property (or all properties) and current dates.
  // Gated on `today` so counts are only computed after mount.
  const { checkIn, checkOut, adults, children } = effectiveValues;
  const openCount = useMemo(() => {
    if (!isInline || !today) return undefined;
    if (!validateStayDates(checkIn, checkOut, today).valid) return undefined;
    return searchAvailability(data, {
      checkIn,
      checkOut,
      adults,
      children,
      propertySlug: values.property || undefined,
      now,
    }).reduce((sum, result) => sum + result.availableCount, 0);
  }, [
    isInline,
    today,
    now,
    data,
    checkIn,
    checkOut,
    adults,
    children,
    values.property,
  ]);
  const propertyOptions = (
    <>
      <option value="">Any property</option>
      {data.properties.map((property) => (
        <option key={property.id} value={property.slug}>
          {property.name} · {property.city}
        </option>
      ))}
    </>
  );
  const adultOptions = [1, 2, 3, 4, 5, 6].map((count) => (
    <option key={count} value={count}>
      {count}
    </option>
  ));
  const childOptions = [0, 1, 2, 3, 4].map((count) => (
    <option key={count} value={count}>
      {count}
    </option>
  ));
  // Label-less inline rows read as their value, e.g. "2 adults".
  const inlineAdultOptions = [1, 2, 3, 4, 5, 6].map((count) => (
    <option key={count} value={count}>
      {count} {count === 1 ? "adult" : "adults"}
    </option>
  ));
  const inlineChildOptions = [0, 1, 2, 3, 4].map((count) => (
    <option key={count} value={count}>
      {count} {count === 1 ? "child" : "children"}
    </option>
  ));
  const submitContent = (
    <>
      <Search className="size-4" aria-hidden />
      {submitLabel}
    </>
  );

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
        variant === "inline" &&
          "rounded-[18px] border border-white/55 bg-[#D2A09F]/15 [background-image:radial-gradient(ellipse_at_18%_12%,rgba(210,160,159,0.32),transparent_58%),radial-gradient(ellipse_at_86%_86%,rgba(148,151,160,0.2),transparent_58%)] p-5 text-ink shadow-[0_8px_28px_rgba(28,23,23,0.1)] backdrop-blur-2xl sm:p-6",
        className,
      )}
    >
      <div
        className={cn(
          "grid gap-4",
          variant === "inline"
            ? "sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_0.85fr_0.85fr]"
            : "sm:grid-cols-2 lg:grid-cols-4",
        )}
      >
        <Field label="Where" htmlFor="search-property">
          {isInline ? (
            <div className={inlineRowClasses}>
              <span className="inline-flex min-w-0 flex-1 items-center gap-1.5">
                <Hotel
                  className="size-3.5 shrink-0 text-ink/75"
                  aria-hidden
                />
                <select
                  id="search-property"
                  aria-label="Where"
                  className={cn(inlineFieldClasses, "truncate appearance-none")}
                  value={values.property}
                  onChange={(event) => update("property", event.target.value)}
                >
                  {propertyOptions}
                </select>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] text-ink/60">
                {openCount !== undefined ? <span>{openCount} open</span> : null}
                <span className="inline-flex">
                  <ChevronRight
                    className="size-3.5 text-ink/70"
                    aria-hidden
                  />
                </span>
              </span>
            </div>
          ) : (
            <Select
              id="search-property"
              value={values.property}
              onChange={(event) => update("property", event.target.value)}
            >
              {propertyOptions}
            </Select>
          )}
        </Field>
        <Field
          label={isInline ? "From" : "Check-in"}
          htmlFor="search-check-in"
          hint={variant === "hero" ? "From 3:00 PM" : undefined}
        >
          {isInline ? (
            <div className={inlineRowClasses}>
              <span className="inline-flex min-w-0 flex-1 items-center gap-1.5">
                <CalendarDays
                  className="size-3.5 shrink-0 text-ink/75"
                  aria-hidden
                />
                <input
                  id="search-check-in"
                  aria-label="Check-in"
                  type="date"
                  className={inlineFieldClasses}
                  min={today || undefined}
                  value={effectiveValues.checkIn}
                  onChange={(event) => update("checkIn", event.target.value)}
                />
              </span>
            </div>
          ) : (
            <Input
              id="search-check-in"
              type="date"
              min={today || undefined}
              value={effectiveValues.checkIn}
              onChange={(event) => update("checkIn", event.target.value)}
            />
          )}
        </Field>
        <Field
          label={isInline ? "To" : "Check-out"}
          htmlFor="search-check-out"
          hint={variant === "hero" ? "By 11:00 AM" : undefined}
        >
          {isInline ? (
            <div className={inlineRowClasses}>
              <span className="inline-flex min-w-0 flex-1 items-center gap-1.5">
                <CalendarDays
                  className="size-3.5 shrink-0 text-ink/75"
                  aria-hidden
                />
                <input
                  id="search-check-out"
                  aria-label="Check-out"
                  type="date"
                  className={inlineFieldClasses}
                  min={effectiveValues.checkIn || today || undefined}
                  value={effectiveValues.checkOut}
                  onChange={(event) => update("checkOut", event.target.value)}
                />
              </span>
            </div>
          ) : (
            <Input
              id="search-check-out"
              type="date"
              min={effectiveValues.checkIn || today || undefined}
              value={effectiveValues.checkOut}
              onChange={(event) => update("checkOut", event.target.value)}
            />
          )}
        </Field>
        <div className={isInline ? "contents" : "grid grid-cols-2 gap-3"}>
          <Field
            label="Adults"
            htmlFor="search-adults"
          >
            {isInline ? (
              <div className={inlineRowClasses}>
                <span className="inline-flex min-w-0 flex-1 items-center gap-1.5">
                  <UserRound
                    className="size-3.5 shrink-0 text-ink/75"
                    aria-hidden
                  />
                  <select
                    id="search-adults"
                    aria-label="Adults"
                    className={cn(inlineFieldClasses, "appearance-none")}
                    value={values.adults}
                    onChange={(event) =>
                      update("adults", Number(event.target.value))
                    }
                  >
                    {inlineAdultOptions}
                  </select>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] text-ink/60">
                  <span className="inline-flex">
                    <ChevronRight
                      className="size-3.5 text-ink/70"
                      aria-hidden
                    />
                  </span>
                </span>
              </div>
            ) : (
              <Select
                id="search-adults"
                value={values.adults}
                onChange={(event) =>
                  update("adults", Number(event.target.value))
                }
              >
                {adultOptions}
              </Select>
            )}
          </Field>
          <Field
            label="Children"
            htmlFor="search-children"
          >
            {isInline ? (
              <div className={inlineRowClasses}>
                <span className="inline-flex min-w-0 flex-1 items-center gap-1.5">
                  <Baby
                    className="size-3.5 shrink-0 text-ink/75"
                    aria-hidden
                  />
                  <select
                    id="search-children"
                    aria-label="Children"
                    className={cn(inlineFieldClasses, "appearance-none")}
                    value={values.children}
                    onChange={(event) =>
                      update("children", Number(event.target.value))
                    }
                  >
                    {inlineChildOptions}
                  </select>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] text-ink/60">
                  <span className="inline-flex">
                    <ChevronRight
                      className="size-3.5 text-ink/70"
                      aria-hidden
                    />
                  </span>
                </span>
              </div>
            ) : (
              <Select
                id="search-children"
                value={values.children}
                onChange={(event) =>
                  update("children", Number(event.target.value))
                }
              >
                {childOptions}
              </Select>
            )}
          </Field>
        </div>
      </div>
      <div
        className={cn(
          "flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between",
          variant === "inline"
            ? "border-t border-ink/10"
            : "border-t border-line",
        )}
      >
        <p
          className={cn(
            "flex flex-wrap items-center gap-x-4 gap-y-1",
            variant === "inline"
              ? "text-[11.5px] text-ink/60"
              : "text-[11px] text-muted",
          )}
        >
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden />
            Flexible dates
          </span>
          <span className="flex items-center gap-1.5">
            <Users className="size-3.5" aria-hidden />
            Instant confirmation
          </span>
        </p>
        {isInline ? (
          <button type="submit" className={inlineSubmitClasses}>
            {submitContent}
          </button>
        ) : (
          <Button type="submit" variant="primary" size="lg">
            {submitContent}
          </Button>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
