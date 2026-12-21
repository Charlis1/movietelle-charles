"use client";

import { useToday } from "@/hooks/use-today";
import { useAppData } from "@/components/providers/app-data-provider";
import { useRouteHostSlug } from "@/hooks/use-public-href";
import { hostDeskHref } from "@/lib/host-desk-path";
import { Mail, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

export function PublicFooter() {
  return (
    <Suspense fallback={<PublicFooterFallback />}>
      <PublicFooterContent />
    </Suspense>
  );
}

function PublicFooterFallback() {
  return (
    <footer className="mt-auto bg-primary text-white" aria-hidden>
      <div className="mx-auto h-48 max-w-7xl px-5 sm:px-8" />
    </footer>
  );
}

function PublicFooterContent() {
  const today = useToday();
  const { data, ready } = useAppData();
  const hostSlug = useRouteHostSlug();
  const year = today ? today.slice(0, 4) : "";
  const settings = data.settings;
  const brand =
    ready && settings.propertyName.trim()
      ? settings.propertyName.trim()
      : "Movietelle";

  return (
    <footer className="mt-auto bg-primary text-white">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <p className="text-[15px] font-semibold tracking-[-0.01em]">
            {brand}
          </p>
          <p className="mt-3 max-w-sm text-sm leading-6 text-white/70">
            Book and manage stays through one portfolio workspace—registration,
            payments, and staff desks share the same data.
          </p>
          <div className="mt-5 flex flex-col gap-2 text-xs text-white/70">
            {settings.supportPhone.trim() ? (
              <span className="flex items-center gap-2">
                <Phone className="size-3.5" aria-hidden />
                {settings.supportPhone}
              </span>
            ) : null}
            {settings.supportEmail.trim() ? (
              <span className="flex items-center gap-2">
                <Mail className="size-3.5" aria-hidden />
                {settings.supportEmail}
              </span>
            ) : null}
            <span className="flex items-center gap-2">
              <MapPin className="size-3.5" aria-hidden />
              {ready && data.properties.length > 0
                ? data.properties
                    .map((p) => p.city)
                    .filter(Boolean)
                    .slice(0, 3)
                    .join(" · ") || "Properties nationwide"
                : "Configure properties in staff settings"}
            </span>
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-white/50 uppercase">
            Book
          </p>
          <ul className="mt-4 space-y-2.5 text-sm text-white/80">
            <li>
              <Link href="/explore" className="hover:text-white">
                Explore hosts
              </Link>
            </li>
            <li>
              <Link href="/properties" className="hover:text-white">
                Browse properties
              </Link>
            </li>
            <li>
              <Link href="/search" className="hover:text-white">
                Check availability
              </Link>
            </li>
            <li>
              <Link href="/become-a-host" className="hover:text-white">
                List your properties
              </Link>
            </li>
            <li>
              <Link href="/#why-book-direct" className="hover:text-white">
                Why book direct
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-white/50 uppercase">
            Stay
          </p>
          <ul className="mt-4 space-y-2.5 text-sm text-white/80">
            <li>
              <Link href="/check-in" className="hover:text-white">
                Guest portal
              </Link>
            </li>
            <li>
              <Link
                href={hostDeskHref(hostSlug, "/settings")}
                className="hover:text-white"
              >
                Staff settings
              </Link>
            </li>
            <li>
              <Link
                href={hostDeskHref(hostSlug, "/dashboard")}
                className="hover:text-white"
              >
                Staff workspace
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-5 py-5 text-[11px] leading-5 text-white/55 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>
            {year ? `© ${year} ` : ""}
            {brand}. All bookings and guest records are stored in your workspace
            database.
          </p>
        </div>
      </div>
    </footer>
  );
}
