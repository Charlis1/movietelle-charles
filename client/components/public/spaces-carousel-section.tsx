"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppData } from "@/components/providers/app-data-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";

function safeLocalImagePath(candidate: string | undefined): string | null {
  if (!candidate) return null;
  const trimmed = candidate.trim();
  return /^(\/(?!\/)|https?:\/\/)/i.test(trimmed) ? trimmed : null;
}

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

export function SpacesCarouselSection() {
  const { data, ready } = useAppData();
  const [activeIndex, setActiveIndex] = useState(0);
  const reelRef = useRef<HTMLDivElement>(null);

  const spaces = useMemo<SpaceItem[]>(() => {
    const items: SpaceItem[] = [];
    for (
      let idx = 0;
      idx < data.roomTypes.length && items.length < 4;
      idx += 1
    ) {
      const rt = data.roomTypes[idx];
      const prop = data.properties.find((p) => p.id === rt.propertyId);
      const image =
        safeLocalImagePath(rt.photos[0]) ?? safeLocalImagePath(prop?.photos[0]);
      if (!image) {
        continue;
      }
      const cityShort = prop?.city?.split("·")[0]?.trim() || "Cebu";
      items.push({
        id: rt.id,
        title: rt.name,
        heading: `${rt.name} · ${cityShort}`,
        propertyName: prop ? prop.name : "MovieTelle",
        city: prop?.city || "Cebu",
        rateLabel: `From ${formatCurrency(rt.baseRate)} / hour`,
        slideRateLabel: `${formatCurrency(rt.baseRate)} / hour`,
        description:
          rt.description ||
          "Thoughtfully prepared suite with self check-in and direct booking.",
        specs: [
          `Up to ${rt.capacity} Guests`,
          rt.bedConfiguration || "Queen Bed",
          "Self Check-in",
        ],
        image,
        href: `/book/${rt.id}`,
      });
    }
    return items;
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

  if (!ready) {
    return (
      <section id="spaces" className="vertical-spaces-section" aria-busy="true">
        <div className="pub-container">
          <div className="vertical-spaces-grid">
            <div className="spaces-dossier">
              <p className="section-kicker">Inside the spaces</p>
              <h2 className="dossier-heading">
                <Skeleton>Oceanfront Plunge Pool Villa · Cebu</Skeleton>
              </h2>
              <div className="dossier-meta-line">
                <Skeleton>MovieTelle</Skeleton>
                <span>·</span>
                <Skeleton>From ₱2,400 / hour</Skeleton>
              </div>
              <p className="dossier-desc">
                <Skeleton className="block">
                  Thoughtfully prepared suite with self check-in and direct
                  booking.
                </Skeleton>
              </p>
            </div>
            <Skeleton className="h-[440px] w-full rounded-card" />
          </div>
        </div>
      </section>
    );
  }

  const active = spaces[activeIndex] ?? spaces[0];
  if (!active) return null;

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
                  unoptimized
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
