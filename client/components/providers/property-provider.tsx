"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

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
  const [selectedPropertyId, setSelectedPropertyId] = useState(ALL);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        setSelectedPropertyId(stored);
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, selectedPropertyId);
  }, [hydrated, selectedPropertyId]);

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
