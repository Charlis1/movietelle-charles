"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { friendlyAuthMessage, isValidEmail } from "@/lib/email";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import {
  clearAdminSessionCache,
  saveStaffProfile,
} from "@/controllers/staff-profile-controller";

function StaffSignUpForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedFirst || !trimmedLast) {
      setError("Enter your first and last name.");
      setPending(false);
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setError("Enter a valid email address.");
      setPending(false);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      setPending(false);
      return;
    }
    if (password.length < 8) {
      setError("Use a password of at least 8 characters.");
      setPending(false);
      return;
    }

    const name = `${trimmedFirst} ${trimmedLast}`;

    try {
      const { error: signUpError } = await authClient.signUp.email({
        name,
        email: trimmedEmail,
        password,
      });
      if (signUpError) {
        setError(
          friendlyAuthMessage(
            signUpError.message,
            "Unable to create this account.",
          ),
        );
        return;
      }
      clearAdminSessionCache();
      queryClient.clear();
      try {
        await saveStaffProfile({
          firstName: trimmedFirst,
          lastName: trimmedLast,
        });
      } catch {
        // The auth account was already created and cannot be rolled back from
        // the client. The staff profile is optional (Settings can save it
        // later), so a failed profile write must not look like a failed
        // sign-up.
      }
      router.replace(
        safeRedirectPath(searchParams.get("redirectTo"), "/become-a-host"),
      );
      router.refresh();
    } catch (caught) {
      setError(userFacingError(caught, "Unable to create this account."));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-12">
      <div className="space-y-2 text-center">
        <p className="text-[11px] uppercase tracking-wide text-muted">
          Movietelle staff
        </p>
        <h1 className="text-2xl font-semibold text-ink">Create account</h1>
        <p className="text-sm text-muted">
          Register an admin user for this branch.
        </p>
      </div>

      <form onSubmit={onSubmit} method="post" className="mt-8 space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" htmlFor="first-name" required>
            <Input
              id="first-name"
              autoComplete="given-name"
              required
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
            />
          </Field>
          <Field label="Last name" htmlFor="last-name" required>
            <Input
              id="last-name"
              autoComplete="family-name"
              required
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
            />
          </Field>
        </div>
        <Field label="Email" htmlFor="email" required>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          required
          hint="At least 8 characters"
        >
          <div className="relative">
            <Input
              id="password"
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
              aria-label={showPassword ? "Hide password" : "Show password"}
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
        <Field label="Confirm password" htmlFor="confirm-password" required>
          <div className="relative">
            <Input
              id="confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              className="pr-10"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={
                showConfirmPassword
                  ? "Hide confirm password"
                  : "Show confirm password"
              }
              aria-pressed={showConfirmPassword}
              className="absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center text-muted transition-colors hover:text-ink"
            >
              {showConfirmPassword ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
            </button>
          </div>
        </Field>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already registered?{" "}
        <Link
          href={
            searchParams.get("redirectTo")
              ? `/auth/sign-in?redirectTo=${encodeURIComponent(searchParams.get("redirectTo")!)}`
              : "/auth/sign-in"
          }
          className="font-medium text-ink underline-offset-2 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </section>
  );
}

export default function StaffSignUpPage() {
  return (
    <Suspense fallback={null}>
      <StaffSignUpForm />
    </Suspense>
  );
}
