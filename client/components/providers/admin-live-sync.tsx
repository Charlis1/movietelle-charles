"use client";

import { useActiveOrganizationSlug } from "@/hooks/use-active-organization-slug";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import {
  httpSealAdminQueuesLiveQuery,
  type AdminQueueLiveRow,
} from "@/services/repositories/admin-realtime-api";

import {
  createRealtimeClient,
  type LiveQuerySnapshot,
  type MaterializedLiveQuerySubscription,
  type SealedLiveQuery,
} from "@neon/realtime/client";
import { useEffect, useRef } from "react";

const REALTIME_URL = process.env.NEXT_PUBLIC_NEON_REALTIME_URL?.trim();

let sharedClient: ReturnType<typeof createRealtimeClient> | null = null;

function getRealtimeClient() {
  if (!REALTIME_URL) {
    return null;
  }
  if (!sharedClient) {
    sharedClient = createRealtimeClient({ url: REALTIME_URL });
  }
  return sharedClient;
}

const REFRESH_DEBOUNCE_MS = 400;

export function AdminLiveSync() {
  const { refreshSnapshotFromApi } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const activeHostSlug = useActiveOrganizationSlug();
  const refreshRef = useRef(refreshSnapshotFromApi);

  useEffect(() => {
    refreshRef.current = refreshSnapshotFromApi;
  }, [refreshSnapshotFromApi]);

  useEffect(() => {
    if (!REALTIME_URL) {
      return;
    }

    const client = getRealtimeClient();
    if (!client) {
      return;
    }

    let cancelled = false;
    let debounceTimer: number | null = null;
    let subscription: MaterializedLiveQuerySubscription<AdminQueueLiveRow> | null =
      null;
    let stopListener: (() => void) | null = null;
    let renewing = false;
    let sawBaseline = false;

    const scheduleRefresh = () => {
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        // The provider records the error state; don't leak a rejection here.
        void refreshRef.current().catch(() => {});
      }, REFRESH_DEBOUNCE_MS);
    };

    const sealForProperty = () =>
      httpSealAdminQueuesLiveQuery(selectedPropertyId);

    const attachListener = (
      sub: MaterializedLiveQuerySubscription<AdminQueueLiveRow>,
    ) => {
      stopListener?.();
      stopListener = sub.onChange(
        (snapshot: LiveQuerySnapshot<AdminQueueLiveRow>) => {
          if (snapshot.status === "stale" && !renewing && !cancelled) {
            renewing = true;
            void (async () => {
              try {
                const replacement = await sealForProperty();
                if (!cancelled && subscription) {
                  await subscription.renew(replacement);
                }
              } catch {
              } finally {
                renewing = false;
              }
            })();
            return;
          }
          if (snapshot.status === "live" && snapshot.data) {
            if (!sawBaseline) {
              sawBaseline = true;
              return;
            }
            scheduleRefresh();
          }
        },
      );
    };

    const start = async () => {
      try {
        const sealed: SealedLiveQuery<AdminQueueLiveRow> =
          await sealForProperty();
        if (cancelled) {
          return;
        }
        subscription = client.subscribe(sealed);
        attachListener(subscription);
      } catch {}
    };

    void start();

    return () => {
      cancelled = true;
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
      }
      stopListener?.();
      subscription?.unsubscribe();
    };
    // The organization header is read per request, so the subscription must be
    // re-sealed whenever the active host changes.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [activeHostSlug, selectedPropertyId]);

  return null;
}
