"use client";

import { useToday } from "@/hooks/use-today";

/** Current year, read after mount (Cache Components rejects `new Date()` during prerender). */
export function FooterYear() {
  const today = useToday();
  return (
    <span suppressHydrationWarning>{today ? today.slice(0, 4) : ""}</span>
  );
}
