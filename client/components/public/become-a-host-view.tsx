"use client";

import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PublicContainer } from "@/components/layout/public/public-container";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import {
  isValidOrganizationSlug,
  suggestOrganizationSlug,
} from "@/lib/organization-slug";
import { hostDeskHref } from "@/lib/host-desk-path";
import { httpCreateHostOrganization } from "@/services/http/organizations-api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

const neonAuthEnabled = process.env.NEXT_PUBLIC_NEON_AUTH_ENABLED === "true";

export function BecomeAHostView() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [tagline, setTagline] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const slugValue = slugTouched ? slug : suggestOrganizationSlug(name);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const trimmedName = name.trim();
    const normalizedSlug = slugValue.trim().toLowerCase();

    if (!trimmedName) {
      setError("Company or brand name is required.");
      setPending(false);
      return;
    }
    if (!isValidOrganizationSlug(normalizedSlug)) {
      setError(
        "Use a URL slug with lowercase letters, numbers, and hyphens (2–48 characters).",
      );
      setPending(false);
      return;
    }

    try {
      const organization = await httpCreateHostOrganization({
        slug: normalizedSlug,
        name: trimmedName,
        tagline: tagline.trim(),
        listed: true,
      });
      router.replace(hostDeskHref(organization.slug, "/dashboard"));
    } catch (caught) {
      setError(userFacingError(caught, "Unable to list on the marketplace."));
    } finally {
      setPending(false);
    }
  }

  const needsSignIn = neonAuthEnabled && !sessionPending && !session;

  return (
    <PublicContainer className="py-16">
      <div className="mx-auto max-w-lg">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">
          Property managers
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
          List your units on MovieTelle
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Create a host workspace for your portfolio. Guests discover you on the
          marketplace, book on your branded storefront, and check in through the
          same ops desk your team already uses.
        </p>

        {needsSignIn ? (
          <div className="mt-8 rounded-card border border-line bg-surface p-6 shadow-subtle">
            <p className="text-sm text-muted">
              Sign in or create a staff account to register as a host.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/auth/sign-in?redirectTo=%2Fbecome-a-host"
                className={buttonStyles()}
              >
                Sign in
              </Link>
              <Link
                href="/auth/sign-up?redirectTo=%2Fbecome-a-host"
                className={buttonStyles({ variant: "secondary" })}
              >
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <Field label="Company or brand name" htmlFor="host-name" required>
              <Input
                id="host-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="organization"
                required
              />
            </Field>
            <Field
              label="Marketplace slug"
              htmlFor="host-slug"
              hint="Guests will find you at /hosts/your-slug"
              required
            >
              <Input
                id="host-slug"
                value={slugValue}
                onChange={(event) => {
                  setSlugTouched(true);
                  setSlug(event.target.value);
                }}
                autoComplete="off"
                spellCheck={false}
                required
              />
            </Field>
            <Field label="Short tagline" htmlFor="host-tagline">
              <Input
                id="host-tagline"
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                maxLength={240}
              />
            </Field>
            <Button type="submit" disabled={pending || sessionPending}>
              {pending ? "Creating workspace…" : "Create host workspace"}
            </Button>
          </form>
        )}

        <Link
          href="/explore"
          className={buttonStyles({
            variant: "ghost",
            className: "mt-6 inline-flex",
          })}
        >
          Back to marketplace
        </Link>
      </div>
    </PublicContainer>
  );
}
