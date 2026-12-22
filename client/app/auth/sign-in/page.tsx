"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { userFacingError } from "@/lib/api-error";
import { friendlyAuthMessage, isValidEmail } from "@/lib/email";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { authClient } from "@/lib/auth/client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";

function StaffSignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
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
        setError(
          friendlyAuthMessage(
            signInError.message,
            "Incorrect email or password.",
          ),
        );
        return;
      }
      router.replace(safeRedirectPath(searchParams.get("redirectTo")));
    } catch (caught) {
      setError(userFacingError(caught, "Unable to sign in. Try again."));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-4">
      {error ? <Alert tone="danger">{error}</Alert> : null}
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
      <Field label="Password" htmlFor="password" required>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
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
          <p className="mt-8 text-center text-sm text-muted">Loading…</p>
        }
      >
        <StaffSignInForm />
      </Suspense>

      <p className="mt-6 text-center text-sm text-muted">
        No account yet?{" "}
        <Link
          href="/auth/sign-up"
          className="font-medium text-ink underline-offset-2 hover:underline"
        >
          Create one
        </Link>
      </p>
    </section>
  );
}
