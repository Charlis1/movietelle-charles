"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { PublicContainer } from "@/components/layout/public/public-container";
import {
  STAY_MOMENTS,
  type SpacesCarouselSlide,
} from "@/components/public/stay-moments-data";

export type { SpacesCarouselSlide };

// 7 slots: -3 and +3 act as invisible pre-mounted staging buffers so cards
// always glide in/out smoothly from the edges with zero AnimatePresence glitches.
const SLOT_OFFSETS = [-3, -2, -1, 0, 1, 2, 3] as const;
const AUTOPLAY_MS = 4500;
const DRAG_DEADZONE_PX = 8;

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function shortestDelta(targetIdx: number, activeIdx: number, count: number) {
  let d = mod(targetIdx - activeIdx, count);
  if (d > count / 2) {
    d -= count;
  }
  return d;
}

function slotPose(offset: number) {
  const absD = Math.abs(offset);
  const sign = Math.sign(offset);

  if (absD === 0) {
    return { x: "0%", scale: 1, opacity: 1, zIndex: 30 };
  }
  if (absD === 1) {
    return {
      x: `${sign * 76}%`,
      scale: 0.84,
      opacity: 0.92,
      zIndex: 20,
    };
  }
  if (absD === 2) {
    return {
      x: `${sign * 136}%`,
      scale: 0.68,
      opacity: 0.6,
      zIndex: 10,
    };
  }
  return {
    x: `${sign * 180}%`,
    scale: 0.56,
    opacity: 0,
    zIndex: 0,
  };
}

export function SpacesCarouselSection({
  slides = STAY_MOMENTS,
}: {
  slides?: SpacesCarouselSlide[];
}) {
  const [step, setStep] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(true);

  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    dragging: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    dragging: false,
  });
  const suppressClickRef = useRef(false);
  const lastWheelRef = useRef(0);

  const dragX = useMotionValue(0);
  const prefersReducedMotion = useReducedMotion();
  const count = slides.length;
  const activeIndex = count > 0 ? mod(step, count) : 0;

  const stepBy = useCallback((delta: number) => {
    if (delta === 0) return;
    setStep((prev) => prev + delta);
  }, []);

  const jumpTo = useCallback(
    (targetIdx: number) => {
      if (count === 0) return;
      const delta = shortestDelta(targetIdx, activeIndex, count);
      if (delta !== 0) {
        stepBy(delta);
      }
    },
    [activeIndex, count, stepBy],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        stepBy(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepBy(-1);
      }
    },
    [stepBy],
  );

  // Clean pointer drag with deadzone so clicks never jiggle or get swallowed
  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      suppressClickRef.current = false;
      pointerRef.current = {
        active: true,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: performance.now(),
        dragging: false,
      };
    },
    [],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const state = pointerRef.current;
      if (!state.active || state.pointerId !== event.pointerId) return;

      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;

      if (!state.dragging) {
        if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > DRAG_DEADZONE_PX) {
          state.active = false;
          return;
        }
        if (Math.abs(dx) < DRAG_DEADZONE_PX) return;
        state.dragging = true;
        suppressClickRef.current = true;
        setIsDragging(true);
        event.currentTarget.setPointerCapture(event.pointerId);
      }

      const clamped = Math.max(-120, Math.min(120, dx * 0.38));
      dragX.set(clamped);
    },
    [dragX],
  );

  const finishPointerDrag = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const state = pointerRef.current;
      if (!state.active || state.pointerId !== event.pointerId) return;

      const wasDragging = state.dragging;
      const dx = event.clientX - state.startX;
      const elapsed = Math.max(16, performance.now() - state.startTime);
      const velocityX = (dx / elapsed) * 1000;

      state.active = false;
      state.dragging = false;
      state.pointerId = null;

      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }

      if (!wasDragging) return;

      setIsDragging(false);
      animate(dragX, 0, {
        type: "spring",
        stiffness: 340,
        damping: 36,
      });

      if (Math.abs(dx) >= 44 || Math.abs(velocityX) >= 320) {
        stepBy(dx < 0 ? 1 : -1);
      }
    },
    [dragX, stepBy],
  );

  // Trackpad horizontal two-finger scroll (never hijacks vertical page scroll)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      if (Math.abs(event.deltaX) < 28) return;

      const now = Date.now();
      if (now - lastWheelRef.current < 450) return;
      lastWheelRef.current = now;

      stepBy(event.deltaX > 0 ? 1 : -1);
    };

    stage.addEventListener("wheel", onWheel, { passive: true });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [stepBy]);

  // Pause auto-play off-screen OR when the browser tab is hidden/backgrounded
  // (prevents setTimeout from advancing while requestAnimationFrame springs are throttled)
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const observer = new IntersectionObserver(
      (entries) => {
        setIsInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.1 },
    );
    observer.observe(section);

    const onVisibilityChange = () => {
      setIsTabVisible(!document.hidden);
    };
    onVisibilityChange();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const autoPlayActive =
    count > 1 &&
    !prefersReducedMotion &&
    isInView &&
    isTabVisible &&
    !isDragging;

  // Continuous 4.5s auto-play while visible, resetting cleanly after manual interaction
  useEffect(() => {
    if (!autoPlayActive) return;
    const nextStep = step + 1;
    const timer = window.setTimeout(() => {
      setStep(nextStep);
    }, AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoPlayActive, step]);

  const activeSlide = slides[activeIndex] ?? slides[0];

  return (
    <section
      ref={sectionRef}
      aria-label="Ways to stay in Maribago"
      className="relative isolate flex min-h-svh flex-col justify-between overflow-hidden border-y border-line bg-canvas pt-24 pb-12 sm:pt-28 sm:pb-14 lg:h-svh"
    >
      {/* Static pure CSS radial veil + minimalist concentric isochrone rings (zero scroll JS) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_58%_at_50%_56%,rgba(210,160,159,0.14)_0%,rgba(244,236,232,0.52)_48%,rgba(250,247,242,0)_100%)]" />
        <svg
          viewBox="0 0 1440 760"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full opacity-75"
        >
          <circle
            cx="720"
            cy="410"
            r="190"
            fill="none"
            stroke="#e8e0dc"
            strokeWidth="1"
          />
          <circle
            cx="720"
            cy="410"
            r="340"
            fill="none"
            stroke="#e8e0dc"
            strokeWidth="1"
            strokeDasharray="4 6"
          />
          <circle
            cx="720"
            cy="410"
            r="510"
            fill="none"
            stroke="#e8e0dc"
            strokeWidth="1"
          />
          <circle
            cx="720"
            cy="410"
            r="690"
            fill="none"
            stroke="#e8e0dc"
            strokeWidth="1"
            strokeOpacity="0.65"
          />
          <line
            x1="0"
            y1="410"
            x2="1440"
            y2="410"
            stroke="#e8e0dc"
            strokeWidth="1"
            strokeOpacity="0.55"
          />
          <line
            x1="720"
            y1="0"
            x2="720"
            y2="760"
            stroke="#e8e0dc"
            strokeWidth="1"
            strokeOpacity="0.45"
          />
        </svg>
      </div>

      {/* Top header row: consistent left pill + headline matching Sections 3 & 4 */}
      <PublicContainer padding={false} className="pb-6 md:pb-4">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={
            prefersReducedMotion
              ? { duration: 0.01 }
              : { duration: 1.0, ease: [0.16, 1, 0.3, 1] }
          }
          className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"
        >
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/85 px-3 py-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-[#8F6463] uppercase">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden />
              <span>Flexible Stays · Maribago</span>
            </div>
            <h2 className="mt-2.5 leading-[1.06]">
              <span className="font-brand text-[26px] font-semibold tracking-[-0.03em] text-ink uppercase sm:text-4xl lg:text-[42px]">
                Built for{" "}
              </span>
              <span className="font-heading text-[28px] font-normal italic tracking-[-0.02em] text-secondary sm:text-[38px] lg:text-[44px]">
                your moment
              </span>
            </h2>
          </div>

          <p className="hidden max-w-xs text-right text-[13px] leading-relaxed text-muted sm:text-sm md:block md:pt-1">
            4-hour escapes, layover resets, and overnight stays—minutes from
            Mactan’s beaches and airport.
          </p>
        </motion.div>
      </PublicContainer>

      {/* Carousel centerpiece: clear 3-tier hierarchy (serif title -> photo -> category/details) */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={
          prefersReducedMotion
            ? { duration: 0.01 }
            : { duration: 1.1, delay: 0.14, ease: [0.16, 1, 0.3, 1] }
        }
        className="my-auto flex w-full flex-col items-center"
      >
        <motion.h3
          key={activeSlide?.id}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="mb-3 font-heading text-lg font-medium tracking-[-0.01em] text-ink sm:text-xl"
        >
          {activeSlide?.title}
        </motion.h3>

        {/* Critically damped 7-slot coverflow stage (pure 2D GPU transforms to prevent backdrop-blur artifacts) */}
        <div
          ref={stageRef}
          aria-roledescription="carousel"
          aria-label="Movietelle ways to stay carousel"
          className="relative flex h-[215px] w-full overflow-hidden select-none sm:h-[255px] md:h-[285px]"
        >
          <motion.div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointerDrag}
            onPointerCancel={finishPointerDrag}
            style={{ x: dragX }}
            className="relative flex h-full w-full cursor-grab touch-pan-y items-center justify-center active:cursor-grabbing"
          >
            {SLOT_OFFSETS.map((offset) => {
              const virtualId = step + offset;
              const slideIdx = mod(virtualId, count);
              const slide = slides[slideIdx];
              if (!slide) return null;

              const pose = slotPose(offset);
              const isCenter = offset === 0;
              const isHidden = Math.abs(offset) > 2;

              return (
                <motion.button
                  key={virtualId}
                  type="button"
                  initial={
                    step !== 0
                      ? {
                          x: `${Math.sign(offset || 1) * 180}%`,
                          scale: 0.56,
                          opacity: 0,
                        }
                      : false
                  }
                  animate={{
                    x: pose.x,
                    scale: pose.scale,
                    opacity: pose.opacity,
                  }}
                  onClick={() => {
                    if (suppressClickRef.current || isCenter || isHidden) {
                      return;
                    }
                    stepBy(offset);
                  }}
                  onKeyDown={handleKeyDown}
                  tabIndex={isHidden ? -1 : 0}
                  aria-hidden={isHidden || undefined}
                  aria-label={
                    isCenter ? `${slide.title} (active)` : `View ${slide.title}`
                  }
                  aria-current={isCenter ? "true" : undefined}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : {
                          type: "spring",
                          stiffness: 300,
                          damping: 34,
                          mass: 0.85,
                        }
                  }
                  style={{
                    zIndex: pose.zIndex,
                    pointerEvents: isHidden ? "none" : "auto",
                  }}
                  className={`absolute aspect-[3/2] h-[195px] overflow-hidden rounded-[8px] border text-left focus-visible:outline-2 focus-visible:outline-secondary sm:h-[235px] md:h-[264px] ${
                    isCenter
                      ? "cursor-grab border-white/50 ring-1 ring-[#1C1717]/15 shadow-[0_22px_48px_rgba(28,23,23,0.24)] active:cursor-grabbing"
                      : "cursor-pointer border-white/20 shadow-[0_10px_24px_rgba(28,23,23,0.12)] hover:border-white/40"
                  }`}
                >
                  <div className="relative h-full w-full bg-[#2B2221]">
                    {slide.imageUrl ? (
                      <Image
                        src={slide.imageUrl}
                        alt={slide.title}
                        fill
                        quality={75}
                        sizes="(max-width: 640px) 82vw, 420px"
                        className="object-cover"
                      />
                    ) : null}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1C1717]/40 via-transparent to-[#1C1717]/15"
                    />
                  </div>
                </motion.button>
              );
            })}
          </motion.div>
        </div>

        {/* Navigation + stay duration + description + pagination + CTA below carousel */}
        <div
          aria-live={autoPlayActive ? "off" : "polite"}
          aria-atomic="true"
          className="mx-auto mt-3 flex max-w-lg flex-col items-center justify-center px-6 text-center"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              onKeyDown={handleKeyDown}
              aria-label="Previous stay moment"
              className="inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors hover:border-[#8F6463] hover:text-[#8F6463]"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <span className="min-w-[190px] font-brand text-[11px] font-semibold tracking-[0.14em] text-[#8F6463] uppercase">
              {activeSlide?.category}
            </span>
            <button
              type="button"
              onClick={() => stepBy(1)}
              onKeyDown={handleKeyDown}
              aria-label="Next stay moment"
              className="inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors hover:border-[#8F6463] hover:text-[#8F6463]"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>

          <motion.div
            key={activeSlide?.id}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="flex flex-col items-center"
          >
            <p className="mt-1.5 font-sans text-xs font-medium tracking-[0.02em] text-ink/80">
              {activeSlide?.duration}
            </p>

            <p className="mt-1.5 min-h-[2.6rem] max-w-sm text-xs leading-relaxed text-muted sm:text-[13px]">
              {activeSlide?.description}
            </p>
          </motion.div>

          {/* Clean pagination pills (no per-frame scaleX loop to keep frosted topbar crisp) */}
          <div
            aria-label="Choose a stay moment"
            className="mt-1 flex items-center"
          >
            {slides.map((slide, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  aria-current={isCurrent ? "true" : undefined}
                  aria-label={`Go to ${slide.title}`}
                  onClick={() => jumpTo(idx)}
                  onKeyDown={handleKeyDown}
                  className="group inline-flex items-center justify-center px-1 py-2.5"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-300 ${
                      isCurrent
                        ? "w-7 bg-[#8F6463]"
                        : "w-1.5 bg-line group-hover:bg-[#8F6463]/50"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <Link
            href="/search"
            className="group mt-1 inline-flex items-center gap-1.5 font-brand text-[11px] font-semibold tracking-[0.12em] text-[#8F6463] uppercase transition-colors hover:text-ink"
          >
            Check availability
            <ArrowRight
              className="size-3.5 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
        </div>
      </motion.div>

      {/* Semantic SSR list so all 6 stay moments remain indexable with full descriptions */}
      <ul className="sr-only">
        {slides.map((slide) => (
          <li key={slide.id}>
            <h3>{slide.title}</h3>
            <p>
              {slide.category} · {slide.duration}
            </p>
            <p>{slide.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
