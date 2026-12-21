"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { usePublicHref } from "@/hooks/use-public-href";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Search,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { HeroAtmosphereCanvas } from "./hero-atmosphere-canvas";

const FALLBACK_IMAGE = "/images/movietelle/blush-horizon-backdrop.jpg";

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

type CategoryId = "all" | string;

interface ShowcaseCard {
  id: string;
  title: string;
  tag: string;
  category: string;
  image: string;
  href: string;
}

export function MovietelleHero() {
  const { data, ready } = useAppData();
  const publicHref = usePublicHref();
  const properties = data.properties;
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(
    null,
  );
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryId>("all");
  const [query, setQuery] = useState("");
  const carouselRef = useRef<HTMLDivElement>(null);

  const activePropertyId =
    selectedPropertyId && properties.some((p) => p.id === selectedPropertyId)
      ? selectedPropertyId
      : (properties[0]?.id ?? null);

  const activeProperty = properties.find((p) => p.id === activePropertyId);

  const roomTypesForProperty = useMemo(
    () =>
      activePropertyId
        ? data.roomTypes.filter((rt) => rt.propertyId === activePropertyId)
        : [],
    [data.roomTypes, activePropertyId],
  );

  const readyRoomsCount = useMemo(() => {
    if (!activePropertyId) {
      return 0;
    }
    return data.rooms.filter(
      (room) => room.propertyId === activePropertyId && room.status === "ready",
    ).length;
  }, [data.rooms, activePropertyId]);

  const categories = useMemo(() => {
    const names = [
      ...new Set(roomTypesForProperty.map((rt) => rt.name).filter(Boolean)),
    ];
    return [
      { id: "all" as const, label: "All" },
      ...names.map((name) => ({ id: name, label: name })),
    ];
  }, [roomTypesForProperty]);

  const locationCards = useMemo<ShowcaseCard[]>(() => {
    if (!activeProperty) {
      return [];
    }
    return roomTypesForProperty.map((roomType) => ({
      id: roomType.id,
      title: roomType.name,
      tag: `From ₱${roomType.baseRate.toLocaleString()}/night · ${activeProperty.city}`,
      category: roomType.name,
      image: roomType.photos[0] ?? activeProperty.photos[0] ?? FALLBACK_IMAGE,
      href: publicHref(`/book/${roomType.id}`),
    }));
  }, [activeProperty, publicHref, roomTypesForProperty]);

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

  const portfolioName = data.settings.propertyName.trim() || "Movietelle";

  return (
    <section className="bg-hero px-3 py-3 sm:px-4 sm:py-4">
      <div className="relative mx-auto flex min-h-hero-frame w-full flex-col justify-between overflow-hidden rounded-3xl bg-hero pt-20 shadow-hero transform-[translateZ(0)] sm:rounded-3xl sm:pt-28">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-px overflow-hidden rounded-[inherit]"
        >
          <div className="absolute top-1/2 left-1/2 h-[106%] w-[106%] max-w-none -translate-x-1/2 -translate-y-1/2">
            <Image
              src={FALLBACK_IMAGE}
              alt=""
              fill
              sizes="100vw"
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="object-cover object-bottom"
            />
          </div>
          <div className="absolute inset-0 bg-linear-to-b from-secondary/30 via-transparent to-transparent" />
        </div>
        <div className="pointer-events-none absolute inset-0 opacity-30">
          <HeroAtmosphereCanvas />
        </div>

        <div className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-5 text-center sm:px-8 sm:py-8">
          {ready && properties.length > 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.65,
                delay: 0.12,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative z-20 h-9 w-64"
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
                className="absolute inset-x-0 top-0 overflow-hidden rounded-2xl backdrop-blur-xl will-change-[height,background-color]"
              >
                <button
                  type="button"
                  onClick={() => setLocationMenuOpen((prev) => !prev)}
                  aria-expanded={locationMenuOpen}
                  className="flex h-9 w-full items-center justify-between gap-2 px-3.5 text-xs font-medium text-ink"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <MapPin
                      className="size-3.5 shrink-0 text-ink/75"
                      aria-hidden
                    />
                    <span className="truncate">
                      {activeProperty?.name ?? "Property"}
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-ink/60">
                    <span>{readyRoomsCount} rooms ready</span>
                    <motion.span
                      animate={{ rotate: locationMenuOpen ? 90 : 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="inline-flex"
                    >
                      <ChevronRight
                        className="size-3.5 text-ink/70"
                        aria-hidden
                      />
                    </motion.span>
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {locationMenuOpen && properties.length > 1 ? (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{
                        duration: 0.24,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-ink/10 p-1.5 text-left">
                        {properties.map((property) => {
                          const isSelected = property.id === activePropertyId;
                          const readyCount = data.rooms.filter(
                            (room) =>
                              room.propertyId === property.id &&
                              room.status === "ready",
                          ).length;
                          return (
                            <button
                              key={property.id}
                              type="button"
                              onClick={() => {
                                setSelectedPropertyId(property.id);
                                if (!isSelected) {
                                  setActiveCategory("all");
                                }
                                setLocationMenuOpen(false);
                              }}
                              className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs transition-colors ${
                                isSelected
                                  ? "bg-ink/10 font-semibold text-ink"
                                  : "text-ink/80 hover:bg-ink/6 hover:text-ink"
                              }`}
                            >
                              <span className="inline-flex items-center gap-2">
                                <MapPin
                                  className="size-3.5 text-[#9E7272]"
                                  aria-hidden
                                />
                                {property.name}
                              </span>
                              <span className="text-xs font-medium text-muted">
                                {readyCount} ready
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
          ) : null}

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.7,
              delay: 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="mt-4 max-w-3xl text-balance text-ink sm:mt-5"
          >
            <span className="block font-sans text-[44px] leading-[1.05] font-bold tracking-[-0.04em] sm:text-6xl lg:text-[68px] lg:leading-[1.04]">
              Book direct.
            </span>
            <span className="mt-0.5 block font-heading text-[44px] leading-[1.07] font-medium italic tracking-[-0.02em] text-burgundy sm:mt-1 sm:text-6xl lg:text-[68px] lg:leading-[1.06]">
              Arrive on your schedule.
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
            className="mt-4 max-w-[36ch] text-[16px] leading-relaxed text-ink/80 sm:mt-4 sm:max-w-md sm:text-[16px]"
          >
            {portfolioName} — managed stays with online registration and staff
            check-in support.
          </motion.p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.48, ease: [0.22, 1, 0.36, 1] }}
          className="relative mx-auto w-full max-w-4xl px-0 sm:px-6"
        >
          <div className="relative overflow-hidden">
            <div className="mx-auto w-full bg-ink p-3 text-left text-canvas sm:max-w-3xl sm:rounded-2xl sm:bg-ink/95 sm:p-3.5">
              <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-2.5 sm:gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs text-canvas/60 sm:gap-2">
                  <Search className="size-4 shrink-0 sm:size-3.5" aria-hidden />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search room types…"
                    aria-label="Search room types"
                    className="w-full min-w-0 bg-transparent py-1 text-[15px] text-canvas placeholder:text-canvas/50 focus:outline-none sm:py-0 sm:text-xs"
                  />
                </div>
                <Link
                  href="/search"
                  aria-label="Browse all room types"
                  className="group inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-white/10 px-2 text-xs font-medium text-canvas/80 transition-all duration-200 hover:bg-white/20 hover:px-3 hover:text-white focus-visible:px-3 sm:h-7"
                >
                  <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                  <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 group-hover:ml-1 group-hover:max-w-24 group-hover:opacity-100 group-focus-visible:ml-1 group-focus-visible:max-w-24 group-focus-visible:opacity-100">
                    All rooms
                  </span>
                </Link>
              </div>

              {!ready ? (
                <p className="mt-4 text-xs text-canvas/70">Loading rooms…</p>
              ) : properties.length === 0 ? (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-5 text-xs leading-5 text-canvas/80"
                >
                  No properties are published yet. Staff can add properties and
                  room types in the workspace, then guests can book here.
                </motion.p>
              ) : (
                <>
                  <div className="mt-2.5 flex items-center justify-between gap-2 sm:mt-3">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin sm:pb-0">
                      {categories.map((cat) => {
                        const isActive = activeCategory === cat.id;
                        const count = cardsFor(cat.id).length;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            aria-pressed={isActive}
                            disabled={
                              cat.id !== "all" && !isActive && count === 0
                            }
                            onClick={() => setActiveCategory(cat.id)}
                            className={
                              isActive
                                ? "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5 text-xs font-semibold text-ink transition-colors sm:py-1"
                                : "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/8 px-3 py-1.5 text-xs font-medium text-canvas/75 transition-colors enabled:hover:bg-white/15 enabled:hover:text-white disabled:opacity-50 sm:py-1"
                            }
                          >
                            <span>{cat.label}</span>
                            <span
                              className={
                                isActive ? "text-muted" : "text-canvas/45"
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
                        aria-label="Scroll room types left"
                        className="inline-flex size-7 items-center justify-center rounded-full border border-white/12 bg-white/8 text-canvas/80 transition-colors hover:bg-white/15 hover:text-white"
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
                        aria-label="Scroll room types right"
                        className="inline-flex size-7 items-center justify-center rounded-full border border-white/12 bg-white/8 text-canvas/80 transition-colors hover:bg-white/15 hover:text-white"
                      >
                        <ChevronRight className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>

                  <div className="min-h-32 sm:min-h-28">
                    {filteredCards.length === 0 ? (
                      <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-5 text-xs text-canvas/75">
                        <span>
                          {search
                            ? `No results for “${query.trim()}”.`
                            : "No room types match this filter."}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setQuery("");
                            setActiveCategory("all");
                          }}
                          className="rounded-full bg-canvas px-3 py-1 text-xs font-semibold text-ink hover:bg-white"
                        >
                          Reset
                        </button>
                      </div>
                    ) : (
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`${activePropertyId}-${activeCategory}`}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.22 }}
                          ref={carouselRef}
                          className="mt-3 flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 scrollbar-none [&::-webkit-scrollbar]:hidden"
                        >
                          {filteredCards.map((card) => (
                            <Link
                              key={card.id}
                              href={card.href}
                              className="group relative aspect-4/3 w-40 shrink-0 snap-start overflow-hidden rounded-xl border border-white/10 bg-ink-elevated md:w-[calc((100%-2.5rem)/5)]"
                            >
                              <div className="absolute inset-0">
                                <LazyRoomCardImage
                                  src={card.image}
                                  alt={card.title}
                                />
                              </div>
                              <span className="pointer-events-none absolute top-2 right-2 z-10 inline-flex items-center gap-0.5 rounded-full bg-ink/75 px-2 py-0.5 text-xs font-medium text-canvas opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
                                Book
                                <ArrowUpRight
                                  className="size-2.5"
                                  aria-hidden
                                />
                              </span>
                              <div className="absolute inset-0 bg-linear-to-t from-ink/90 via-ink/25 to-transparent" />
                              <div className="absolute inset-x-2 bottom-2">
                                <p className="truncate text-xs font-semibold text-canvas">
                                  {card.title}
                                </p>
                                <p className="truncate text-xs text-canvas/75">
                                  {card.tag}
                                </p>
                              </div>
                            </Link>
                          ))}
                        </motion.div>
                      </AnimatePresence>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
