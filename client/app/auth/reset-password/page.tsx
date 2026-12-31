"use client";

import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { friendlyAuthMessage } from "@/lib/email";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";

const RESET_FAILED = "Unable to reset your password right now. Try again.";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  // Neon Auth returns here with ?token=… or, for a bad link, ?error=….
  const token = searchParams.get("token");
  const [linkInvalid, setLinkInvalid] = useState(
    !token || searchParams.has("error"),
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!token) {
      setLinkInvalid(true);
      return;
    }
    if (password.length < 8) {
      setError("Use a password of at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setPending(true);
    try {
      const { error: resetError } = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (resetError) {
        if (
          resetError.code === "INVALID_TOKEN" ||
          /invalid token/i.test(resetError.message ?? "")
        ) {
          setLinkInvalid(true);
        } else if (resetError.status === 429) {
          setError("Too many attempts. Try again in a few minutes.");
        } else {
          setError(friendlyAuthMessage(resetError.message, RESET_FAILED));
        }
        return;
      }
      setDone(true);
    } catch {
      setError(RESET_FAILED);
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="mt-8 space-y-4">
        <Alert tone="success" title="Password updated" role="alert">
          You can now sign in with your new password.
        </Alert>
        <Link
          href="/auth/sign-in"
          className={buttonStyles({
            variant: "primary",
            size: "lg",
            className: "w-full",
          })}
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (linkInvalid) {
    return (
      <div className="mt-8 space-y-4">
        <Alert tone="danger" title="This reset link doesn't work">
          It may have expired or already been used. Request a new one to
          continue.
        </Alert>
        <Link
          href="/auth/forgot-password"
          className={buttonStyles({
            variant: "primary",
            size: "lg",
            className: "w-full",
          })}
        >
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} method="post" className="mt-8 space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Field
        label="New password"
        htmlFor="new-password"
        hint="At least 8 characters."
        required
      >
        <div className="relative">
          <Input
            id="new-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={8}
            className="pr-10"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide passwords" : "Show passwords"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center text-muted transition-colors hover:text-ink"
          >
            {showPassword ? (
              <EyeOff className="size-4" aria-hidden />
            ) : (
              <Eye className="size-4" aria-hidden />
            )}
          </button>
        </div>
      </Field>
      <Field label="Confirm new password" htmlFor="confirm-password" required>
        <Input
          id="confirm-password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          required
          minLength={8}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
      </Field>
      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        disabled={pending}
      >
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <section className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-12">
      <div className="space-y-2 text-center">
        <p className="text-[11px] uppercase tracking-wide text-muted">
          Movietelle staff
        </p>
        <h1 className="text-2xl font-semibold text-ink">
          Choose a new password
        </h1>
      </div>
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </section>
  );
}
