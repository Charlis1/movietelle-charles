"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

const FAQS = [
  {
    q: "When do I get my door PIN?",
    a: "Once your self-registration is verified and the host releases access for your stay, the entry instructions appear on your booking page.",
  },
  {
    q: "Can I book with a deposit?",
    a: "Yes—pay in full or lock your dates with a 30% deposit and settle the balance before arrival.",
  },
  {
    q: "Is late-night check-in supported?",
    a: "Yes—after access is released, entry instructions are on your booking page, so arrival isn't tied to a front desk's hours.",
  },
  {
    q: "What is included in Cinema Suites?",
    a: "A large cinema screen, blackout curtains, and self check-in access. Each suite's listing shows its capacity and amenities.",
  },
  {
    q: "Are hosts verified?",
    a: "Every host listing is reviewed by Movietelle before it can take bookings.",
  },
] as const;

export function FaqSection() {
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const activeIndex = hoveredIndex ?? pinnedIndex;

  return (
    <section id="direct-faqs" className="standalone-faq-section">
      <div className="pub-container">
        <div className="standalone-faq-wrap">
          <div className="standalone-faq-head">
            <p className="section-kicker">Frequently asked</p>
            <h2 className="section-h2">Quick answers before you book.</h2>
          </div>

          <div
            id="faqAccordion"
            className="faq-list"
            aria-label="Essential stay questions"
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") {
                setHoveredIndex(null);
              }
            }}
          >
            {FAQS.map((item, idx) => {
              const isOpen = activeIndex === idx;
              return (
                <div
                  key={item.q}
                  className={cn("faq-item", isOpen && "is-open")}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") {
                      setHoveredIndex(idx);
                    }
                  }}
                >
                  <button
                    type="button"
                    className="faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => {
                      if (pinnedIndex === idx) {
                        setPinnedIndex(null);
                        setHoveredIndex(null);
                      } else {
                        setPinnedIndex(idx);
                      }
                    }}
                  >
                    <span>{item.q}</span>
                    <span className="faq-icon" aria-hidden="true">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      >
                        <path d="M6 1.5v9" />
                        <path d="M1.5 6h9" />
                      </svg>
                    </span>
                  </button>
                  <div className="faq-panel">
                    <div className="faq-panel-inner">
                      <p>{item.a}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
