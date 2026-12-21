"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export default function StaffSignUpPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const trimmedEmail = email.trim();
    try {
      const { error: signUpError } = await authClient.signUp.email({
        name: name.trim(),
        email: trimmedEmail,
        password,
      });
      if (signUpError) {
        setError(signUpError.message ?? "Unable to create this account.");
        return;
      }
      router.replace("/dashboard");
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

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Field label="Name" htmlFor="name" required>
          <Input
            id="name"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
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
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already registered?{" "}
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
