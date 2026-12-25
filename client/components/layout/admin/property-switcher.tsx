"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { DropdownMenu } from "@/components/ui/dropdown";
import { Building2 } from "lucide-react";

export function PropertySwitcher() {
  const { data } = useAppData();
  const { selectedPropertyId, setSelectedPropertyId } = usePropertyFilter();
  const selected = data.properties.find(
    (property) => property.id === selectedPropertyId,
  );

  if (data.properties.length === 0) {
    return (
      <button
        type="button"
        disabled
        aria-label="Filter by property (no properties yet)"
        className="inline-flex h-8 max-w-36 cursor-not-allowed items-center gap-1.5 rounded-[2px] border border-line bg-canvas/40 px-2.5 text-xs whitespace-nowrap text-muted opacity-55 sm:max-w-48"
      >
        <Building2 className="size-3.5 shrink-0 text-muted" aria-hidden />
        <span className="truncate">All properties</span>
      </button>
    );
  }

  return (
    <DropdownMenu
      ariaLabel="Filter by property"
      label={selected?.name ?? "All properties"}
      icon={<Building2 className="size-3.5 text-muted" aria-hidden />}
      variant="outline"
      size="sm"
      align="left"
      side="bottom"
      triggerClassName="max-w-36 rounded-[2px]! border-line bg-canvas/60 px-2.5 text-xs text-ink hover:bg-surface sm:max-w-48"
      menuClassName="min-w-48"
      items={[
        {
          label: "All properties",
          active: selectedPropertyId === "all",
          onSelect: () => setSelectedPropertyId("all"),
        },
        ...data.properties.map((property) => ({
          label: property.name,
          active: selectedPropertyId === property.id,
          onSelect: () => setSelectedPropertyId(property.id),
        })),
      ]}
    />
  );
}
