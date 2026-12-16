"use client";

import { useEffect, useRef } from "react";

/**
 * Lightweight, scroll-reactive atmospheric canvas backdrop in the
 * MOVIETELLE Blush Atelier palette (Rose Clay -> Dusty Rose -> Warm Cream).
 * Pauses when offscreen and respects prefers-reduced-motion.
 */
export function HeroAtmosphereCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let rafId = 0;
    let isVisible = true;
    let width = 0;
    let height = 0;
    let scrollProgress = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onScroll = () => {
      const maxScroll = Math.max(1, height * 0.9);
      scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    const draw = (timeMs: number) => {
      const t = timeMs * 0.00035;
      const shiftY = scrollProgress * height * 0.14;

      // Base vertical Blush Atelier atmospheric gradient
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, "#9E7272"); // Deep Rose Clay zenith
      bg.addColorStop(0.28, "#C49190"); // Dusty Rose upper sky
      bg.addColorStop(0.58, "#DFBEBB"); // Warm Blush mid-glow
      bg.addColorStop(0.84, "#F2E5E1"); // Soft Cream mist
      bg.addColorStop(1, "#FAF7F2"); // Warm Cream canvas blend
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Soft drifting radial light veils (scroll-linked + gentle organic motion)
      const orbs = [
        {
          x: width * (0.22 + Math.sin(t * 0.9) * 0.06),
          y: height * (0.18 + Math.cos(t * 0.7) * 0.04) - shiftY * 0.6,
          r: Math.max(width, height) * 0.48,
          color: "rgba(250, 247, 242, 0.24)",
        },
        {
          x: width * (0.78 + Math.cos(t * 0.8) * 0.06),
          y: height * (0.26 + Math.sin(t * 0.6) * 0.05) - shiftY * 0.4,
          r: Math.max(width, height) * 0.44,
          color: "rgba(184, 142, 141, 0.32)",
        },
        {
          x: width * (0.5 + Math.sin(t * 0.5) * 0.08),
          y: height * (0.52 + Math.cos(t * 0.65) * 0.04) - shiftY * 0.25,
          r: Math.max(width, height) * 0.52,
          color: "rgba(255, 255, 255, 0.28)",
        },
      ];

      for (const orb of orbs) {
        const grad = ctx.createRadialGradient(
          orb.x,
          orb.y,
          0,
          orb.x,
          orb.y,
          orb.r,
        );
        grad.addColorStop(0, orb.color);
        grad.addColorStop(1, "rgba(250, 247, 242, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      if (!prefersReducedMotion && isVisible) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    onScroll();
    draw(0);

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = Boolean(entry?.isIntersecting);
        if (isVisible && !prefersReducedMotion) {
          window.cancelAnimationFrame(rafId);
          rafId = window.requestAnimationFrame(draw);
        }
      },
      { threshold: 0.01 },
    );
    observer.observe(canvas);

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
