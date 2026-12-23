"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppData } from "@/components/providers/app-data-provider";
import { cn } from "@/lib/cn";

interface SpaceItem {
  id: string;
  title: string;
  heading: string;
  propertyName: string;
  city: string;
  rateLabel: string;
  slideRateLabel: string;
  description: string;
  specs: string[];
  image: string;
  href: string;
}

const FALLBACK_SPACES: SpaceItem[] = [
  {
    id: "cinema-suite",
    title: "Cinema Suite",
    heading: "Cinema Suite · IT Park",
    propertyName: "MovieTelle IT Park",
    city: "Cebu IT Park",
    rateLabel: "From ₱2,850 / night",
    slideRateLabel: "₱2,850 / night",
    description:
      "A blackout-curtained projection suite built for late arrivals and quiet movie nights, with self check-in access ready on arrival.",
    specs: ["2–3 Guests", '120" Cinema Screen', "Self Check-in"],
    image: "/images/movietelle/it-park-cinema-suite.jpg",
    href: "/search",
  },
  {
    id: "express-studio",
    title: "Express Studio",
    heading: "Express Studio · IT Park",
    propertyName: "MovieTelle IT Park",
    city: "Cebu IT Park",
    rateLabel: "From ₱2,150 / night",
    slideRateLabel: "₱2,150 / night",
    description:
      "Calm, acoustic-treated studio with high-speed fiber Wi-Fi, crisp linens, and contactless keypad access.",
    specs: ["2 Guests", "Fiber Wi-Fi", "Keyless Entry"],
    image: "/images/movietelle/it-park-express-studio.jpg",
    href: "/search",
  },
  {
    id: "bunk-loft",
    title: "Bunk Loft",
    heading: "Bunk Loft · Lapu-Lapu",
    propertyName: "MovieTelle Lapu-Lapu",
    city: "Mactan",
    rateLabel: "From ₱3,200 / night",
    slideRateLabel: "₱3,200 / night",
    description:
      "Designed for small groups and friends traveling together, minutes from Mactan dining and the airport.",
    specs: ["4 Guests", "Group Layout", "24/7 Access"],
    image: "/images/movietelle/lapu-lapu-bunk-loft.jpg",
    href: "/search",
  },
  {
    id: "cozy-studio",
    title: "Cozy Studio",
    heading: "Cozy Studio · Mactan",
    propertyName: "MovieTelle Lapu-Lapu",
    city: "Mactan",
    rateLabel: "From ₱2,450 / night",
    slideRateLabel: "₱2,450 / night",
    description:
      "Warm stone tones, soft evening lighting, and a private soaking bath for restful overnight stays.",
    specs: ["2 Guests", "Private Bath", "Self Check-in"],
    image: "/images/movietelle/lapu-lapu-cozy-studio.jpg",
    href: "/search",
  },
];

const TRACKED_IMAGES = [
  "/images/movietelle/it-park-cinema-suite.jpg",
  "/images/movietelle/suite-bedroom.jpg",
  "/images/movietelle/lapu-lapu-bunk-loft.jpg",
  "/images/movietelle/studio-room.jpg",
];

export function SpacesCarouselSection() {
  const { data } = useAppData();
  const [activeIndex, setActiveIndex] = useState(0);
  const reelRef = useRef<HTMLDivElement>(null);

  const spaces = useMemo<SpaceItem[]>(() => {
    if (!data.roomTypes.length) return FALLBACK_SPACES;
    return data.roomTypes.slice(0, 4).map((rt, idx) => {
      const prop = data.properties.find((p) => p.id === rt.propertyId);
      const cityShort = prop?.city?.split("·")[0]?.trim() || "Cebu";
      return {
        id: rt.id,
        title: rt.name,
        heading: `${rt.name} · ${cityShort}`,
        propertyName: prop ? prop.name : "MovieTelle",
        city: prop?.city || "Cebu",
        rateLabel: `From ₱${rt.baseRate.toLocaleString()} / night`,
        slideRateLabel: `₱${rt.baseRate.toLocaleString()} / night`,
        description:
          rt.description ||
          "Thoughtfully prepared suite with contactless smart-lock check-in and transparent direct booking.",
        specs: [
          `Up to ${rt.capacity} Guests`,
          rt.bedConfiguration || "Queen Bed",
          "Self Check-in",
        ],
        image: TRACKED_IMAGES[idx % TRACKED_IMAGES.length],
        href: `/book/${rt.id}`,
      };
    });
  }, [data.properties, data.roomTypes]);

  useEffect(() => {
    const reel = reelRef.current;
    if (
      !reel ||
      !spaces.length ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        let best: IntersectionObserverEntry | null = null;
        for (const entry of entries) {
          if (
            entry.isIntersecting &&
            (!best || entry.intersectionRatio > best.intersectionRatio)
          ) {
            best = entry;
          }
        }
        if (best) {
          const idx = Number((best.target as HTMLElement).dataset.idx);
          if (!Number.isNaN(idx)) setActiveIndex(idx);
        }
      },
      { root: reel, threshold: [0.45, 0.65, 0.85] },
    );

    const children = Array.from(reel.children);
    children.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [spaces]);

  function scrollToSlide(idx: number) {
    const reel = reelRef.current;
    const target = reel?.children[idx] as HTMLElement | undefined;
    if (reel && target) {
      reel.scrollTo({ top: target.offsetTop - 6, behavior: "smooth" });
    }
    setActiveIndex(idx);
  }

  const active = spaces[activeIndex] ?? spaces[0];

  return (
    <section id="spaces" className="vertical-spaces-section">
      <div className="pub-container">
        <div className="vertical-spaces-grid">
          <div className="spaces-dossier">
            <p className="section-kicker">Inside the spaces</p>
            <h2 id="dossierTitle" className="dossier-heading">
              {active.heading}
            </h2>
            <div id="dossierMeta" className="dossier-meta-line">
              <span>{active.propertyName}</span>
              <span>·</span>
              <span>{active.rateLabel}</span>
            </div>
            <p id="dossierDesc" className="dossier-desc">
              {active.description}
            </p>
            <div id="dossierSpecs" className="dossier-specs">
              {active.specs.map((spec) => (
                <span key={spec} className="spec-chip">
                  {spec}
                </span>
              ))}
            </div>

            <div className="dossier-controls">
              <div
                id="reelDots"
                className="reel-index-list"
                aria-label="Select space"
              >
                {spaces.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    className={cn(
                      "reel-dot",
                      idx === activeIndex && "is-active",
                    )}
                    aria-label={`Jump to ${item.title}`}
                    onClick={() => scrollToSlide(idx)}
                  >
                    {String(idx + 1).padStart(2, "0")}
                  </button>
                ))}
              </div>
              <Link href={active.href} className="dossier-cta">
                <span>Check availability</span>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </Link>
            </div>

            <div className="scroll-hint">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 5v14" />
                <path d="m19 12-7 7-7-7" />
              </svg>
              <span>
                Scroll the photos on the right or click any index to jump
              </span>
            </div>
          </div>

          <div
            ref={reelRef}
            id="verticalReel"
            className="vertical-reel"
            aria-label="Spaces vertical photo reel"
          >
            {spaces.map((space, idx) => (
              <article
                key={space.id}
                data-idx={idx}
                className={cn("reel-slide", idx === activeIndex && "is-active")}
              >
                <Image
                  src={space.image}
                  alt={space.title}
                  fill
                  sizes="(max-width: 1024px) 100vw, 600px"
                />
                <div className="reel-slide-scrim" />
                <div className="reel-slide-caption">
                  <div>
                    <p className="reel-slide-name">{space.title}</p>
                    <p className="reel-slide-loc">
                      {space.propertyName} · {space.city}
                    </p>
                  </div>
                  <span className="reel-slide-rate">
                    {space.slideRateLabel}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
