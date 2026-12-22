"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};
const getMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

/**
 * Hydration-safe mounted flag. The first client render matches the server
 * snapshot, then flips to true after mount.
 */
export function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    getMountedSnapshot,
    getServerMountedSnapshot,
  );
}
