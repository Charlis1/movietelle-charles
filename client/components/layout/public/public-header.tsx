"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  motionValue,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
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

/** Segment-safe prefix match: `/book` matches `/book/x` but not `/booking`. */
function matchesRoute(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function getActiveNavHref(pathname: string | null): string | null {
  if (!pathname) return null;
  const active = links.find((link) =>
    link.match.some((prefix) => matchesRoute(pathname, prefix)),
  );
  return active?.href ?? null;
}

/** Underline width in px (`w-4`); used to centre it under the label. */
const UNDERLINE_WIDTH = 16;

/** Approved slide timing: 300ms ease-in-out tween, no bounce. */
const SLIDE_TRANSITION = {
  type: "tween",
  duration: 0.3,
  ease: [0.4, 0, 0.2, 1],
} as const;

/**
 * Last on-screen underline position (px from the nav's left edge), shared by
 * every header instance. With `cacheComponents`, Next.js hides the (public) and
 * (guest) layouts with React <Activity> instead of unmounting them, so the
 * header being shown may be a fresh mount OR a previously hidden one. Either
 * way it starts from this position and slides to its own link. `null` means
 * "nothing to slide from": the underline appears in place.
 */
let lastUnderlineX: number | null = null;

/**
 * Token of the underline instance currently driving `lastUnderlineX`. Only
 * the owner may write it, so a hidden header (or one whose cleanup runs late)
 * can never overwrite the visible header's position.
 */
let underlineOwner: object | null = null;

function DesktopUnderline({ activeHref }: { activeHref: string | null }) {
  useEffect(() => {
    // No active link here. Forget the position so the next highlight appears
    // in place, unless another (visible) underline currently owns it.
    if (activeHref === null && underlineOwner === null) lastUnderlineX = null;
  }, [activeHref]);

  return activeHref === null ? null : (
    <SlidingUnderline activeHref={activeHref} />
  );
}

function SlidingUnderline({ activeHref }: { activeHref: string }) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const underlineRef = useRef<HTMLSpanElement>(null);
  // Driven imperatively: no declarative `initial`/`animate`, so motion has no
  // stored start position to replay when <Activity> reveals this header.
  const x = useMotionValue(0);
  const [shown, setShown] = useState(false);
  const reduceMotion = useReducedMotion();

  // Runs on mount, on every active-link change, and every time <Activity>
  // reveals this header; its cleanup runs on hide, change and unmount.
  useLayoutEffect(() => {
    const nav = anchorRef.current?.parentElement;
    if (!nav) return;
    const token = {};
    let active = true;
    let controls: ReturnType<typeof animate> | null = null;
    let target: number | null = null;

    // Keep the shared position in sync with what is actually on screen,
    // including mid-slide, but only while this instance owns it.
    const unsubscribe = x.on("change", (latest) => {
      if (underlineOwner === token) lastUnderlineX = latest;
    });

    const measure = (): number | null => {
      if (!active || !nav.isConnected) return null;
      const anchor = nav.querySelector<HTMLElement>(`a[href="${activeHref}"]`);
      // Centre under the label text, not the label + chevron.
      const link =
        anchor?.querySelector<HTMLElement>("[data-nav-label]") ?? anchor;
      if (!link?.isConnected) return null;
      const navRect = nav.getBoundingClientRect();
      const linkRect = link.getBoundingClientRect();
      // Hidden nav (below `md`, or inside hidden <Activity>) measures 0 wide.
      if (navRect.width === 0 || linkRect.width === 0) return null;
      return (
        linkRect.left - navRect.left + linkRect.width / 2 - UNDERLINE_WIDTH / 2
      );
    };

    const jumpTo = (value: number) => {
      controls?.stop();
      controls = null;
      x.jump(value);
      // Write the transform now (motion paints on its next frame) so a
      // revealed header never shows its stale position for a frame.
      const el = underlineRef.current;
      if (el) el.style.transform = `translateX(${value}px)`;
    };

    const moveTo = (to: number, from: number | null) => {
      underlineOwner = token;
      target = to;
      if (from === null || reduceMotion || Math.abs(from - to) < 0.5) {
        jumpTo(to);
      } else {
        jumpTo(from);
        controls = animate(x, to, SLIDE_TRANSITION);
      }
      setShown(true);
    };

    const initial = measure();
    if (initial !== null) moveTo(initial, lastUnderlineX);

    // Re-measure when the nav resizes (web fonts loading, crossing `md`).
    const observer = new ResizeObserver(() => {
      const next = measure();
      if (next === null) return;
      // First valid measurement (nav was hidden): place without animating.
      if (target === null) {
        moveTo(next, null);
        return;
      }
      // Also swallows the observer's initial callback, so it can't interrupt
      // a slide that just started.
      if (Math.abs(next - target) < 0.5) return;
      moveTo(next, reduceMotion ? null : x.get());
    });
    observer.observe(nav);

    return () => {
      active = false;
      observer.disconnect();
      controls?.stop();
      controls = null;
      if (underlineOwner === token) {
        // Hand over the real position (mid-slide if interrupted).
        lastUnderlineX = x.get();
        underlineOwner = null;
      }
      unsubscribe();
    };
  }, [activeHref, reduceMotion, x]);

  return (
    <>
      {/* Zero-size marker so the effect can find the nav before the underline exists. */}
      <span ref={anchorRef} hidden />
      <motion.span
        ref={underlineRef}
        aria-hidden
        style={{ x }}
        className={cn(
          "pointer-events-none absolute -bottom-1.5 left-0 h-0.5 w-4 rounded-full bg-[#D2A09F]",
          !shown && "opacity-0",
        )}
      />
    </>
  );
}

/**
 * First-load entrance (fade in + drop from -24px), shared by every header
 * instance. The (public) and (guest) layouts each render their own header,
 * and Next.js hides/reveals them with <Activity> instead of remounting. A
 * declarative `initial` would replay on every reveal (motion resets values to
 * `initial` when an element is shown again), so the entrance is one shared
 * 0 → 1 progress value instead: it runs once per page load, is never stopped
 * by a component cleanup, and any header shown later reads wherever it is.
 */
const headerEntrance = motionValue(0);
let headerEntranceStarted = false;
const ENTRANCE_TRANSITION = {
  duration: 0.65,
  ease: [0.22, 1, 0.36, 1],
} as const;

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
  const reduceMotion = useReducedMotion();
  const entranceY = useTransform(headerEntrance, [0, 1], [-24, 0]);

  // Start the shared entrance once. Strict Mode's extra setup/cleanup cycle
  // and later header instances see `headerEntranceStarted` and leave the
  // running (or finished) animation alone; there is deliberately no cleanup.
  useLayoutEffect(() => {
    if (headerEntranceStarted) return;
    headerEntranceStarted = true;
    if (reduceMotion) headerEntrance.jump(1);
    else animate(headerEntrance, 1, ENTRANCE_TRANSITION);
  }, [reduceMotion]);

  // Transient UI must not survive <Activity> hiding this layout: otherwise a
  // hover panel open at the moment of navigation reappears on return.
  useLayoutEffect(
    () => () => {
      setHoveredNav(null);
      setExpandedMobileNav(null);
      setMobileOpen(false);
    },
    [],
  );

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
        style={{ top: headerTop, opacity: headerEntrance, y: entranceY }}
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
              WebkitBackdropFilter:
                hoveredNav && !mobileOpen ? "blur(24px)" : "none",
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
                  {/* Desktop Hover Info Morph (inside pill) */}
                  <AnimatePresence initial={false}>
                    {activeNav && !mobileOpen ? (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{
                          duration: 0.24,
                          ease: [0.22, 1, 0.36, 1],
                        }}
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
