"use client";

import { cn } from "@/lib/cn";
import { Check } from "lucide-react";

export function AmenityChipGroup({
  options,
  selected,
  onChange,
  label = "Amenities",
}: {
  options: readonly string[];
  selected: string[];
  onChange: (next: string[]) => void;
  label?: string;
}) {
  const toggle = (amenity: string) => {
    const exists = selected.includes(amenity);
    onChange(
      exists
        ? selected.filter((item) => item !== amenity)
        : [...selected, amenity],
    );
  };

  return (
    <fieldset
      aria-label={label}
      className="m-0 flex flex-wrap items-center gap-2 border-0 p-0"
    >
      {options.map((amenity) => {
        const active = selected.includes(amenity);
        return (
          <button
            key={amenity}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(amenity)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45",
              active
                ? "border-primary bg-primary/8 text-primary"
                : "border-line bg-surface text-muted hover:border-ink/30 hover:text-ink",
            )}
          >
            {active ? (
              <Check className="size-3.5 shrink-0" aria-hidden />
            ) : null}
            <span>{amenity}</span>
          </button>
        );
      })}
    </fieldset>
  );
}
