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

  return (
    <DropdownMenu
      label={selected?.name ?? "All properties"}
      icon={<Building2 className="size-3.5 text-muted" aria-hidden />}
      variant="ghost"
      size="sm"
      align="left"
      side="top"
      items={[
        {
          label: "All properties",
          onSelect: () => setSelectedPropertyId("all"),
        },
        ...data.properties.map((property) => ({
          label: property.name,
          onSelect: () => setSelectedPropertyId(property.id),
        })),
      ]}
    />
  );
}
