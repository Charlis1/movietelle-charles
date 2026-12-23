"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import {
  PublicActionLink,
  PublicPageHeading,
} from "@/components/layout/public/public-page-heading";
import { useAppData } from "@/components/providers/app-data-provider";
import { PropertyCard } from "@/components/public/property-card";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/skeleton";
import { usePublicHref } from "@/hooks/use-public-href";
import { Building2, MapPin, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

export function PropertyListingView() {
  const { data, ready } = useAppData();
  const publicHref = usePublicHref();
  const [searchQuery, setSearchQuery] = useState("");
  const [city, setCity] = useState("all");
  const [sort, setSort] = useState("recommended");

  const cities = useMemo(
    () =>
      Array.from(
        new Set(data.properties.map((property) => property.city)),
      ).toSorted((a, b) => a.localeCompare(b)),
    [data.properties],
  );

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = data.properties.filter((property) => {
      if (city !== "all" && property.city !== city) {
        return false;
      }
      if (q) {
        const haystack = [
          property.name,
          property.city,
          property.address,
          property.description,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });
    const withRates = filtered.map((property) => {
      const types = data.roomTypes.filter(
        (type) => type.propertyId === property.id,
      );
      return {
        property,
        startingRate: types.length
          ? Math.min(...types.map((type) => type.baseRate))
          : 0,
        roomTypeCount: types.length,
      };
    });
    if (sort === "price-low") {
      return withRates.toSorted(
        (first, second) => first.startingRate - second.startingRate,
      );
    }
    if (sort === "price-high") {
      return withRates.toSorted(
        (first, second) => second.startingRate - first.startingRate,
      );
    }
    if (sort === "name") {
      return withRates.toSorted((first, second) =>
        first.property.name.localeCompare(second.property.name),
      );
    }
    return withRates;
  }, [city, data.properties, data.roomTypes, searchQuery, sort]);

  if (!ready) {
    return <PageSkeleton />;
  }

  const hasActiveFilters = city !== "all" || searchQuery.trim().length > 0;

  return (
    <PublicContainer>
      <PublicPageHeading
        eyebrow="Properties"
        title="Find your kind of stay"
        description="Compare locations, room types, and nightly rates before choosing your dates."
        actions={
          <PublicActionLink
            href={publicHref("/search")}
            label="Check room availability"
          />
        }
      />

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-mt-muted"
            aria-hidden
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search properties by name, city, or address…"
            aria-label="Search properties"
            className="h-[42px] rounded-[10px] border-mt-line bg-mt-surface pr-9 pl-10 text-[13.5px]"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-mt-muted transition-colors hover:bg-mt-bg-alt hover:text-mt-ink"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
          <div className="sm:w-44">
            <CustomSelect
              value={city}
              onChange={setCity}
              ariaLabel="Filter by city"
              options={[
                { value: "all", label: "All locations" },
                ...cities.map((item) => ({ value: item, label: item })),
              ]}
            />
          </div>
          <div className="sm:w-44">
            <CustomSelect
              value={sort}
              onChange={setSort}
              ariaLabel="Sort properties"
              options={[
                { value: "recommended", label: "Recommended" },
                { value: "price-low", label: "Price: low to high" },
                { value: "price-high", label: "Price: high to low" },
                { value: "name", label: "Name A–Z" },
              ]}
            />
          </div>
        </div>
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-xs text-mt-muted">
        <Building2 className="size-3.5" aria-hidden />
        {rows.length} {rows.length === 1 ? "property" : "properties"}
      </p>

      {rows.length ? (
        <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ property, startingRate, roomTypeCount }) => (
            <PropertyCard
              key={property.id}
              property={property}
              startingRate={startingRate}
              roomTypeCount={roomTypeCount}
            />
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-[14px] border border-mt-line bg-mt-surface">
          <EmptyState
            icon={<Search className="size-4" aria-hidden />}
            title={
              hasActiveFilters
                ? "No properties match your filter"
                : "No properties listed yet"
            }
            description={
              hasActiveFilters
                ? "Try another location or clear your filter."
                : "Properties will appear here once published in this workspace."
            }
            action={
              hasActiveFilters ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setCity("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        </div>
      )}

      <p className="mt-8 flex items-center gap-1.5 text-[11px] text-muted">
        <MapPin className="size-3.5" aria-hidden />
        Availability and rates reflect live workspace data for each property.
      </p>
    </PublicContainer>
  );
}
