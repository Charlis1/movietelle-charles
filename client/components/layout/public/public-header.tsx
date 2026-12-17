"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { Menu, X } from "lucide-react";

const links = [
  { href: "/search", label: "Rooms" },
  { href: "/properties", label: "Properties" },
  { href: "/check-in", label: "Check-in" },
];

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

  return (
    <>
      <motion.header
        style={{ top: headerTop }}
        className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-3 will-change-[top] md:px-0"
      >
        <div className="pointer-events-auto relative flex w-auto items-start">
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
              backgroundColor: mobileOpen ? "rgba(28, 23, 23, 0.96)" : bgColor,
              boxShadow: mobileOpen
                ? "inset 0 0 0 1px rgba(255, 255, 255, 0.12), 0 14px 36px rgba(28, 23, 23, 0.24)"
                : boxShadow,
              WebkitBackdropFilter: "blur(24px)",
              isolation: "isolate",
              transform: "translateZ(0)",
            }}
            className="relative z-10 w-auto overflow-hidden px-4 py-2.5 text-[#FAF7F2] backdrop-blur-xl will-change-[border-radius,background-color,box-shadow] md:px-5"
          >
            <div className="flex items-center justify-between gap-6">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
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
                    className="transition-colors hover:text-white"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>

              <Link
                href="/search"
                className="hidden items-center justify-center rounded-full bg-[#FAF7F2] px-4 py-1.5 text-[12px] font-semibold text-[#1C1717] transition-colors hover:bg-white md:inline-flex"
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
                  transition={{ type: "spring", stiffness: 320, damping: 32 }}
                  className="overflow-hidden md:hidden"
                >
                  <div className="mt-4 border-t border-white/10 pt-4 pb-2">
                    <nav
                      aria-label="Public site mobile"
                      className="flex flex-col gap-3.5 px-1"
                    >
                      {links.map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={() => setMobileOpen(false)}
                          className="text-[18px] font-medium text-[#FAF7F2]/80 hover:text-white"
                        >
                          {link.label}
                        </Link>
                      ))}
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
