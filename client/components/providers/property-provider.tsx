"use client";

import { parseHostSlugFromPathname } from "@/lib/host-desk-path";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";

const STORAGE_KEY = "movietelle:selected-property:v1";
const ALL = "all";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function emitSelectionChange() {
  for (const listener of listeners) {
    listener();
  }
}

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

  const selectedPropertyId = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(storageKey) ?? ALL;
      } catch {
        return ALL;
      }
    },
    () => ALL,
  );

  const setSelectedPropertyId = useCallback(
    (id: string) => {
      try {
        window.localStorage.setItem(storageKey, id);
      } catch {}
      emitSelectionChange();
    },
    [storageKey],
  );

  const value = useMemo(
    () => ({
      selectedPropertyId,
      setSelectedPropertyId,
    }),
    [selectedPropertyId, setSelectedPropertyId],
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
