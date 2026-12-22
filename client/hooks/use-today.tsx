"use client";

import { todayISO } from "@/lib/dates";
import { createContext, useContext, useEffect, useState } from "react";

const TodayContext = createContext("");

export function TodayProvider({ children }: { children: React.ReactNode }) {
  const [today, setToday] = useState("");

  useEffect(() => {
    const refresh = () => setToday(todayISO());
    const timer = window.setTimeout(refresh, 0);
    // Re-check each minute so a tab left open overnight rolls over to the new
    // Manila date. setState skips the render while the date is unchanged.
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, []);

  return (
    <TodayContext.Provider value={today}>{children}</TodayContext.Provider>
  );
}

export function useToday(): string {
  return useContext(TodayContext);
}
