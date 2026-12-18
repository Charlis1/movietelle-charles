"use client";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { clearAdminAccessTokenCache } from "@/services/http/admin-fetch";
import { useRouter } from "next/navigation";

const neonAuthUiEnabled = process.env.NEXT_PUBLIC_NEON_AUTH_ENABLED === "true";

export function StaffAuthActions() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  if (!neonAuthUiEnabled) {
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
        {session.user.email}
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
