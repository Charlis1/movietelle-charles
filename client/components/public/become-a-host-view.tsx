"use client";

import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PublicContainer } from "@/components/layout/public/public-container";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { useMounted } from "@/lib/use-mounted";
import {
  isValidOrganizationSlug,
  suggestOrganizationSlug,
} from "@/lib/organization-slug";
import { hostDeskHref } from "@/lib/host-desk-path";
import { httpCreateHostOrganization } from "@/services/http/organizations-api";
import { httpListHostMemberships } from "@/services/http/memberships-api";
import { PageSkeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";

export function BecomeAHostView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // The workspace switcher links here with ?new=1 to add another host.
  const creatingNew = searchParams.get("new") === "1";
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const mounted = useMounted();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [tagline, setTagline] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const slugValue = slugTouched ? slug : suggestOrganizationSlug(name);

  const membershipsQuery = useQuery({
    queryKey: ["host-memberships"],
    queryFn: httpListHostMemberships,
    enabled: Boolean(session?.user),
  });

  useEffect(() => {
    if (creatingNew) {
      return;
    }
    if (!membershipsQuery.isSuccess || membershipsQuery.data.length === 0) {
      return;
    }
    if (membershipsQuery.data.length === 1) {
      router.replace(hostDeskHref(membershipsQuery.data[0].slug, "/dashboard"));
      return;
    }
    router.replace("/dashboard");
  }, [creatingNew, membershipsQuery.data, membershipsQuery.isSuccess, router]);

  async function redirectIfMemberOfSlug(
    preferredSlug: string,
  ): Promise<boolean> {
    const memberships = await httpListHostMemberships();
    const match = memberships.find((entry) => entry.slug === preferredSlug);
    if (!match && memberships.length === 0) {
      return false;
    }
    const target = match ?? memberships[0];
    if (!target) {
      return false;
    }
    router.replace(hostDeskHref(target.slug, "/dashboard"));
    return true;
  }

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
      });
      router.replace(hostDeskHref(organization.slug, "/dashboard"));
    } catch (caught) {
      if (await redirectIfMemberOfSlug(normalizedSlug)) {
        return;
      }
      setError(userFacingError(caught, "Unable to list on the marketplace."));
    } finally {
      setPending(false);
    }
  }

  const needsSignIn = !sessionPending && !session;

  if (!mounted) {
    return (
      <PublicContainer className="py-16">
        <PageSkeleton contentClassName="h-64" />
      </PublicContainer>
    );
  }

  if (
    !creatingNew &&
    session?.user &&
    (membershipsQuery.isPending ||
      (membershipsQuery.isSuccess && membershipsQuery.data.length > 0))
  ) {
    return (
      <PublicContainer className="py-16">
        <PageSkeleton contentClassName="h-64" />
      </PublicContainer>
    );
  }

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
          Create a host workspace for your portfolio. After a quick marketplace
          review, guests can discover you on Explore, book on your storefront,
          and check in through your team desk.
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
