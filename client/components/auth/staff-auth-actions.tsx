"use client";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { clearAdminAccessTokenCache } from "@/services/http/admin-fetch";
import { httpGetStaffProfile } from "@/services/http/staff-profile-api";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { isNeonAuthConfigured } from "@/lib/auth/config";

const emptySubscribe = () => () => {};
const getMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    getMountedSnapshot,
    getServerMountedSnapshot,
  );
}

export function StaffAuthActions() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id;
  const email = session?.user?.email;
  const mounted = useMounted();
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let cancelled = false;
    void httpGetStaffProfile()
      .then((profile) => {
        if (cancelled) {
          return;
        }
        setLoadedForUserId(userId);
        setProfileName(
          profile
            ? `${profile.firstName} ${profile.lastName}`
            : (email ?? null),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedForUserId(userId);
          setProfileName(email ?? null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, email]);

  const displayName =
    loadedForUserId === userId && profileName ? profileName : email;

  // The session cache can resolve synchronously on the client while SSR has
  // no session yet. Keep the first client render identical to the server HTML
  // and swap in the real auth state after mount.
  if (!mounted) {
    return (
      <span className="text-xs text-muted" aria-live="polite">
        Session…
      </span>
    );
  }

  if (!isNeonAuthConfigured()) {
    return null;
  }

  if (isPending) {
    return (
      <span className="text-xs text-muted" aria-live="polite">
        Session…
      </span>
    );
  }

  if (!session?.user) {
    return (
      <Button
        size="sm"
        variant="ghost"
        onClick={() => router.push("/auth/sign-in")}
      >
        Sign in
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="hidden max-w-35 truncate text-xs text-muted sm:inline">
        {displayName ?? session.user.email}
      </span>
      <Button
        size="sm"
        variant="ghost"
        onClick={async () => {
          clearAdminAccessTokenCache();
          await authClient.signOut();
          router.replace("/auth/sign-in");
        }}
      >
        Sign out
      </Button>
    </div>
  );
}
