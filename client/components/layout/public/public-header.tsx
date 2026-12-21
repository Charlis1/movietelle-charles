"use client";

import { ChevronRight, Menu, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { usePublicHrefFromPath } from "@/hooks/use-public-href";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useMemo, useState } from "react";

const GLOBAL_HEADER_PATHS = new Set(["/explore", "/check-in"]);

type HeaderLinkResolver = (path: string) => string;

function headerHrefFor(publicHref: HeaderLinkResolver, path: string): string {
  return GLOBAL_HEADER_PATHS.has(path) ? path : publicHref(path);
}

const links = [
  {
    href: "/explore",
    label: "Hosts",
    headline: "Independent hosts on MovieTelle",
    description:
      "Browse property managers, compare portfolios, and book direct on each host storefront.",
    cta: "Explore marketplace",
    image: "/images/movietelle/blush-horizon-backdrop.jpg",
  },
  {
    href: "/search",
    label: "Rooms",
    headline: "Room types with live availability",
    description:
      "Search dates and party size, then book with the rates configured for each property.",
    cta: "Browse all rooms",
    image: "/images/movietelle/suite-bedroom.jpg",
  },
  {
    href: "/properties",
    label: "Properties",
    headline: "Every stay in your portfolio",
    description:
      "Photos, house rules, and manager contact details come from staff-maintained records.",
    cta: "View properties",
    image: "/images/movietelle/exterior.jpg",
  },
  {
    href: "/check-in",
    label: "Check-in",
    headline: "Guest self-registration",
    description:
      "Guests with a booking reference complete registration before arrival; staff release access when ready.",
    cta: "Start check-in",
    image: "/images/movietelle/lobby-lounge.jpg",
  },
] as const;

const FLOATING_HEADER_TOP = "calc(0.625rem + env(safe-area-inset-top, 0px))";
const FLOATING_PILL_SHADOW = "0 14px 36px rgba(28, 23, 23, 0.24)";

export function PublicHeader({
  reserveSpace = false,
}: {
  reserveSpace?: boolean;
}) {
  return (
    <Suspense fallback={<PublicHeaderFallback reserveSpace={reserveSpace} />}>
      <RoutedPublicHeader reserveSpace={reserveSpace} />
    </Suspense>
  );
}

function PublicHeaderFallback({ reserveSpace }: { reserveSpace: boolean }) {
  const hrefFor = useCallback(
    (path: string) => headerHrefFor((p) => p, path),
    [],
  );
  return (
    <PublicHeaderContent
      pathname="/"
      reserveSpace={reserveSpace}
      hrefFor={hrefFor}
      homeHref="/"
    />
  );
}

function RoutedPublicHeader({ reserveSpace }: { reserveSpace: boolean }) {
  const pathname = usePathname();
  const publicHref = usePublicHrefFromPath();
  const hrefFor = useCallback(
    (path: string) => headerHrefFor(publicHref, path),
    [publicHref],
  );
  const homeHref = useMemo(() => publicHref("/"), [publicHref]);
  return (
    <PublicHeaderContent
      pathname={pathname}
      reserveSpace={reserveSpace}
      hrefFor={hrefFor}
      homeHref={homeHref}
    />
  );
}

function PublicHeaderContent({
  pathname,
  reserveSpace,
  hrefFor,
  homeHref,
}: {
  pathname: string | null;
  reserveSpace: boolean;
  hrefFor: HeaderLinkResolver;
  homeHref: string;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [expandedMobileNav, setExpandedMobileNav] = useState<string | null>(
    null,
  );
  const activeNav = links.find((l) => l.label === hoveredNav) ?? null;
  const isHome = pathname === "/" || pathname === homeHref;
  const pillUsesBackdropBlur = !mobileOpen;
  const pillBackdropFilter = pillUsesBackdropBlur ? "blur(24px)" : "none";

  return (
    <>
      <motion.header
        initial={{ opacity: 0, y: -24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        style={{ top: FLOATING_HEADER_TOP }}
        className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-5 md:px-0"
      >
        <div
          onMouseLeave={() => setHoveredNav(null)}
          className="pointer-events-auto relative flex w-full items-start justify-center md:w-auto"
        >
          <motion.div
            style={{
              backgroundColor: mobileOpen
                ? "var(--m-ink)"
                : "rgba(28, 23, 23, 0.78)",
              boxShadow: mobileOpen
                ? "0 14px 36px rgba(28, 23, 23, 0.24)"
                : FLOATING_PILL_SHADOW,
              backdropFilter: pillBackdropFilter,
              WebkitBackdropFilter: pillBackdropFilter,
              isolation: "isolate",
              transform: "translateZ(0)",
            }}
            className={`relative z-10 w-full max-w-full overflow-hidden rounded-3xl px-4 py-2.5 text-canvas md:max-w-3xl md:min-w-[34rem] md:px-5 lg:min-w-[38rem] ${
              pillUsesBackdropBlur ? "backdrop-blur-xl" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-6">
              <Link
                href={homeHref}
                onClick={(e) => {
                  setMobileOpen(false);
                  if (isHome) {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                }}
                className="inline-flex min-w-0 shrink items-center gap-2 transition-opacity hover:opacity-90"
                aria-label="MovieTelle home"
              >
                <span className="flex size-7 items-center justify-center rounded-lg bg-primary/20">
                  <Image
                    src="/svg/movietelle-s-mark-white.svg"
                    alt=""
                    width={12}
                    height={24}
                    priority
                    unoptimized
                    className="h-4 w-auto"
                  />
                </span>
                <span className="font-brand text-xs font-semibold tracking-[0.14em] text-canvas uppercase">
                  MovieTelle
                </span>
              </Link>

              <nav
                aria-label="Public site"
                className="hidden items-center gap-3 text-[13px] font-medium text-canvas/70 md:flex lg:gap-5 lg:text-sm"
              >
                {links.map((link) => (
                  <Link
                    key={link.href}
                    href={hrefFor(link.href)}
                    onMouseEnter={() =>
                      setHoveredNav(
                        link.label === "Check-in" ? null : link.label,
                      )
                    }
                    onFocus={() =>
                      setHoveredNav(
                        link.label === "Check-in" ? null : link.label,
                      )
                    }
                    className={`inline-flex items-center gap-1 transition-colors hover:text-white ${
                      hoveredNav === link.label ? "text-white" : ""
                    }`}
                  >
                    <span>{link.label}</span>
                    {link.label !== "Check-in" ? (
                      <ChevronRight
                        aria-hidden="true"
                        className={`size-3.5 opacity-70 transition-transform duration-200 ${
                          hoveredNav === link.label
                            ? "rotate-90 opacity-100"
                            : ""
                        }`}
                      />
                    ) : null}
                  </Link>
                ))}
              </nav>

              <Link
                href={hrefFor("/search")}
                className="hidden shrink-0 items-center justify-center rounded-full bg-canvas px-4 py-1.5 text-xs font-semibold whitespace-nowrap text-ink transition-colors hover:bg-white md:inline-flex"
              >
                Book now
              </Link>

              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-expanded={mobileOpen}
                aria-label={mobileOpen ? "Close menu" : "Open menu"}
                className="inline-flex size-8 items-center justify-center rounded-lg text-canvas/85 hover:bg-white/10 hover:text-white md:hidden"
              >
                {mobileOpen ? (
                  <X className="size-4.5" aria-hidden />
                ) : (
                  <Menu className="size-4.5" aria-hidden />
                )}
              </button>
            </div>

            <AnimatePresence initial={false}>
              {mobileOpen ? (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden md:hidden"
                >
                  <div className="mt-4 border-t border-white/10 pt-4 pb-2">
                    <nav
                      aria-label="Public site mobile"
                      className="flex flex-col gap-3.5 px-1"
                    >
                      {links.map((link) => {
                        const isAccordion = link.label !== "Check-in";
                        const isExpanded = expandedMobileNav === link.label;
                        return (
                          <div key={link.href} className="flex flex-col">
                            <div className="flex items-center justify-between">
                              <Link
                                href={hrefFor(link.href)}
                                onClick={() => setMobileOpen(false)}
                                className="text-lg font-medium text-canvas/80 hover:text-white"
                              >
                                {link.label}
                              </Link>
                              {isAccordion ? (
                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  aria-label={`Toggle ${link.label} details`}
                                  onClick={() =>
                                    setExpandedMobileNav((prev) =>
                                      prev === link.label ? null : link.label,
                                    )
                                  }
                                  className="inline-flex size-8 items-center justify-center text-canvas/70 transition-colors hover:text-white"
                                >
                                  <motion.span
                                    animate={{ rotate: isExpanded ? 90 : 0 }}
                                    transition={{
                                      duration: 0.24,
                                      ease: [0.22, 1, 0.36, 1],
                                    }}
                                    className="inline-flex"
                                  >
                                    <ChevronRight
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                  </motion.span>
                                </button>
                              ) : null}
                            </div>
                            <AnimatePresence initial={false}>
                              {isAccordion && isExpanded ? (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{
                                    duration: 0.34,
                                    ease: [0.22, 1, 0.36, 1],
                                  }}
                                  className="overflow-hidden"
                                >
                                  <div className="mt-2 rounded-xl border border-white/10 bg-white/5 p-3">
                                    <div className="text-sm font-semibold text-canvas">
                                      {link.headline}
                                    </div>
                                    <p className="mt-1 text-xs leading-relaxed text-canvas/70">
                                      {link.description}
                                    </p>
                                    <Link
                                      href={hrefFor(link.href)}
                                      onClick={() => setMobileOpen(false)}
                                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-canvas hover:underline"
                                    >
                                      <span>{link.cta}</span>
                                      <ChevronRight
                                        className="size-3.5"
                                        aria-hidden="true"
                                      />
                                    </Link>
                                  </div>
                                </motion.div>
                              ) : null}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </nav>
                    <Link
                      href={hrefFor("/search")}
                      onClick={() => setMobileOpen(false)}
                      className="mt-6 flex w-full items-center justify-center rounded-full bg-canvas px-5 py-2.5 text-sm font-semibold text-ink hover:bg-white"
                    >
                      Book now
                    </Link>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {activeNav && !mobileOpen ? (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="hidden overflow-hidden md:block"
                >
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeNav.label}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="mt-3 flex items-center justify-between gap-4 border-t border-white/10 pt-3 pb-1"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold tracking-wider text-primary uppercase">
                          {activeNav.label}
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-canvas">
                          {activeNav.headline}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-canvas/70">
                          {activeNav.description}
                        </p>
                        <Link
                          href={hrefFor(activeNav.href)}
                          onClick={() => setHoveredNav(null)}
                          className="mt-2.5 inline-flex items-center gap-1 bg-linear-to-r from-primary to-primary bg-size-[0%_1px] bg-bottom-left bg-no-repeat pb-0.5 text-xs font-semibold text-primary transition-[color,background-size] duration-300 hover:bg-size-[100%_1px] hover:text-white"
                        >
                          <span>{activeNav.cta}</span>
                          <ChevronRight
                            className="size-3.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                      <Link
                        href={hrefFor(activeNav.href)}
                        onClick={() => setHoveredNav(null)}
                        className="group relative aspect-16/10 w-36 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-ink-elevated"
                      >
                        <Image
                          src={activeNav.image}
                          alt={activeNav.label}
                          fill
                          sizes="144px"
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </Link>
                    </motion.div>
                  </AnimatePresence>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        </div>
      </motion.header>
      {!isHome && reserveSpace ? (
        <div
          aria-hidden="true"
          className="h-[calc(5rem+env(safe-area-inset-top,0px))]"
        />
      ) : null}
    </>
  );
}
