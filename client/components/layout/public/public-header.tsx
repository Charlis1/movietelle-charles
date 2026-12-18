"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * `match` lists the route prefixes that mark a link as the current page.
 * Prefixes must not overlap so at most one link is active at a time.
 * Routes not listed (e.g. `/`, `/booking/confirmation/*`) activate nothing.
 */
const links = [
  {
    href: "/search",
    label: "Rooms",
    match: ["/search", "/book"],
    headline: "Boutique suites, studios & bunk rooms",
    description:
      "Book by the hour or overnight with instant online registration and smart-lock access.",
    cta: "Browse all rooms",
    image: "/images/movietelle/suite-bedroom.jpg",
  },
  {
    href: "/properties",
    label: "Properties",
    match: ["/properties"],
    headline: "24/7 self-check-in locations in Cebu",
    description:
      "Located in Maribago, Mactan — steps from resorts, dining, and the airport.",
    cta: "View properties",
    image: "/images/movietelle/property-mactan.jpg",
  },
  {
    href: "/check-in",
    label: "Check-in",
    match: ["/check-in", "/check-out", "/qr"],
    headline: "Skip the front desk completely",
    description:
      "Upload your ID online before arrival and receive your personal smart-lock door code.",
    cta: "Start check-in",
    image: "/images/movietelle/reception-lounge.jpg",
  },
] as const;

const FLOATING_HEADER_TOP = "calc(0.625rem + env(safe-area-inset-top, 0px))";
const FLOATING_PILL_SHADOW = "0 14px 36px rgba(28, 23, 23, 0.24)";

export function PublicHeader({
  reserveSpace = false,
}: {
  /**
   * Reserve in-flow height for the fixed header (PublicShell). The guest
   * shell renders this header too but reserves its own padding instead, so
   * the spacer must stay off there to avoid double clearance.
   */
  reserveSpace?: boolean;
}) {
  // usePathname() is only available at runtime, so the route-aware header
  // streams in behind Suspense; the prerendered fallback matches the homepage.
  return (
    <Suspense
      fallback={
        <PublicHeaderContent pathname="/" reserveSpace={reserveSpace} />
      }
    >
      <RoutedPublicHeader reserveSpace={reserveSpace} />
    </Suspense>
  );
}

function RoutedPublicHeader({ reserveSpace }: { reserveSpace: boolean }) {
  const pathname = usePathname();
  return (
    <PublicHeaderContent
      pathname={pathname}
      reserveSpace={reserveSpace}
      activeHref={getActiveNavHref(pathname)}
    />
  );
}

function PublicHeaderContent({
  pathname,
  reserveSpace,
  activeHref,
}: {
  pathname: string | null;
  reserveSpace: boolean;
  /**
   * Active nav link. Omitted (unknown) in the Suspense fallback, so the
   * fallback shows no highlight and never mounts the underline: that keeps it
   * from clearing the remembered underline position mid-navigation.
   */
  activeHref?: string | null;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [expandedMobileNav, setExpandedMobileNav] = useState<string | null>(
    null,
  );
  const activeNav = links.find((l) => l.label === hoveredNav) ?? null;
  const isHome = pathname === "/";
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
          {/* Floating glass pill (static layout — no scroll-driven morph) */}
          <motion.div
            style={{
              backgroundColor: mobileOpen
                ? "#1C1717"
                : "rgba(28, 23, 23, 0.78)",
              boxShadow: mobileOpen
                ? "0 14px 36px rgba(28, 23, 23, 0.24)"
                : FLOATING_PILL_SHADOW,
              backdropFilter: pillBackdropFilter,
              WebkitBackdropFilter: pillBackdropFilter,
              isolation: "isolate",
              transform: "translateZ(0)",
            }}
            className={`relative z-10 w-full max-w-full overflow-hidden rounded-[28px] px-4 py-2.5 text-[#FAF7F2] md:w-[620px] md:px-5 ${
              pillUsesBackdropBlur ? "backdrop-blur-xl" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-6">
              <Link
                href="/"
                onClick={(e) => {
                  setMobileOpen(false);
                  if (isHome) {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                }}
                className="inline-flex items-center gap-2 transition-opacity hover:opacity-90"
                aria-label="MOVIETELLE home"
              >
                <span className="flex size-7 items-center justify-center rounded-lg bg-[#D2A09F]/20">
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
                <span className="font-brand text-[12px] font-semibold tracking-[0.14em] text-[#FAF7F2] uppercase">
                  Movietelle
                </span>
              </Link>

              <nav
                aria-label="Public site"
                className="relative hidden items-center gap-5 text-[13px] font-medium text-[#FAF7F2]/70 md:flex"
              >
                {links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={link.href === activeHref ? "page" : undefined}
                    // Close the hover panel on navigation, like the links
                    // inside the panel already do.
                    onClick={() => setHoveredNav(null)}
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
                    className={cn(
                      "inline-flex items-center gap-1 transition-colors hover:text-white",
                      link.href === activeHref && "text-[#FAF7F2]",
                      hoveredNav === link.label && "text-white",
                    )}
                  >
                    <span data-nav-label>{link.label}</span>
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
                {activeHref !== undefined ? (
                  <DesktopUnderline activeHref={activeHref} />
                ) : null}
              </nav>

              <Link
                href="/search"
                className="hidden shrink-0 items-center justify-center rounded-full bg-[#FAF7F2] px-4 py-1.5 text-[12px] font-semibold whitespace-nowrap text-[#1C1717] transition-colors hover:bg-white md:inline-flex"
              >
                Book now
              </Link>

              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-expanded={mobileOpen}
                aria-label={mobileOpen ? "Close menu" : "Open menu"}
                className="inline-flex size-8 items-center justify-center rounded-lg text-[#FAF7F2]/85 hover:bg-white/10 hover:text-white md:hidden"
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
                                href={link.href}
                                onClick={() => setMobileOpen(false)}
                                aria-current={
                                  link.href === activeHref ? "page" : undefined
                                }
                                className={cn(
                                  "inline-flex items-center gap-2.5 text-[18px] font-medium hover:text-white",
                                  link.href === activeHref
                                    ? "text-[#FAF7F2]"
                                    : "text-[#FAF7F2]/80",
                                )}
                              >
                                <span
                                  aria-hidden
                                  className={cn(
                                    "size-1.5 shrink-0 rounded-full",
                                    link.href === activeHref
                                      ? "bg-[#D2A09F]"
                                      : "bg-transparent",
                                  )}
                                />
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
                                  className="inline-flex size-8 items-center justify-center text-[#FAF7F2]/70 transition-colors hover:text-white"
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
                                  <div className="mt-2 rounded-[12px] border border-white/10 bg-white/5 p-3">
                                    <div className="text-[13px] font-semibold text-[#FAF7F2]">
                                      {link.headline}
                                    </div>
                                    <p className="mt-1 text-[12px] leading-relaxed text-[#FAF7F2]/70">
                                      {link.description}
                                    </p>
                                    <Link
                                      href={link.href}
                                      onClick={() => setMobileOpen(false)}
                                      className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[#FAF7F2] hover:underline"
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
                      href="/search"
                      onClick={() => setMobileOpen(false)}
                      className="mt-6 flex w-full items-center justify-center rounded-full bg-[#FAF7F2] px-5 py-2.5 text-[13px] font-semibold text-[#1C1717] hover:bg-white"
                    >
                      Book now
                    </Link>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
            {/* Desktop Hover Info Morph (inside pill) */}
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
                        <div className="text-[10.5px] font-semibold tracking-wider text-[#D2A09F] uppercase">
                          {activeNav.label}
                        </div>
                        <div className="mt-0.5 text-[14px] font-semibold text-[#FAF7F2]">
                          {activeNav.headline}
                        </div>
                        <p className="mt-1 text-[12px] leading-relaxed text-[#FAF7F2]/70">
                          {activeNav.description}
                        </p>
                        <Link
                          href={activeNav.href}
                          onClick={() => setHoveredNav(null)}
                          className="mt-2.5 inline-flex items-center gap-1 bg-gradient-to-r from-primary to-primary bg-[length:0%_1px] bg-left-bottom bg-no-repeat pb-0.5 text-[12px] font-semibold text-[#D2A09F] transition-[color,background-size] duration-300 hover:bg-[length:100%_1px] hover:text-white"
                        >
                          <span>{activeNav.cta}</span>
                          <ChevronRight
                            className="size-3.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                      <Link
                        href={activeNav.href}
                        onClick={() => setHoveredNav(null)}
                        className="group relative aspect-[16/10] w-36 shrink-0 overflow-hidden rounded-[12px] border border-white/10 bg-[#2A2323]"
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
