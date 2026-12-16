"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Calendar,
  ChevronRight,
  MapPin,
  Search,
} from "lucide-react";
import { HeroAtmosphereCanvas } from "./hero-atmosphere-canvas";
import type { HeroLocation } from "./schedule-drawer-modal";

function ScheduleDrawerSkeleton() {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-end gap-3 p-3 sm:p-5 lg:flex-row lg:items-stretch lg:justify-between lg:pt-20">
      <div className="pointer-events-auto absolute inset-0 bg-[#1C1717]/25 backdrop-blur-[2px]" />
      <div className="relative z-10 w-full rounded-[24px] border border-white/60 bg-white/20 p-2.5 backdrop-blur-md lg:w-[460px]">
        <div className="flex h-[380px] flex-col justify-between rounded-[18px] bg-[#1C1717]/92 p-5 lg:h-full">
          <div className="space-y-3">
            <div className="h-3 w-36 animate-pulse rounded-full bg-white/15" />
            <div className="h-6 w-52 animate-pulse rounded-lg bg-white/15" />
            <div className="mt-4 flex gap-2">
              <div className="h-7 w-28 animate-pulse rounded-full bg-white/12" />
              <div className="h-7 w-28 animate-pulse rounded-full bg-white/10" />
            </div>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="h-9 animate-pulse rounded-xl bg-white/10"
                />
              ))}
            </div>
          </div>
          <div className="h-16 w-full animate-pulse rounded-2xl bg-white/10" />
        </div>
      </div>
      <div className="relative z-10 hidden w-[400px] flex-col rounded-[24px] border border-white/60 bg-white/20 p-3 backdrop-blur-md lg:flex">
        <div className="flex-1 animate-pulse rounded-[18px] bg-white/20" />
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <div className="aspect-[16/10] animate-pulse rounded-xl bg-white/20" />
          <div className="aspect-[16/10] animate-pulse rounded-xl bg-white/20" />
          <div className="aspect-[16/10] animate-pulse rounded-xl bg-white/20" />
        </div>
      </div>
    </div>
  );
}

const LazyScheduleDrawerModal = dynamic(
  () =>
    import("./schedule-drawer-modal").then((m) => m.ScheduleDrawerModal),
  {
    ssr: false,
    loading: () => <ScheduleDrawerSkeleton />,
  },
);

function LazyRoomCardImage({
  src,
  alt,
}: {
  src: string;
  alt: string;
}) {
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

const SHOWCASE_CARDS: ShowcaseCard[] = [
  {
    id: "suite",
    title: "Main Suite",
    tag: "Netflix TV · LED Bed",
    category: "suites",
    image: "/images/movietelle/suite-bedroom.jpg",
    href: "/search",
  },
  {
    id: "exterior",
    title: "Movietelle Mactan",
    tag: "Maribago · Cebu",
    category: "spaces",
    image: "/images/movietelle/exterior.jpg",
    href: "/properties",
  },
  {
    id: "studio",
    title: "Boutique Studio",
    tag: "Double Bed · AC",
    category: "studios",
    image: "/images/movietelle/studio-room.jpg",
    href: "/search",
  },
  {
    id: "bunk",
    title: "Twin Bunk Room",
    tag: "Smart Lock · Karaoke",
    category: "bunk",
    image: "/images/movietelle/twin-bunk-room.jpg",
    href: "/search",
  },
  {
    id: "bathroom",
    title: "Soaking Bath",
    tag: "Freestanding Tub",
    category: "suites",
    image: "/images/movietelle/bathroom-bathtub.jpg",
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

const CATEGORIES: { id: CategoryId; label: string; count: number }[] = [
  { id: "all", label: "All", count: SHOWCASE_CARDS.length },
  { id: "suites", label: "Suites", count: 2 },
  { id: "studios", label: "Studios", count: 1 },
  { id: "bunk", label: "Bunk Rooms", count: 1 },
  { id: "spaces", label: "Spaces", count: 2 },
];

export function MovietelleHero() {
  const [selectedLocationId, setSelectedLocationId] = useState(LOCATIONS[0].id);
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryId>("all");
  const [query, setQuery] = useState("");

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
      href: "/search",
    }));
    return [...roomCards, ...SHOWCASE_CARDS.filter((c) => c.category === "spaces")];
  }, [activeLocation]);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return locationCards.filter((card) => {
      const matchesCat =
        activeCategory === "all" || card.category === activeCategory;
      const matchesQuery =
        !q ||
        card.title.toLowerCase().includes(q) ||
        card.tag.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [locationCards, activeCategory, query]);

  return (
    <section className="bg-[#1C1717] px-1.5 pt-2 pb-2 sm:px-3 sm:pt-3 sm:pb-3">
      {/* Full-Viewport-Height Rounded Hero Card Connected to Top Notch */}
      <div className="relative mx-auto flex min-h-[calc(100svh-16px)] w-full max-w-[1600px] flex-col justify-between overflow-hidden rounded-[22px] pt-20 sm:min-h-[calc(100svh-24px)] sm:rounded-[30px] sm:pt-28">
        {/* Full-Section Background: Nano Banana 3 Blush Atelier Horizon + Subtle Animated Light Veils */}
        <div className="pointer-events-none absolute inset-0">
          <Image
            src="/images/movietelle/blush-horizon-backdrop.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-bottom"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#B88E8D]/30 via-transparent to-transparent" />
        </div>
        <div className="pointer-events-none absolute inset-0 opacity-35 mix-blend-soft-light">
          <HeroAtmosphereCanvas />
        </div>

        {/* Center Hero Copy & Inline Expanding Location Picker */}
        <div className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-6 text-center sm:px-8 sm:py-8">
          {/* Liquid-Glass Overlay Location Picker (fixed 18px radius = pill when closed, clean card when open) */}
          <div className="relative z-20 h-9 w-[264px]">
            <motion.div
              animate={{
                backgroundColor: locationMenuOpen
                  ? "rgba(255, 255, 255, 0.58)"
                  : "rgba(255, 255, 255, 0.32)",
                borderColor: locationMenuOpen
                  ? "rgba(255, 255, 255, 0.8)"
                  : "rgba(255, 255, 255, 0.55)",
                boxShadow: locationMenuOpen
                  ? "0 18px 44px rgba(28, 23, 23, 0.14)"
                  : "0 4px 16px rgba(28, 23, 23, 0.06)",
              }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-x-0 top-0 overflow-hidden rounded-[18px] border backdrop-blur-xl will-change-[height,background-color]"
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
                  <span>{activeLocation.availableToday} open</span>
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
                              {loc.availableToday} today
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </motion.div>
          </div>

          <h1 className="mt-4 max-w-3xl text-balance text-[#1C1717] sm:mt-5">
            <span className="block font-sans text-[38px] leading-[1.06] font-bold tracking-[-0.04em] sm:text-6xl lg:text-[68px] lg:leading-[1.04]">
              Book direct.
            </span>
            <span className="mt-0.5 block font-heading text-[38px] leading-[1.08] font-medium italic tracking-[-0.02em] sm:mt-1 sm:text-6xl lg:text-[68px] lg:leading-[1.06]">
              Check in anytime.
            </span>
          </h1>

          <p className="mt-3.5 max-w-[34ch] text-[14.5px] leading-relaxed text-[#1C1717]/80 sm:mt-4 sm:max-w-md sm:text-[16px]">
            Boutique suites with instant online registration and smart-lock
            access.
          </p>
        </div>

        {/* Bottom Translucent Glass Frame + Attached Dark Notch Shelf */}
        <div className="relative mx-auto w-full max-w-[920px] px-2.5 sm:px-6">
          <div className="relative overflow-hidden rounded-t-[22px] border-x border-t border-white/65 bg-white/15 pb-5 shadow-[0_24px_80px_rgb(28_23_23/0.14)] backdrop-blur-[2px] sm:rounded-t-[26px] sm:pb-14">
            <div className="mx-auto w-full max-w-[740px] rounded-b-[18px] border-x border-b border-white/10 bg-[#1C1717]/95 p-3 text-left text-[#FAF7F2] shadow-[0_20px_50px_rgb(28_23_23/0.35)] backdrop-blur-xl sm:rounded-b-[20px] sm:p-4">
              {/* Shelf Search Bar + Schedule Modal Trigger */}
              <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-2.5 sm:gap-3 sm:pb-3">
                <div className="flex min-w-0 flex-1 items-center gap-2 text-xs text-[#FAF7F2]/60">
                  <Search className="size-3.5 shrink-0" aria-hidden />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search rooms..."
                    aria-label="Search Movietelle rooms"
                    className="w-full min-w-0 bg-transparent text-[13px] text-[#FAF7F2] placeholder:text-[#FAF7F2]/50 focus:outline-none sm:text-[12.5px]"
                  />
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScheduleOpen(true)}
                    aria-label={`Open today's room schedule for ${activeLocation.name}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#D2A09F] px-3.5 text-[12px] font-semibold text-[#1C1717] transition-colors hover:bg-[#e0b2b1] sm:h-7 sm:px-3 sm:text-[11.5px]"
                  >
                    <Calendar className="size-3.5" aria-hidden />
                    <span>Schedule</span>
                  </button>
                  <Link
                    href="/search"
                    aria-label="Open full room search"
                    className="inline-flex size-8 items-center justify-center rounded-full bg-white/10 text-[#FAF7F2]/80 transition-colors hover:bg-white/20 hover:text-white sm:size-7"
                  >
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Link>
                </div>
              </div>

              {/* Category Filter Pills */}
              <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin sm:mt-3">
                {CATEGORIES.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className={
                        isActive
                          ? "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FAF7F2] px-3 py-1.5 text-[11.5px] font-semibold text-[#1C1717] transition-colors sm:py-1"
                          : "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/8 px-3 py-1.5 text-[11.5px] font-medium text-[#FAF7F2]/75 transition-colors hover:bg-white/15 hover:text-white sm:py-1"
                      }
                    >
                      <span>{cat.label}</span>
                      <span
                        className={
                          isActive ? "text-[#6E6260]" : "text-[#FAF7F2]/45"
                        }
                      >
                        {cat.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Horizontal Swipe Carousel on Mobile -> 5-Column Grid on Desktop */}
              {filteredCards.length === 0 ? (
                <div className="mt-3 flex items-center justify-between rounded-[12px] border border-white/10 bg-white/5 px-4 py-5 text-xs text-[#FAF7F2]/75">
                  <span>No rooms match &ldquo;{query}&rdquo;.</span>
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
                    className="mt-3 flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 scrollbar-thin md:grid md:grid-cols-5 md:overflow-visible md:pb-0"
                  >
                    {filteredCards.slice(0, 5).map((card) => (
                      <Link
                        key={card.id}
                        href={card.href}
                        className="group relative aspect-[4/3] w-[160px] shrink-0 snap-start overflow-hidden rounded-[12px] border border-white/10 bg-[#2A2323] md:w-auto"
                      >
                        <LazyRoomCardImage src={card.image} alt={card.title} />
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

        {/* Lazy-Loaded Left & Right Slide-In Schedule & Frosted-Glass Carousel Panels */}
        {scheduleOpen ? (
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
