"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { friendlyAuthMessage, isValidEmail } from "@/lib/email";
import Link from "next/link";
import { FormEvent, useState } from "react";

const REQUEST_FAILED = "Unable to send a reset link right now. Try again.";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    setPending(true);
    try {
      const { error: requestError } = await authClient.requestPasswordReset({
        email: trimmedEmail,
        // Absolute, because the emailed link opens on the Neon Auth domain
        // first and must come back to this site.
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });
      if (requestError) {
        setError(
          requestError.status === 429
            ? "Too many reset requests. Try again in a few minutes."
            : friendlyAuthMessage(requestError.message, REQUEST_FAILED),
        );
        return;
      }
      setSentTo(trimmedEmail);
    } catch {
      setError(REQUEST_FAILED);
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
          Forgot your password?
        </h1>
        <p className="text-sm text-muted">
          Enter your account email and we&apos;ll send you a link to choose a
          new one.
        </p>
      </div>

      {sentTo ? (
        <div className="mt-8 space-y-4">
          {/* Same message whether or not the account exists, so this page
              can't be used to find out who has one. */}
          <Alert tone="success" title="Check your email" role="alert">
            If an account exists for {sentTo}, a reset link is on its way. Check
            your spam folder if you don&apos;t see it.
          </Alert>
          <Button
            type="button"
            variant="outline"
            fullWidth
            onClick={() => setSentTo(null)}
          >
            Send again or use another email
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} method="post" className="mt-8 space-y-4">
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
          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={pending}
          >
            {pending ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted">
        Remembered it?{" "}
        <Link
          href="/auth/sign-in"
          className="font-medium text-ink underline-offset-2 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </section>
  );
}
