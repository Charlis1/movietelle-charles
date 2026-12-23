"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

const RAIL_HEIGHTS = [16, 56, 100] as const;

const RITUAL_STEPS = [
  {
    num: "01",
    title: "Instant confirmation",
    description:
      "Pay in full or 30% deposit. Your booking reference and guest pass issue immediately.",
    badge: "Confirmed · MT-2026-8412",
    image: "/images/movietelle/it-park-cinema-suite.jpg",
  },
  {
    num: "02",
    title: "Pre-arrival self-registration",
    description:
      "Confirm your arrival window and guest ID on your phone—synced directly to the local desk.",
    badge: "Pre-Registration · Step 2",
    image: "/images/movietelle/lobby-lounge.jpg",
  },
  {
    num: "03",
    title: "Smart-lock PIN released",
    description:
      "Your private door code unlocks automatically once housekeeping clears your suite.",
    badge: "Access Released · Unit 4B",
    image: "/images/movietelle/suite-bedroom.jpg",
  },
] as const;

export function ArrivalRitualSection() {
  const [activeStep, setActiveStep] = useState(0);
  const [railPct, setRailPct] = useState<number>(RAIL_HEIGHTS[0]);
  const [allCompleted, setAllCompleted] = useState(false);
  const [isScrollDriven, setIsScrollDriven] = useState(false);
  const phoneReelRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);
  const activeStepRef = useRef(0);
  const programmaticRef = useRef(false);
  const lockTimerRef = useRef<number | null>(null);

  const syncPhoneToStep = useCallback((idx: number) => {
    const reel = phoneReelRef.current;
    const slide = reel?.children[idx] as HTMLElement | undefined;
    programmaticRef.current = true;
    if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
    if (reel && slide) {
      reel.scrollTo({ top: slide.offsetTop - 6, behavior: "smooth" });
    }
    lockTimerRef.current = window.setTimeout(() => {
      programmaticRef.current = false;
    }, 520);
  }, []);

  function scrollPhoneToStep(idx: number) {
    setIsScrollDriven(false);
    setAllCompleted(false);
    activeStepRef.current = idx;
    setActiveStep(idx);
    setRailPct(RAIL_HEIGHTS[idx] ?? 16);
    syncPhoneToStep(idx);
  }

  useEffect(() => {
    const reel = phoneReelRef.current;
    if (!reel || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (programmaticRef.current) return;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(
              (entry.target as HTMLElement).dataset.phoneSlide,
            );
            if (!Number.isNaN(idx)) {
              setIsScrollDriven(false);
              setAllCompleted(false);
              activeStepRef.current = idx;
              setActiveStep(idx);
              setRailPct(RAIL_HEIGHTS[idx] ?? 16);
            }
          }
        }
      },
      { root: reel, threshold: 0.6 },
    );

    Array.from(reel.children).forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
    };
  }, [activeStepRef]);

  useEffect(() => {
    let rafId = 0;

    const updateFromScroll = () => {
      rafId = 0;
      const container = stepsRef.current;
      if (!container) return;

      const stepEls = Array.from(
        container.querySelectorAll<HTMLButtonElement>(".ritual-step-btn"),
      );
      if (stepEls.length < 3) return;

      const rects = stepEls.map((el) => el.getBoundingClientRect());
      const centers = rects.map((r) => r.top + r.height / 2);
      const firstCenter = centers[0]!;
      const lastCenter = centers[centers.length - 1]!;
      const span = lastCenter - firstCenter;
      if (span <= 0) return;

      const triggerY = window.innerHeight * 0.54;
      const rawProgress = (triggerY - firstCenter) / span;
      const clampedPct = Math.max(0, Math.min(100, rawProgress * 100));

      setIsScrollDriven(true);
      setRailPct(clampedPct);

      const mid01 = centers[0]! + (centers[1]! - centers[0]!) * 0.55;
      const mid12 = centers[1]! + (centers[2]! - centers[1]!) * 0.55;
      const doneThreshold = rects[2]!.top + rects[2]!.height * 0.72;

      let nextStep = 0;
      let nextCompleted = false;

      if (triggerY >= doneThreshold) {
        nextStep = 2;
        nextCompleted = true;
      } else if (triggerY >= mid12) {
        nextStep = 2;
      } else if (triggerY >= mid01) {
        nextStep = 1;
      } else {
        nextStep = 0;
      }

      setAllCompleted(nextCompleted);
      if (nextStep !== activeStepRef.current) {
        activeStepRef.current = nextStep;
        setActiveStep(nextStep);
        syncPhoneToStep(nextStep);
      }
    };

    const onScrollOrResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateFromScroll);
    };

    updateFromScroll();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeStepRef, syncPhoneToStep]);

  return (
    <section className="ritual-section">
      <div className="pub-container">
        <div className="ritual-grid">
          <div className="phone-stage">
            <div
              className="phone-frame"
              aria-label="Live Arrival Ritual phone preview"
            >
              <div className="phone-screen">
                <div className="phone-notch-row">
                  <span>9:41</span>
                  <span className="phone-pill-notch" aria-hidden="true" />
                  <span>5G</span>
                </div>
                <div
                  ref={phoneReelRef}
                  id="phoneReel"
                  className="phone-reel"
                  aria-label="Scrollable arrival pass stages"
                >
                  {RITUAL_STEPS.map((st, idx) => (
                    <article
                      key={st.num}
                      className="phone-slide"
                      data-phone-slide={idx}
                    >
                      <div className="phone-slide-media">
                        <Image
                          src={st.image}
                          alt={st.badge}
                          fill
                          sizes="320px"
                        />
                        <span className="phone-media-badge">{st.badge}</span>
                      </div>
                      <div className="phone-slide-body">
                        <div>
                          <div
                            style={{
                              fontSize: "10px",
                              fontWeight: 600,
                              letterSpacing: "0.12em",
                              textTransform: "uppercase",
                              color: "var(--mt-rose-ink)",
                            }}
                          >
                            MovieTelle IT Park
                          </div>
                          <div
                            style={{
                              marginTop: "2px",
                              fontFamily: "var(--font-heading)",
                              fontSize: "19px",
                              fontWeight: 500,
                            }}
                          >
                            Cinema Suite · Unit 4B
                          </div>
                          <div
                            style={{
                              marginTop: "2px",
                              fontSize: "11.5px",
                              color: "var(--mt-muted)",
                            }}
                          >
                            Dec 23 – Dec 25 · 2 Guests
                          </div>
                        </div>

                        <div className="phone-pass-card">
                          {idx === 0 ? (
                            <>
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  fontSize: "11.5px",
                                  color: "var(--mt-muted)",
                                }}
                              >
                                <span>Payment status</span>
                                <strong style={{ color: "var(--mt-success)" }}>
                                  30% Deposit Paid
                                </strong>
                              </div>
                              <div
                                style={{
                                  marginTop: "8px",
                                  paddingTop: "8px",
                                  borderTop: "1px solid var(--mt-line)",
                                  display: "flex",
                                  justifyContent: "space-between",
                                  fontSize: "11.5px",
                                }}
                              >
                                <span style={{ color: "var(--mt-muted)" }}>
                                  Balance due at check-in
                                </span>
                                <strong>₱3,990</strong>
                              </div>
                              <p
                                style={{
                                  margin: "10px 0 0",
                                  fontSize: "11.5px",
                                  lineHeight: 1.5,
                                  color: "var(--mt-muted)",
                                }}
                              >
                                Your guest portal link is active. Complete
                                pre-arrival registration any time before 2:00
                                PM.
                              </p>
                            </>
                          ) : idx === 1 ? (
                            <>
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  fontSize: "11.5px",
                                  color: "var(--mt-muted)",
                                }}
                              >
                                <span>Guest ID</span>
                                <strong style={{ color: "var(--mt-success)" }}>
                                  Verified ✓
                                </strong>
                              </div>
                              <div
                                style={{
                                  marginTop: "8px",
                                  paddingTop: "8px",
                                  borderTop: "1px solid var(--mt-line)",
                                  display: "flex",
                                  justifyContent: "space-between",
                                  fontSize: "11.5px",
                                }}
                              >
                                <span style={{ color: "var(--mt-muted)" }}>
                                  Arrival window
                                </span>
                                <strong>11:30 PM (Late)</strong>
                              </div>
                              <p
                                style={{
                                  margin: "10px 0 0",
                                  fontSize: "11.5px",
                                  lineHeight: 1.5,
                                  color: "var(--mt-muted)",
                                }}
                              >
                                Synced with MovieTelle IT Park staff desk.
                                Housekeeping cleared Unit 4B.
                              </p>
                            </>
                          ) : (
                            <>
                              <div
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  letterSpacing: "0.1em",
                                  textTransform: "uppercase",
                                  color: "var(--mt-rose-ink)",
                                }}
                              >
                                Smart-lock door code
                              </div>
                              <div className="phone-pin-box">
                                <span className="phone-pin-digits">4829#</span>
                                <span
                                  style={{
                                    fontSize: "10.5px",
                                    color: "var(--mt-rose)",
                                  }}
                                >
                                  Active
                                </span>
                              </div>
                              <p
                                style={{
                                  margin: "10px 0 0",
                                  fontSize: "11.5px",
                                  lineHeight: 1.5,
                                  color: "var(--mt-muted)",
                                }}
                              >
                                Valid until Dec 25, 12:00 PM. Property manager:
                                +63 32 410 8821.
                              </p>
                            </>
                          )}
                        </div>

                        <div style={{ marginTop: "auto", paddingTop: "4px" }}>
                          <Link
                            href="/check-in"
                            className="btn-primary"
                            style={{ width: "100%", fontSize: "12px" }}
                          >
                            Open guest check-in
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div>
            <p className="section-kicker">The arrival ritual</p>
            <h2 className="section-h2">
              From confirmation to door code—in three quiet steps.
            </h2>
            <p className="section-lead">
              Scroll the pass on the left—or tap any step—from confirmation to
              door PIN.
            </p>

            <div ref={stepsRef} id="ritualSteps" className="ritual-steps">
              <div className="ritual-rail-track" aria-hidden="true">
                <div
                  id="ritualRailFill"
                  className="ritual-rail-fill"
                  style={{
                    height: `${railPct}%`,
                    transition: isScrollDriven
                      ? "height 90ms linear"
                      : undefined,
                  }}
                />
              </div>

              {RITUAL_STEPS.map((step, idx) => {
                const isCompleted =
                  allCompleted && idx === RITUAL_STEPS.length - 1;
                const isActive = !allCompleted && idx === activeStep;
                const isPassed = idx <= activeStep;
                return (
                  <button
                    key={step.num}
                    type="button"
                    data-ritual={idx}
                    className={cn(
                      "ritual-step-btn",
                      isActive && "is-active",
                      isPassed && "is-passed",
                      isCompleted && "is-completed",
                    )}
                    onClick={() => scrollPhoneToStep(idx)}
                  >
                    <span className="ritual-node-dot" aria-hidden="true" />
                    <span className="ritual-step-head">
                      <span className="ritual-num">{step.num}</span>
                      <span className="ritual-step-title">{step.title}</span>
                    </span>
                    <p className="ritual-step-desc">{step.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
