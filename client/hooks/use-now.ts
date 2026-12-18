"use client";

import { useSyncExternalStore } from "react";

const BUCKET_MS = 30_000;
let lastBucket = -1;
let lastIso = "1970-01-01T00:00:00.000Z";

function getSnapshot(): string {
  const bucket = Math.floor(Date.now() / BUCKET_MS);
  if (bucket !== lastBucket) {
    lastBucket = bucket;
    lastIso = new Date(bucket * BUCKET_MS).toISOString();
  }
  return lastIso;
}

function getServerSnapshot(): string {
  return "1970-01-01T00:00:00.000Z";
}

function subscribe(callback: () => void): () => void {
  const timer = window.setInterval(callback, BUCKET_MS);
  return () => window.clearInterval(timer);
}

export function useNow(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
