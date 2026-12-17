"use client";

import { CalendarCheck, CircleCheck, KeyRound, MapPin } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

const benefits = [
  {
    icon: CalendarCheck,
    title: "Real-time availability",
    text: "See the room types that can actually accommodate your dates and party.",
    image:
      "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=900&q=80",
  },
  {
    icon: CircleCheck,
    title: "Instant confirmation",
    text: "A booking reference and guest portal link are created the moment payment succeeds.",
    image:
      "https://images.unsplash.com/photo-1484480974693-6ca0a78fb36b?auto=format&fit=crop&w=900&q=80",
  },
  {
    icon: KeyRound,
    title: "Self check-in",
    text: "Complete your pre-arrival details, then follow the property's arrival instructions.",
    image:
      "https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=900&q=80",
  },
  {
    icon: MapPin,
    title: "Local people",
    text: "Your confirmation includes the property manager's contact details.",
    image:
      "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=900&q=80",
  },
];

const pile = [
  { x: "52%", y: "28%", rotate: -8, scale: 0.9 },
  { x: "-52%", y: "28%", rotate: 6, scale: 0.9 },
  { x: "52%", y: "-28%", rotate: 5, scale: 0.9 },
  { x: "-52%", y: "-28%", rotate: -6, scale: 0.9 },
];

export function DirectBookingBenefits() {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const piled = !reduceMotion && active === null;

  return (
    <div
      className="grid sm:grid-cols-2"
      onPointerLeave={() => setActive(null)}
    >
      {benefits.map((item, index) => {
        const Icon = item.icon;
        const isActive = active === index;
        const p = pile[index];

        return (
          <div key={item.title} className="p-2" onPointerEnter={() => setActive(index)}>
            <motion.article
              initial={reduceMotion ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              animate={
                reduceMotion
                  ? undefined
                  : piled
                    ? { x: p.x, y: p.y, rotate: p.rotate, scale: p.scale, opacity: 1 }
                    : { x: 0, y: 0, rotate: 0, scale: isActive ? 1.02 : 1, opacity: 1 }
              }
              transition={{
                type: "spring",
                stiffness: 260,
                damping: 26,
                mass: 0.8,
              }}
              style={{ zIndex: isActive ? 20 : piled ? 10 - index : 1 }}
              onFocusCapture={() => setActive(index)}
              tabIndex={0}
              className="group relative min-h-[220px] overflow-hidden rounded-card border border-line shadow-subtle outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
            <div
              aria-hidden
              className="absolute inset-0 bg-cover bg-center transition-transform duration-700 ease-out group-hover:scale-[1.04]"
              style={{ backgroundImage: `url(${item.image})` }}
            />
            <div
              aria-hidden
              className={[
                "absolute inset-0 transition-opacity duration-500 ease-out",
                isActive
                  ? "bg-gradient-to-t from-[#1C1717]/88 via-[#1C1717]/45 to-[#1C1717]/20"
                  : "bg-gradient-to-t from-[#1C1717]/80 via-[#1C1717]/40 to-[#1C1717]/15",
              ].join(" ")}
            />

            <div className="relative flex h-full min-h-[220px] flex-col justify-end p-5">
              <div
                className={[
                  "inline-flex size-9 w-fit items-center justify-center rounded-control border backdrop-blur-sm transition-all duration-300 ease-out",
                  isActive
                    ? "border-white/30 bg-white/20 text-white"
                    : "border-white/20 bg-white/10 text-white/90",
                ].join(" ")}
              >
                <Icon className="size-4" aria-hidden />
              </div>
              <p className="mt-3 text-base font-semibold tracking-[-0.01em] text-white">
                {item.title}
              </p>
              <p className="mt-1.5 max-w-[28ch] text-xs leading-6 text-white/78 transition-colors duration-300 group-hover:text-white/90">
                {item.text}
              </p>
            </div>
            </motion.article>
          </div>
        );
      })}
    </div>
  );
}
