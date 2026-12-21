"use client";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { useToday } from "@/hooks/use-today";
import { addDays } from "@/lib/dates";
import { CalendarDays, MapPin, Search, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
  const [checkIn, setCheckIn] = useState(defaultValues?.checkIn ?? "");
  const [checkOut, setCheckOut] = useState(defaultValues?.checkOut ?? "");
  const [adults, setAdults] = useState(defaultValues?.adults ?? 2);
  const [children, setChildren] = useState(defaultValues?.children ?? 0);
  const [location, setLocation] = useState(defaultValues?.location ?? "");
  const [maxTotal, setMaxTotal] = useState(defaultValues?.maxTotal ?? "");
  const [error, setError] = useState("");

  const effectiveCheckIn = checkIn || (today ? addDays(today, 1) : "");
  const effectiveCheckOut = checkOut || (today ? addDays(today, 3) : "");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!effectiveCheckIn || !effectiveCheckOut) {
      setError("Choose your check-in and check-out dates.");
      return;
    }
    if (effectiveCheckOut <= effectiveCheckIn) {
      setError("Check-out must be after check-in.");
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
    <form
      onSubmit={submit}
      className={`rounded-card border border-line bg-surface p-5 shadow-subtle ${className ?? ""}`}
    >
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        <Field label="Location" htmlFor="explore-location">
          <div className="relative">
            <MapPin
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Input
              id="explore-location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="City or property"
              className="pl-9"
            />
          </div>
        </Field>
        <Field label="Check-in" htmlFor="explore-check-in" required>
          <div className="relative">
            <CalendarDays
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Input
              id="explore-check-in"
              type="date"
              value={effectiveCheckIn}
              onChange={(event) => setCheckIn(event.target.value)}
              className="pl-9"
              required
            />
          </div>
        </Field>
        <Field label="Check-out" htmlFor="explore-check-out" required>
          <Input
            id="explore-check-out"
            type="date"
            value={effectiveCheckOut}
            onChange={(event) => setCheckOut(event.target.value)}
            required
          />
        </Field>
        <Field label="Guests" htmlFor="explore-adults">
          <div className="relative">
            <Users
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Select
              id="explore-adults"
              value={String(adults)}
              onChange={(event) => setAdults(Number(event.target.value))}
              className="pl-9"
            >
              {[1, 2, 3, 4, 5, 6].map((count) => (
                <option key={count} value={count}>
                  {count} {count === 1 ? "adult" : "adults"}
                </option>
              ))}
            </Select>
          </div>
        </Field>
        <Field label="Children" htmlFor="explore-children">
          <Select
            id="explore-children"
            value={String(children)}
            onChange={(event) => setChildren(Number(event.target.value))}
          >
            {[0, 1, 2, 3, 4].map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Max stay total"
          htmlFor="explore-max-total"
          hint="Optional budget for the whole stay (PHP)."
        >
          <Input
            id="explore-max-total"
            type="number"
            min={0}
            step={100}
            value={maxTotal}
            onChange={(event) => setMaxTotal(event.target.value)}
            placeholder="Any"
          />
        </Field>
      </div>
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      <Button type="submit" className="mt-4 w-full md:w-auto">
        <Search className="size-4" aria-hidden />
        Search all hosts
      </Button>
    </form>
  );
}
