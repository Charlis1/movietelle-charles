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
import { createHostOrganization } from "@/controllers/host-organization-controller";
import {
  isValidOrganizationSlug,
  suggestOrganizationSlug,
} from "@/lib/organization-slug";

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
  const [step, setStep] = useState<1 | 2>(1);
  const [companyName, setCompanyName] = useState("");
  const [tagline, setTagline] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);

  function validateStepOne(): boolean {
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedFirst || !trimmedLast) {
      setError("Enter your first and last name.");
      return false;
    }
    if (!isValidEmail(trimmedEmail)) {
      setError("Enter a valid email address.");
      return false;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return false;
    }
    if (password.length < 8) {
      setError("Use a password of at least 8 characters.");
      return false;
    }
    return true;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (step === 1) {
      if (validateStepOne()) {
        setStep(2);
      }
      return;
    }

    if (!validateStepOne()) {
      setStep(1);
      return;
    }

    const trimmedCompany = companyName.trim();
    const normalizedSlug = suggestOrganizationSlug(trimmedCompany);
    if (!trimmedCompany) {
      setError("Company or brand name is required.");
      return;
    }
    if (!isValidOrganizationSlug(normalizedSlug)) {
      setError(
        "Company or brand name must include at least 2 letters or numbers.",
      );
      return;
    }

    setPending(true);
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedEmail = email.trim();
    const name = `${trimmedFirst} ${trimmedLast}`;

    try {
      if (!accountCreated) {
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
        setAccountCreated(true);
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
      }
      await createHostOrganization({
        slug: normalizedSlug,
        name: trimmedCompany,
        tagline: tagline.trim(),
      });
      await queryClient.invalidateQueries({ queryKey: ["host-memberships"] });
      router.replace(
        safeRedirectPath(searchParams.get("redirectTo"), "/admin/dashboard"),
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
        <h1 className="text-2xl font-semibold text-ink">
          {step === 1 ? "Create account" : "Set up your host workspace"}
        </h1>
        <p className="text-sm text-muted">
          {step === 1
            ? "Step 1 of 2 — Your account details."
            : "Step 2 of 2 — Your company or brand details."}
        </p>
      </div>

      <form onSubmit={onSubmit} method="post" className="mt-8 space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {step === 1 ? (
          <>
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
              Continue
            </Button>
          </>
        ) : (
          <>
            <Field label="Company or brand name" htmlFor="host-name" required>
              <Input
                id="host-name"
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
                autoComplete="organization"
                required
              />
            </Field>
            <Field label="Short tagline" htmlFor="host-tagline">
              <Input
                id="host-tagline"
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                maxLength={240}
                placeholder="Optional"
              />
            </Field>
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={pending}
                onClick={() => {
                  setError(null);
                  setStep(1);
                }}
              >
                Back
              </Button>
              <Button type="submit" className="flex-1" disabled={pending}>
                {pending ? "Creating…" : "Create account"}
              </Button>
            </div>
          </>
        )}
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
