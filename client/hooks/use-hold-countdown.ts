"use client";

import { useEffect, useState } from "react";

export function useHoldCountdown(expiresAt: string | null | undefined): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) {
      return;
    }
    // Re-anchor when the hold begins/changes so the countdown starts at its
    // full duration rather than page-mount time. Deferred setState per React rules.
    const reset = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      window.clearTimeout(reset);
      window.clearInterval(timer);
    };
  }, [expiresAt]);

  if (!expiresAt) {
    return 0;
  }
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1_000));
}

export function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}
