"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { PublicPageHeading } from "@/components/layout/public/public-page-heading";
import { useAppData } from "@/components/providers/app-data-provider";
import { PropertyCard } from "@/components/public/property-card";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput, Select } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/skeleton";
import { Building2, MapPin, Search } from "lucide-react";
import { useMemo, useState } from "react";

export function PropertyListingView() {
  const { data, ready } = useAppData();
  const [query, setQuery] = useState("");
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
    const term = query.trim().toLowerCase();
    const filtered = data.properties.filter((property) => {
      if (city !== "all" && property.city !== city) {
        return false;
      }
      if (!term) {
        return true;
      }
      return [
        property.name,
        property.city,
        property.province,
        property.address,
        property.description,
        ...property.amenities,
      ].some((value) => value.toLowerCase().includes(term));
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
  }, [city, data.properties, data.roomTypes, query, sort]);

  if (!ready) {
    return <PageSkeleton />;
  }

  return (
    <section className="relative overflow-hidden bg-[#FBF8F5]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px rgba(92, 58, 58, 0.07) 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />
        <div className="absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute top-10 -left-10 h-52 w-52 rounded-full bg-[#D2A09F]/20 blur-3xl" />
        <div className="absolute -right-10 bottom-8 h-56 w-56 rounded-full bg-primary/10 blur-3xl" />
      </div>
      <PublicContainer className="relative">
        <PublicPageHeading
          eyebrow="The collection"
          title="Find your kind of stay"
          description="Every property is looked after by our own team. Compare locations, room types, and nightly rates before choosing your dates."
        />

        <div className="mt-8 flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-subtle sm:flex-row sm:items-center">
          <SearchInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by property, city, or amenity…"
            aria-label="Search properties"
            className="w-full sm:max-w-sm"
          />
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <Select
              value={city}
              onChange={(event) => setCity(event.target.value)}
              aria-label="Filter by city"
              className="w-40"
            >
              <option
                value="all"
                onMouseEnter={(e) =>
                  ((e.target as HTMLOptionElement).style.textDecoration =
                    "underline")
                }
                onMouseLeave={(e) =>
                  ((e.target as HTMLOptionElement).style.textDecoration =
                    "none")
                }
              >
                All locations
              </option>
              {cities.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
            <Select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              aria-label="Sort properties"
              className="w-44"
            >
              <option value="recommended">Recommended</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="name">Name A–Z</option>
            </Select>
          </div>
        </div>

        {rows.length ? (
          <>
            <p className="mt-5 flex items-center gap-1.5 text-xs text-muted">
              <Building2 className="size-3.5" aria-hidden />
              {rows.length} {rows.length === 1 ? "property" : "properties"}
            </p>
            <div className="mt-4 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {rows.map(({ property, startingRate, roomTypeCount }) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  startingRate={startingRate}
                  roomTypeCount={roomTypeCount}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="mt-6 rounded-card border border-line bg-surface">
            <EmptyState
              icon={<Search className="size-4" aria-hidden />}
              title="No properties match your search"
              description="Try another city, amenity, or property name."
            />
          </div>
        )}

        <p className="mt-8 flex items-center gap-1.5 text-[11px] text-muted">
          <MapPin className="size-3.5" aria-hidden />
          All properties are fictional examples used by this frontend prototype.
        </p>
      </PublicContainer>
    </section>
  );
}
