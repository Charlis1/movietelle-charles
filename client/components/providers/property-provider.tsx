"use client";

import { parseHostSlugFromPathname } from "@/lib/host-desk-path";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const STORAGE_KEY = "movietelle:selected-property:v1";
const ALL = "all";

interface PropertyFilterContextValue {
  selectedPropertyId: string;
  setSelectedPropertyId: (id: string) => void;
}

const PropertyFilterContext = createContext<PropertyFilterContextValue | null>(
  null,
);

export function PropertyProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const hostSlug = parseHostSlugFromPathname(pathname);
  // Property ids belong to one host, so the selection is stored and reset per
  // host workspace instead of leaking across them.
  const storageKey = `${STORAGE_KEY}:${hostSlug ?? "default"}`;
  const [selectedPropertyId, setSelectedPropertyId] = useState(ALL);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSelectedPropertyId(window.localStorage.getItem(storageKey) ?? ALL);
      setHydratedKey(storageKey);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [storageKey]);

  useEffect(() => {
    if (hydratedKey !== storageKey) {
      return;
    }
    window.localStorage.setItem(storageKey, selectedPropertyId);
  }, [hydratedKey, storageKey, selectedPropertyId]);

  const value = useMemo(
    () => ({ selectedPropertyId, setSelectedPropertyId }),
    [selectedPropertyId],
  );

  return (
    <PropertyFilterContext.Provider value={value}>
      {children}
    </PropertyFilterContext.Provider>
  );
}

export function usePropertyFilter(): PropertyFilterContextValue {
  const context = useContext(PropertyFilterContext);
  if (!context) {
    throw new Error("usePropertyFilter must be used inside PropertyProvider");
  }
  return context;
}
