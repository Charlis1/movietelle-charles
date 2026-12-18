"use client";

import { toISODate } from "@/lib/dates";
import { createContext, useContext, useEffect, useState } from "react";

const TodayContext = createContext("");

/**
 * Time is read after mount so Client Components can be prerendered safely
 * with Cache Components enabled. Components should render a placeholder while
 * the value is empty.
 */
export function TodayProvider({ children }: { children: React.ReactNode }) {
  const [today, setToday] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setToday(toISODate(new Date()));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <TodayContext.Provider value={today}>{children}</TodayContext.Provider>
  );
}

export function useToday(): string {
  return useContext(TodayContext);
}
