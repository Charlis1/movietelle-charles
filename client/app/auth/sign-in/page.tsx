"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCountdown, useHoldCountdown } from "@/hooks/use-hold-countdown";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { friendlyAuthMessage, isValidEmail } from "@/lib/email";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { clearAdminSessionCache } from "@/controllers/staff-profile-controller";

type RateLimitSnapshot = {
  email: string;
  lockedUntil: number | null;
  attemptsRemaining: number;
};

function normalizedEmail(email: string): string {
  return email.trim().toLowerCase();
}

function StaffSignInForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const { data: session } = authClient.useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [rateLimit, setRateLimit] = useState<RateLimitSnapshot | null>(null);

  useEffect(() => {
    if (session?.user && !pending) {
      router.replace(safeRedirectPath(searchParams.get("redirectTo")));
      router.refresh();
    }
  }, [session?.user, pending, router, searchParams]);
  const emailKey = normalizedEmail(email);
  const currentLimit = rateLimit?.email === emailKey ? rateLimit : null;
  const expiresAt = currentLimit?.lockedUntil
    ? new Date(currentLimit.lockedUntil).toISOString()
    : null;
  const remainingSeconds = useHoldCountdown(expiresAt);
  const locked = remainingSeconds > 0;

  const refreshRateLimit = useCallback(
    async (
      targetEmail: string,
      signal?: AbortSignal,
    ): Promise<RateLimitSnapshot | null> => {
      try {
        const response = await fetch("/api/auth/sign-in-rate-limit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: targetEmail }),
          signal,
          cache: "no-store",
        });
        if (!response.ok) {
          return null;
        }
        const result = (await response.json()) as {
          lockedUntil?: number | null;
          attemptsRemaining?: number;
        };
        const snapshot: RateLimitSnapshot = {
          email: normalizedEmail(targetEmail),
          lockedUntil:
            typeof result.lockedUntil === "number" ? result.lockedUntil : null,
          attemptsRemaining:
            typeof result.attemptsRemaining === "number"
              ? result.attemptsRemaining
              : 3,
        };
        if (!signal?.aborted) {
          setRateLimit(snapshot);
        }
        return snapshot;
      } catch {
        return null;
      }
    },
    [],
  );

  useEffect(() => {
    if (!isValidEmail(email)) {
      return;
    }
    const controller = new AbortController();
    void fetch("/api/auth/sign-in-rate-limit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          return null;
        }
        return (await response.json()) as {
          lockedUntil?: number | null;
          attemptsRemaining?: number;
        };
      })
      .then((result) => {
        if (!result || controller.signal.aborted) {
          return;
        }
        setRateLimit({
          email: normalizedEmail(email),
          lockedUntil:
            typeof result.lockedUntil === "number" ? result.lockedUntil : null,
          attemptsRemaining:
            typeof result.attemptsRemaining === "number"
              ? result.attemptsRemaining
              : 3,
        });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [email]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (locked) {
      return;
    }
    setPending(true);
    setError(null);
    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setError("Enter a valid email address.");
      setPending(false);
      return;
    }
    try {
      const { error: signInError } = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });
      if (signInError) {
        const status = (signInError as { status?: number }).status;
        const limitAfterAuthError = await refreshRateLimit(trimmedEmail);
        if (
          limitAfterAuthError?.lockedUntil &&
          limitAfterAuthError.lockedUntil > Date.now()
        ) {
          setError(null);
        } else if (status === 429) {
          setError(
            "A sign-in attempt is already processing. Try again shortly.",
          );
        } else {
          setError(
            friendlyAuthMessage(
              signInError.message,
              "Incorrect email or password.",
            ),
          );
        }
        return;
      }
      clearAdminSessionCache();
      queryClient.clear();
      setRateLimit({
        email: normalizedEmail(trimmedEmail),
        lockedUntil: null,
        attemptsRemaining: 3,
      });
      router.replace(safeRedirectPath(searchParams.get("redirectTo")));
      router.refresh();
    } catch (caught) {
      const status = (caught as { status?: number }).status;
      if (status === 401 || status === 429) {
        const limitAfterAuthError = await refreshRateLimit(trimmedEmail);
        if (
          limitAfterAuthError?.lockedUntil &&
          limitAfterAuthError.lockedUntil > Date.now()
        ) {
          setError(null);
        } else if (status === 429) {
          setError(
            "A sign-in attempt is already processing. Try again shortly.",
          );
        } else {
          setError(
            friendlyAuthMessage(
              caught instanceof Error ? caught.message : undefined,
              "Incorrect email or password.",
            ),
          );
        }
      } else {
        setError(userFacingError(caught, "Unable to sign in. Try again."));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} method="post" className="mt-8 space-y-4">
      {locked ? (
        <Alert tone="warning" title="Too many failed attempts">
          Try again in {formatCountdown(remainingSeconds)}.
        </Alert>
      ) : error ? (
        <Alert tone="danger">{error}</Alert>
      ) : null}
      <Field label="Email" htmlFor="email" required>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={locked}
        />
      </Field>
      <Field label="Password" htmlFor="password" required>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            className="pr-10"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={locked}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            disabled={locked}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {showPassword ? (
              <EyeOff className="size-4" aria-hidden />
            ) : (
              <Eye className="size-4" aria-hidden />
            )}
          </button>
        </div>
      </Field>
      <p className="text-right text-xs">
        <Link
          href="/auth/forgot-password"
          className="font-medium text-ink underline-offset-2 hover:underline"
        >
          Forgot password?
        </Link>
      </p>
      {!locked &&
      currentLimit &&
      currentLimit.attemptsRemaining < 3 &&
      currentLimit.attemptsRemaining > 0 ? (
        <p className="text-xs text-muted">
          {currentLimit.attemptsRemaining} attempt
          {currentLimit.attemptsRemaining === 1 ? "" : "s"} left before a
          temporary lock.
        </p>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        disabled={pending || locked}
      >
        {locked
          ? `Try again in ${formatCountdown(remainingSeconds)}`
          : pending
            ? "Signing in…"
            : "Sign in"}
      </Button>
    </form>
  );
}

function SignUpLink() {
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirectTo");
  const href = redirectTo
    ? `/auth/sign-up?redirectTo=${encodeURIComponent(redirectTo)}`
    : "/auth/sign-up";
  return (
    <Link
      href={href}
      className="font-medium text-ink underline-offset-2 hover:underline"
    >
      Create one
    </Link>
  );
}

export default function StaffSignInPage() {
  return (
    <section className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-12">
      <div className="space-y-2 text-center">
        <p className="text-[11px] uppercase tracking-wide text-muted">
          Movietelle staff
        </p>
        <h1 className="text-2xl font-semibold text-ink">Sign in</h1>
        <p className="text-sm text-muted">
          Use your Neon Auth account to open the admin workspace.
        </p>
      </div>

      <Suspense
        fallback={
          <div
            className="mt-8 space-y-4"
            aria-busy="true"
            aria-label="Loading sign-in form"
          >
            {["Email", "Password"].map((label) => (
              <div key={label} className="space-y-1.5">
                <p className="text-xs font-medium text-ink">{label}</p>
                <div className="h-10 w-full rounded-control border border-line bg-canvas px-3 py-2 text-sm">
                  <Skeleton>Placeholder value</Skeleton>
                </div>
              </div>
            ))}
          </div>
        }
      >
        <StaffSignInForm />
      </Suspense>

      <p className="mt-6 text-center text-sm text-muted">
        No account yet?{" "}
        <Suspense
          fallback={
            <Link
              href="/auth/sign-up"
              className="font-medium text-ink underline-offset-2 hover:underline"
            >
              Create one
            </Link>
          }
        >
          <SignUpLink />
        </Suspense>
      </p>
    </section>
  );
}
