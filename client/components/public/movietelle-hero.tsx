"use client";

import {
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Search,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { HeroAtmosphereCanvas } from "./hero-atmosphere-canvas";
import type { HeroLocation } from "./schedule-drawer-modal";

const LazyScheduleDrawerModal = dynamic(
  () => import("./schedule-drawer-modal").then((m) => m.ScheduleDrawerModal),
  { ssr: false },
);

function LazyRoomCardImage({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-white/10"
        />
      ) : null}
      <Image
        src={src}
        alt={alt}
        fill
        loading="lazy"
        quality={75}
        sizes="(max-width: 768px) 160px, 150px"
        onLoad={() => setLoaded(true)}
        className={`object-cover transition-all duration-500 ease-out group-hover:scale-105 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </>
  );
}

type CategoryId = "all" | "suites" | "studios" | "bunk" | "spaces";

interface ShowcaseCard {
  id: string;
  title: string;
  tag: string;
  category: Exclude<CategoryId, "all">;
  image: string;
  href: string;
}

const LOCATIONS: HeroLocation[] = [
  {
    id: "maribago",
    name: "Maribago, Mactan",
    city: "Mactan, Cebu",
    availableToday: 4,
    rooms: [
      {
        id: "main-suite",
        name: "Main Suite",
        hourlyRate: 350,
        bookedHours: [12, 13, 18],
        images: [
          {
            src: "/images/movietelle/suite-bedroom.jpg",
            caption: "Main Suite · Netflix Smart TV & LED Platform Bed",
          },
          {
            src: "/images/movietelle/bathroom-bathtub.jpg",
            caption: "Private Soaking Bathtub & Backlit Niches",
          },
          {
            src: "/images/movietelle/exterior.jpg",
            caption: "Movietelle Maribago Facade",
          },
        ],
      },
      {
        id: "boutique-studio",
        name: "Boutique Studio",
        hourlyRate: 250,
        bookedHours: [14, 15],
        images: [
          {
            src: "/images/movietelle/studio-room.jpg",
            caption: "Boutique Studio · Double Bed & Crisp Linens",
          },
          {
            src: "/images/movietelle/lobby-lounge.jpg",
            caption: "Semi-Outdoor Rattan Reception Lounge",
          },
          {
            src: "/images/movietelle/exterior.jpg",
            caption: "Movietelle Maribago Entrance",
          },
        ],
      },
      {
        id: "twin-bunk",
        name: "Twin Bunk Room",
        hourlyRate: 220,
        bookedHours: [10, 11, 19],
        images: [
          {
            src: "/images/movietelle/twin-bunk-room.jpg",
            caption: "Twin Bunk Room · Smart Lock & Karaoke Speaker",
          },
          {
            src: "/images/movietelle/lobby-lounge.jpg",
            caption: "Reception Lounge",
          },
          {
            src: "/images/movietelle/exterior.jpg",
            caption: "Movietelle Maribago",
          },
        ],
      },
    ],
  },
  {
    id: "it-park",
    name: "IT Park, Cebu",
    city: "Cebu City",
    availableToday: 3,
    rooms: [
      {
        id: "city-suite",
        name: "Cinema Suite",
        hourlyRate: 380,
        bookedHours: [11, 12, 16, 17],
        images: [
          {
            src: "/images/movietelle/it-park-cinema-suite.jpg",
            caption: "Cinema Suite · Skyline View & 4K Smart TV",
          },
          {
            src: "/images/movietelle/bathroom-bathtub.jpg",
            caption: "Spa-Style Soaking Bath",
          },
          {
            src: "/images/movietelle/it-park-express-studio.jpg",
            caption: "Adjacent Express Studio",
          },
        ],
      },
      {
        id: "city-studio",
        name: "Express Studio",
        hourlyRate: 270,
        bookedHours: [13, 14],
        images: [
          {
            src: "/images/movietelle/it-park-express-studio.jpg",
            caption: "Express Studio · Oak Work Desk & Golden Light",
          },
          {
            src: "/images/movietelle/it-park-cinema-suite.jpg",
            caption: "Cinema Suite Lounge",
          },
          {
            src: "/images/movietelle/lobby-lounge.jpg",
            caption: "Self Check-In Lounge",
          },
        ],
      },
    ],
  },
  {
    id: "lapu-lapu",
    name: "Lapu-Lapu Center",
    city: "Lapu-Lapu, Cebu",
    availableToday: 2,
    rooms: [
      {
        id: "bunk-loft",
        name: "Group Bunk Loft",
        hourlyRate: 210,
        bookedHours: [15, 16, 17],
        images: [
          {
            src: "/images/movietelle/lapu-lapu-bunk-loft.jpg",
            caption: "Group Bunk Loft · Matte-Black & Oak Alcoves",
          },
          {
            src: "/images/movietelle/lapu-lapu-cozy-studio.jpg",
            caption: "Cozy Coastal Studio",
          },
          {
            src: "/images/movietelle/lobby-lounge.jpg",
            caption: "Lounge & Self Check-In",
          },
        ],
      },
      {
        id: "cozy-studio",
        name: "Cozy Studio",
        hourlyRate: 240,
        bookedHours: [10, 11],
        images: [
          {
            src: "/images/movietelle/lapu-lapu-cozy-studio.jpg",
            caption: "Cozy Studio · Rattan Pendant & Morning Light",
          },
          {
            src: "/images/movietelle/lapu-lapu-bunk-loft.jpg",
            caption: "Group Bunk Loft",
          },
          {
            src: "/images/movietelle/bathroom-bathtub.jpg",
            caption: "Private Soaking Bath",
          },
        ],
      },
    ],
  },
];

const SPACE_CARDS: ShowcaseCard[] = [
  {
    id: "exterior",
    title: "Movietelle Mactan",
    tag: "Maribago · Cebu",
    category: "spaces",
    image: "/images/movietelle/exterior.jpg",
    href: "/properties",
  },
  {
    id: "lounge",
    title: "Reception Lounge",
    tag: "Rattan · Self Check-In",
    category: "spaces",
    image: "/images/movietelle/lobby-lounge.jpg",
    href: "/properties",
  },
];

const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "suites", label: "Suites" },
  { id: "studios", label: "Studios" },
  { id: "bunk", label: "Bunk Rooms" },
  { id: "spaces", label: "Spaces" },
];

export function MovietelleHero() {
  const [selectedLocationId, setSelectedLocationId] = useState(LOCATIONS[0].id);
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleMounted, setScheduleMounted] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryId>("all");
  const [query, setQuery] = useState("");
  const carouselRef = useRef<HTMLDivElement>(null);

  const activeLocation =
    LOCATIONS.find((l) => l.id === selectedLocationId) ?? LOCATIONS[0];

  const locationCards = useMemo<ShowcaseCard[]>(() => {
    const roomCards: ShowcaseCard[] = activeLocation.rooms.map((r) => ({
      id: `${activeLocation.id}-${r.id}`,
      title: r.name,
      tag: `₱${r.hourlyRate}/hr · ${activeLocation.city}`,
      category: r.name.toLowerCase().includes("suite")
        ? "suites"
        : r.name.toLowerCase().includes("bunk")
          ? "bunk"
          : "studios",
      image: r.images[0]?.src ?? "/images/movietelle/suite-bedroom.jpg",
      href: `/book/${r.id}`,
    }));
    const baseCards = [...roomCards, ...SPACE_CARDS];
    // Temporary 20-image test set for horizontal scroll testing
    const extraCards: ShowcaseCard[] = Array.from(
      { length: Math.max(0, 20 - baseCards.length) },
      (_, idx) => {
        const template = baseCards[idx % baseCards.length];
        return {
          ...template,
          id: `${template.id}-test-${idx + 1}`,
          title: `${template.title} #${idx + 1}`,
        };
      },
    );
    return [...baseCards, ...extraCards];
  }, [activeLocation]);

  const search = query.trim().toLowerCase();
  const matches = locationCards.filter(
    (card) =>
      !search ||
      card.title.toLowerCase().includes(search) ||
      card.tag.toLowerCase().includes(search),
  );
  const cardsFor = (category: CategoryId) =>
    category === "all"
      ? matches
      : matches.filter((card) => card.category === category);
  const filteredCards = cardsFor(activeCategory);

  return (
    <section className="bg-[#E5C9C6] px-3 py-3 sm:px-4 sm:py-4">
      {/* Full-viewport floating hero card (gutter matches sky tone — no light rim) */}
      <div className="relative mx-auto flex min-h-[calc(100svh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full flex-col justify-between overflow-hidden rounded-[22px] bg-[#E5C9C6] pt-20 shadow-[0_24px_80px_rgb(28_23_23/0.12)] [transform:translateZ(0)] sm:min-h-[calc(100svh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:rounded-[30px] sm:pt-28">
        {/* Backdrop: oversized fill image so the clip has no hairline rim */}
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-px overflow-hidden rounded-[inherit]"
        >
          <div className="absolute top-1/2 left-1/2 h-[106%] w-[106%] max-w-none -translate-x-1/2 -translate-y-1/2">
            <Image
              src="/images/movietelle/blush-horizon-backdrop.jpg"
              alt=""
              fill
              sizes="100vw"
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="object-cover object-bottom"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-b from-[#B88E8D]/30 via-transparent to-transparent" />
        </div>
        <div className="pointer-events-none absolute inset-0 opacity-30">
          <HeroAtmosphereCanvas />
        </div>

        {/* Center Hero Copy & Inline Expanding Location Picker */}
        <div className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-5 text-center sm:px-8 sm:py-8">
          {/* Liquid-Glass Overlay Location Picker (fixed 18px radius = pill when closed, clean card when open) */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.65,
              delay: 0.12,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-20 h-9 w-[264px]"
          >
            <motion.div
              animate={{
                backgroundColor: locationMenuOpen
                  ? "rgba(255, 255, 255, 0.58)"
                  : "rgba(255, 255, 255, 0.32)",
                boxShadow: locationMenuOpen
                  ? "0 18px 44px rgba(28, 23, 23, 0.14)"
                  : "0 4px 16px rgba(28, 23, 23, 0.06)",
              }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-x-0 top-0 overflow-hidden rounded-[18px] backdrop-blur-xl will-change-[height,background-color]"
            >
              <button
                type="button"
                onClick={() => setLocationMenuOpen((prev) => !prev)}
                aria-expanded={locationMenuOpen}
                className="flex h-9 w-full items-center justify-between gap-2 px-3.5 text-[12.5px] font-medium text-[#1C1717]"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <MapPin
                    className="size-3.5 shrink-0 text-[#1C1717]/75"
                    aria-hidden
                  />
                  <span className="truncate">{activeLocation.name}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] text-[#1C1717]/60">
                  <span>{activeLocation.availableToday} open 24/7</span>
                  <motion.span
                    animate={{ rotate: locationMenuOpen ? 90 : 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-flex"
                  >
                    <ChevronRight
                      className="size-3.5 text-[#1C1717]/70"
                      aria-hidden
                    />
                  </motion.span>
                </span>
              </button>

              <AnimatePresence initial={false}>
                {locationMenuOpen ? (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="border-t border-[#1C1717]/10 p-1.5 text-left">
                      {LOCATIONS.map((loc) => {
                        const isSelected = loc.id === activeLocation.id;
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => {
                              setSelectedLocationId(loc.id);
                              if (!isSelected) setActiveCategory("all");
                              setLocationMenuOpen(false);
                            }}
                            className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-[12.5px] transition-colors ${
                              isSelected
                                ? "bg-[#1C1717]/10 font-semibold text-[#1C1717]"
                                : "text-[#1C1717]/80 hover:bg-[#1C1717]/6 hover:text-[#1C1717]"
                            }`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <MapPin
                                className="size-3.5 text-[#9E7272]"
                                aria-hidden
                              />
                              {loc.name}
                            </span>
                            <span className="text-[11px] font-medium text-[#6E6260]">
                              {loc.availableToday} open 24/7
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </motion.div>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.7,
              delay: 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="mt-4 max-w-3xl text-balance text-[#1C1717] sm:mt-5"
          >
            <span className="block font-sans text-[44px] leading-[1.05] font-bold tracking-[-0.04em] sm:text-6xl lg:text-[68px] lg:leading-[1.04]">
              Book direct.
            </span>
            <span className="mt-0.5 block font-heading text-[44px] leading-[1.07] font-medium italic tracking-[-0.02em] text-[#5C1A26] sm:mt-1 sm:text-6xl lg:text-[68px] lg:leading-[1.06]">
              Check in anytime.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.7,
              delay: 0.36,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="mt-4 max-w-[36ch] text-[16px] leading-relaxed text-[#1C1717]/80 sm:mt-4 sm:max-w-md sm:text-[16px]"
          >
            Boutique suites with instant online registration and smart-lock
            access.
          </motion.p>
        </div>

        {/* Bottom Translucent Glass Frame + Attached Dark Notch Shelf */}
        <motion.div
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.48, ease: [0.22, 1, 0.36, 1] }}
          className="relative mx-auto w-full max-w-[920px] px-0 sm:px-6"
        >
          <div className="relative overflow-hidden rounded-t-[22px] sm:rounded-t-[26px]">
            <div className="mx-auto w-full bg-[#1C1717] p-3 text-left text-[#FAF7F2] shadow-[0_20px_50px_rgb(28_23_23/0.35)] sm:max-w-[740px] sm:rounded-[20px] sm:bg-[#1C1717]/95 sm:p-3.5">
              {/* Shelf Search Bar + Schedule Modal Trigger */}
              <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-2.5 sm:gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs text-[#FAF7F2]/60 sm:gap-2">
                  <Search className="size-4 shrink-0 sm:size-3.5" aria-hidden />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search rooms..."
                    aria-label="Search Movietelle rooms"
                    className="w-full min-w-0 bg-transparent py-1 text-[15px] text-[#FAF7F2] placeholder:text-[#FAF7F2]/50 focus:outline-none sm:py-0 sm:text-[12.5px]"
                  />
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onPointerEnter={() =>
                      void import("./schedule-drawer-modal")
                    }
                    onFocus={() => void import("./schedule-drawer-modal")}
                    onClick={() => {
                      setScheduleMounted(true);
                      setScheduleOpen(true);
                    }}
                    aria-label={`Open room schedule for ${activeLocation.name}, open 24/7`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D2A09F] px-4 text-[12.5px] font-semibold text-[#1C1717] transition-colors hover:bg-[#e0b2b1] sm:h-7 sm:px-3 sm:text-[11.5px]"
                  >
                    <Calendar className="size-3.5" aria-hidden />
                    <span>Check Today</span>
                  </button>
                  <Link
                    href="/search"
                    aria-label="Browse all rooms"
                    className="group inline-flex h-8 items-center justify-center rounded-full bg-white/10 px-2 text-[11.5px] font-medium text-[#FAF7F2]/80 transition-all duration-200 hover:bg-white/20 hover:px-3 hover:text-white focus-visible:px-3 sm:h-7"
                  >
                    <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                    <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 group-hover:ml-1 group-hover:max-w-[72px] group-hover:opacity-100 group-focus-visible:ml-1 group-focus-visible:max-w-[72px] group-focus-visible:opacity-100">
                      All rooms
                    </span>
                  </Link>
                </div>
              </div>

              {/* Category Filter Pills + Carousel Controls */}
              <div className="mt-2.5 flex items-center justify-between gap-2 sm:mt-3">
                <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin sm:pb-0">
                  {CATEGORIES.map((cat) => {
                    const isActive = activeCategory === cat.id;
                    const count = cardsFor(cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={isActive}
                        disabled={cat.id !== "all" && !isActive && count === 0}
                        onClick={() => setActiveCategory(cat.id)}
                        className={
                          isActive
                            ? "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FAF7F2] px-3 py-1.5 text-[11.5px] font-semibold text-[#1C1717] transition-colors sm:py-1"
                            : "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/8 px-3 py-1.5 text-[11.5px] font-medium text-[#FAF7F2]/75 transition-colors enabled:hover:bg-white/15 enabled:hover:text-white disabled:opacity-50 sm:py-1"
                        }
                      >
                        <span>{cat.label}</span>
                        <span
                          className={
                            isActive ? "text-[#6E6260]" : "text-[#FAF7F2]/45"
                          }
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="hidden shrink-0 items-center gap-1 sm:flex">
                  <button
                    type="button"
                    onClick={() =>
                      carouselRef.current?.scrollBy({
                        left: -260,
                        behavior: "smooth",
                      })
                    }
                    aria-label="Scroll rooms left"
                    className="inline-flex size-7 items-center justify-center rounded-full border border-white/12 bg-white/8 text-[#FAF7F2]/80 transition-colors hover:bg-white/15 hover:text-white"
                  >
                    <ChevronLeft className="size-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      carouselRef.current?.scrollBy({
                        left: 260,
                        behavior: "smooth",
                      })
                    }
                    aria-label="Scroll rooms right"
                    className="inline-flex size-7 items-center justify-center rounded-full border border-white/12 bg-white/8 text-[#FAF7F2]/80 transition-colors hover:bg-white/15 hover:text-white"
                  >
                    <ChevronRight className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>

              {/* Horizontal Swipe Carousel on Mobile -> 5-Column Grid on Desktop */}
              <div className="min-h-[124px] sm:min-h-[118px]">
                {filteredCards.length === 0 ? (
                  <div className="mt-3 flex items-center justify-between rounded-[12px] border border-white/10 bg-white/5 px-4 py-5 text-xs text-[#FAF7F2]/75">
                    <span>
                      {search
                        ? `No results for “${query.trim()}” with these filters.`
                        : "No results for this category at this location."}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setActiveCategory("all");
                      }}
                      className="rounded-full bg-[#FAF7F2] px-3 py-1 text-[11px] font-semibold text-[#1C1717] hover:bg-white"
                    >
                      Reset
                    </button>
                  </div>
                ) : (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${activeLocation.id}-${activeCategory}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.22 }}
                      ref={carouselRef}
                      className="mt-3 flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      {filteredCards.map((card) => (
                        <Link
                          key={card.id}
                          href={card.href}
                          className="group relative aspect-[4/3] w-[160px] shrink-0 snap-start overflow-hidden rounded-[12px] border border-white/10 bg-[#2A2323] md:w-[calc((100%-2.5rem)/5)]"
                        >
                          <div className="absolute inset-0">
                            <LazyRoomCardImage
                              src={card.image}
                              alt={card.title}
                            />
                          </div>
                          <span className="pointer-events-none absolute top-2 right-2 z-10 inline-flex items-center gap-0.5 rounded-full bg-[#1C1717]/75 px-2 py-0.5 text-[10px] font-medium text-[#FAF7F2] opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
                            View
                            <ArrowUpRight className="size-2.5" aria-hidden />
                          </span>
                          <div className="absolute inset-0 bg-gradient-to-t from-[#1C1717]/90 via-[#1C1717]/25 to-transparent" />
                          <div className="absolute inset-x-2 bottom-2">
                            <p className="truncate text-[11.5px] font-semibold text-[#FAF7F2]">
                              {card.title}
                            </p>
                            <p className="truncate text-[10px] text-[#FAF7F2]/75">
                              {card.tag}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </motion.div>
                  </AnimatePresence>
                )}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Lazy-Loaded Left & Right Slide-In Schedule & Frosted-Glass Carousel Panels */}
        {scheduleMounted ? (
          <LazyScheduleDrawerModal
            key={activeLocation.id}
            open={scheduleOpen}
            onClose={() => setScheduleOpen(false)}
            location={activeLocation}
          />
        ) : null}
      </div>
    </section>
  );
}
