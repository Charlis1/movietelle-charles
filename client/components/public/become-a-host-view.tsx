"use client";

import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PublicContainer } from "@/components/layout/public/public-container";
import { createHostOrganization } from "@/controllers/host-organization-controller";
import { listHostMemberships } from "@/controllers/memberships-controller";
import {
  PublicActionLink,
  PublicPageHeading,
} from "@/components/layout/public/public-page-heading";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { useMounted } from "@/lib/use-mounted";
import {
  isValidOrganizationSlug,
  suggestOrganizationSlug,
} from "@/lib/organization-slug";
import { hostDeskHref } from "@/lib/host-desk-path";
import { PageSkeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useState } from "react";

export function BecomeAHostView() {
  const router = useRouter();
  const queryClient = useQueryClient();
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

  const userId = session?.user?.id ?? null;
  const membershipsQuery = useQuery({
    queryKey: ["host-memberships", userId],
    queryFn: listHostMemberships,
    enabled: Boolean(userId),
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
    try {
      const memberships = await listHostMemberships();
      const match = memberships.find((entry) => entry.slug === preferredSlug);
      const target = match ?? (creatingNew ? undefined : memberships[0]);
      if (!target) {
        return false;
      }
      await queryClient.invalidateQueries({ queryKey: ["host-memberships"] });
      router.replace(hostDeskHref(target.slug, "/dashboard"));
      return true;
    } catch {
      return false;
    }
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
      const organization = await createHostOrganization({
        slug: normalizedSlug,
        name: trimmedName,
        tagline: tagline.trim(),
      });
      await queryClient.invalidateQueries({ queryKey: ["host-memberships"] });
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
  const authRedirectTo = encodeURIComponent(
    creatingNew ? "/become-a-host?new=1" : "/become-a-host",
  );

  if (!mounted) {
    return (
      <PublicContainer padding={false} className="py-16">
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
      <PublicContainer padding={false} className="py-16">
        <PageSkeleton contentClassName="h-64" />
      </PublicContainer>
    );
  }

  return (
    <PublicContainer>
      <PublicPageHeading
        breadcrumbs={[
          { label: "Marketplace", href: "/explore" },
          { label: "Become a host" },
        ]}
        title="List your properties on MovieTelle"
        description="Create your host workspace to publish stays and manage bookings directly."
        backHref="/explore"
        backLabel="Back to marketplace"
        actions={<PublicActionLink href="/explore" label="Explore hosts" />}
      />

      <div className="mt-8 max-w-xl">
        {needsSignIn ? (
          <div className="mt-8 rounded-card border border-line bg-surface p-6 shadow-subtle">
            <p className="text-sm text-muted">
              Sign in or create a staff account to register as a host.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href={`/auth/sign-in?redirectTo=${authRedirectTo}`}
                className={buttonStyles()}
              >
                Sign in
              </Link>
              <Link
                href={`/auth/sign-up?redirectTo=${authRedirectTo}`}
                className={buttonStyles({ variant: "secondary" })}
              >
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="mt-8 space-y-4">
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
      </div>
    </PublicContainer>
  );
}
