"use client";

import React, { useEffect, useState } from "react";

interface QuoteEntry {
  text: string;
  context: string;
}

const WINTER_QUOTES: QuoteEntry[] = [
  {
    text: "A single folded blanket on a freezing night is more than cloth—it is someone saying, you are seen.",
    context: "Every shared donation stays accounted for, doorstep to shelter.",
  },
  {
    text: "No one should face a Delhi winter alone when warmth is sitting quietly in a cupboard nearby.",
    context: "Pass forward what you no longer need to someone who needs it tonight.",
  },
  {
    text: "Kindness travels fastest when neighbors pick up for neighbors and hand it over with care.",
    context: "Donors, volunteers, and night shelters moving as one community.",
  },
];

export function WinterQuoteBanner() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % WINTER_QUOTES.length);
    }, 5500);

    return () => window.clearInterval(id);
  }, [paused]);

  const active = WINTER_QUOTES[index];

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative overflow-hidden rounded-3xl border border-white/45 bg-white/88 px-6 py-7 sm:px-10 sm:py-8 backdrop-blur-xl shadow-[0_24px_60px_-24px_rgba(5,16,28,0.55),inset_0_1px_0_rgba(255,255,255,0.65)]"
    >
      {/* Oversized subtle icy quotation mark */}
      <span
        aria-hidden="true"
        className="pointer-events-none select-none absolute -top-5 left-5 sm:left-8 font-serif text-[6rem] sm:text-[7.5rem] leading-none text-[#102D49]/15"
      >
        “
      </span>

      <div className="relative z-10 mx-auto max-w-2xl text-center space-y-4">
        <div key={index} className="winter-quote-fade space-y-2">
          <p className="text-base sm:text-xl font-medium tracking-tight leading-relaxed text-[#102D49]">
            {active.text}
          </p>
          <p className="text-xs sm:text-sm text-[#52677C]">{active.context}</p>
        </div>

        {/* Subtle dot switcher */}
        <div className="flex items-center justify-center gap-2 pt-0.5">
          {WINTER_QUOTES.map((_, i) => {
            const isCurrent = i === index;
            return (
              <button
                key={i}
                type="button"
                aria-label={`Show quote ${i + 1}`}
                onClick={() => setIndex(i)}
                className={[
                  "h-1.5 rounded-full transition-all duration-300 cursor-pointer",
                  isCurrent
                    ? "w-7 bg-[#102D49]"
                    : "w-1.5 bg-[#A9BDCF]/70 hover:bg-[#52677C]",
                ].join(" ")}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
