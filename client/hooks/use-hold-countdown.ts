"use client";

import { useEffect, useState } from "react";

export function useHoldCountdown(expiresAt: string | null | undefined): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) {
      return;
    }
    // Anchor the countdown to the current time whenever a hold/lock begins (or
    // is updated) so a cooldown always starts at its full duration (e.g. 5:00)
    // instead of being inflated by however long the page was mounted before it.
    // Defer the state update so it is not a synchronous setState inside the
    // effect; `Date.now()` stays out of the render body to satisfy the purity
    // rule.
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
