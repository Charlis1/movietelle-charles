"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { ChevronRight, Menu, X } from "lucide-react";

const links = [
  {
    href: "/search",
    label: "Rooms",
    headline: "Boutique suites, studios & bunk rooms",
    description:
      "Book by the hour or overnight with instant online registration and smart-lock access.",
    cta: "Browse all rooms",
    image: "/images/movietelle/suite-bedroom.jpg",
  },
  {
    href: "/properties",
    label: "Properties",
    headline: "24/7 self-check-in locations in Cebu",
    description:
      "Located in Maribago, Mactan — steps from resorts, dining, and the airport.",
    cta: "View properties",
    image: "/images/movietelle/property-mactan.jpg",
  },
  {
    href: "/check-in",
    label: "Check-in",
    headline: "Skip the front desk completely",
    description:
      "Upload your ID online before arrival and receive your personal smart-lock door code.",
    cta: "Start check-in",
    image: "/images/movietelle/reception-lounge.jpg",
  },
] as const;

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
  // streams in behind Suspense; the prerendered fallback is the homepage
  // (notch-at-rest) rendering.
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
    <PublicHeaderContent pathname={pathname} reserveSpace={reserveSpace} />
  );
}

function PublicHeaderContent({
  pathname,
  reserveSpace,
}: {
  pathname: string | null;
  reserveSpace: boolean;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [expandedMobileNav, setExpandedMobileNav] = useState<string | null>(
    null,
  );
  const activeNav = links.find((l) => l.label === hoveredNav) ?? null;
  // The notch-at-rest state only makes sense on the homepage, where the
  // dark hero section runs edge-to-edge behind the bar. On the booking
  // journey pages (search, properties, checkout, confirmation) the light
  // canvas starts below the header, so the bar rests as a floating pill
  // instead of a square-topped notch dangling 10px below the top edge.
  const isHome = pathname === "/";
  const routeOffset = useMotionValue(isHome ? 0 : 1);
  useEffect(() => {
    routeOffset.set(isHome ? 0 : 1);
  }, [isHome, routeOffset]);

  const { scrollY } = useScroll();
  const scrollProgress = useTransform(scrollY, [0, 72], [0, 1], {
    clamp: true,
  });
  const rawProgress = useTransform(
    [scrollProgress, routeOffset],
    ([scroll, offset]: number[]) => Math.max(scroll, offset),
  );
  const smooth = useSpring(rawProgress, {
    stiffness: 260,
    damping: 30,
    mass: 0.65,
  });

  // Continuous spring-driven values (clamped for iOS Safari rubber-band overscroll).
  // At rest the bar sits flush against the safe-area top edge so the concave
  // ears actually connect to it; scrolling lifts it into the floating pill.
  const headerTop = useTransform(
    smooth,
    [0, 1],
    [
      "calc(0px + env(safe-area-inset-top, 0px))",
      "calc(0.625rem + env(safe-area-inset-top, 0px))",
    ],
    { clamp: true },
  );
  // The bar attaches border-to-border along the TOP edge; on mobile it
  // keeps a 12px side gutter (px-3 in the header className below) so the
  // gentle left/right bottom radii stay visible against the background
  // instead of flushing into the viewport edges.
  const topRadius = useTransform(smooth, [0.12, 1], [0, 28], { clamp: true });
  const bottomRadius = useTransform(smooth, [0, 1], [20, 28], { clamp: true });
  // Keep bar 100% opaque while concave ears are visible so the 1px ear overlap never shows a seam
  const bgColor = useTransform(
    smooth,
    [0, 0.24, 1],
    ["rgba(28, 23, 23, 1)", "rgba(28, 23, 23, 1)", "rgba(28, 23, 23, 0.78)"],
    { clamp: true },
  );
  // Use inset box-shadow instead of CSS border to avoid a 1px transparent gap at scrollY = 0
  const boxShadow = useTransform(
    smooth,
    [0, 0.25, 1],
    [
      "inset 0 0 0 1px rgba(255, 255, 255, 0), 0 14px 36px rgba(28, 23, 23, 0)",
      "inset 0 0 0 1px rgba(255, 255, 255, 0.04), 0 14px 36px rgba(28, 23, 23, 0.08)",
      "inset 0 0 0 1px rgba(255, 255, 255, 0.16), 0 14px 36px rgba(28, 23, 23, 0.24)",
    ],
    { clamp: true },
  );
  const earOpacity = useTransform(smooth, [0, 0.22], [1, 0], { clamp: true });
  const earScale = useTransform(smooth, [0, 0.28], [1, 0.65], { clamp: true });
  const [isScrolled, setIsScrolled] = useState(false);

  useMotionValueEvent(smooth, "change", (latest) => {
    setIsScrolled(latest > 0.15);
  });

  return (
    <>
      <motion.header
        initial={{ opacity: 0, y: -24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        style={{ top: headerTop }}
        className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-5 will-change-[top] md:px-0"
      >
        <div
          onMouseLeave={() => setHoveredNav(null)}
          className="pointer-events-auto relative flex w-full items-start justify-center md:w-auto"
        >
          {/* Left concave ear (overlapped by 1px to eliminate subpixel hairline seam).
              Desktop-only: the 19px ear would overflow mobile's 12px gutter;
              there the bar's own bottom radii carry the left/right curve. */}
          <motion.svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            style={{
              opacity: earOpacity,
              scale: earScale,
              transformOrigin: "top right",
            }}
            className="pointer-events-none absolute top-0 -left-[19px] z-0 hidden size-5 fill-[#1C1717] will-change-[transform,opacity] md:block"
          >
            <path d="M0 0h20v20C20 8.954 11.046 0 0 0Z" />
          </motion.svg>

          {/* Center Notch -> Floating Glass Pill (WebKit-safe clipping + isolation) */}
          <motion.div
            style={{
              // Radii come only from the scroll/route morph so opening the
              // mobile menu never snaps the corners to a different radius.
              borderTopLeftRadius: topRadius,
              borderTopRightRadius: topRadius,
              borderBottomLeftRadius: bottomRadius,
              borderBottomRightRadius: bottomRadius,
              backgroundColor: mobileOpen ? "#1C1717" : bgColor,
              boxShadow: mobileOpen
                ? "0 14px 36px rgba(28, 23, 23, 0.24)"
                : boxShadow,
              WebkitBackdropFilter: hoveredNav && !mobileOpen ? "blur(24px)" : "none",
              isolation: "isolate",
            }}
            className={`relative z-10 w-full overflow-hidden px-4 py-2.5 text-[#FAF7F2] transition-[max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[border-radius,background-color,box-shadow,max-width] md:w-[620px] md:max-w-none md:px-5 ${
              hoveredNav && !mobileOpen ? "backdrop-blur-xl" : ""
            } ${isScrolled ? "max-w-full" : "max-w-[240px]"}`}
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
                className="hidden items-center gap-5 text-[13px] font-medium text-[#FAF7F2]/70 md:flex"
              >
                {links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onMouseEnter={() =>
                      setHoveredNav(link.label === "Check-in" ? null : link.label)
                    }
                    onFocus={() =>
                      setHoveredNav(link.label === "Check-in" ? null : link.label)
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
                          hoveredNav === link.label ? "rotate-90 opacity-100" : ""
                        }`}
                      />
                    ) : null}
                  </Link>
                ))}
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
                                className="text-[18px] font-medium text-[#FAF7F2]/80 hover:text-white"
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
                                      <ChevronRight className="size-3.5" aria-hidden="true" />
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
                          <ChevronRight className="size-3.5" aria-hidden="true" />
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
                          <ChevronRight className="size-3.5" aria-hidden="true" />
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

          {/* Right concave ear (overlapped by 1px to eliminate subpixel hairline seam) */}
          <motion.svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            style={{
              opacity: earOpacity,
              scale: earScale,
              transformOrigin: "top left",
            }}
            className="pointer-events-none absolute top-0 -right-[19px] z-0 hidden size-5 fill-[#1C1717] will-change-[transform,opacity] md:block"
          >
            <path d="M0 20V0h20C8.954 0 0 8.954 0 20Z" />
          </motion.svg>
        </div>
      </motion.header>
      {/* In-flow clearance for the fixed floating pill on non-home pages;
          the homepage hero provides its own top padding instead. Height is
          spring-animated (same Motion spring as the header morph) so route
          switches glide the content down instead of jumping it. */}
      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{ height: isHome || !reserveSpace ? 0 : "auto" }}
        transition={{ type: "spring", stiffness: 260, damping: 30, mass: 0.65 }}
        className="overflow-hidden"
      >
        <div className="h-[calc(5rem+env(safe-area-inset-top,0px))]" />
      </motion.div>
    </>
  );
}
