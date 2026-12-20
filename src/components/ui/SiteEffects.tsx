"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const SNOWFLAKES = Array.from({ length: 32 }, (_, index) => ({
  left: `${(index * 37) % 100}%`,
  animationDelay: `${-((index * 1.37) % 18)}s`,
  animationDuration: `${12 + (index % 8)}s`,
  fontSize: `${8 + (index % 9)}px`,
  opacity: 0.24 + (index % 5) * 0.09,
}));

const REVEAL_TARGETS = ".glass-card, [data-scroll-reveal]";

export function SiteEffects() {
  const pathname = usePathname();

  useEffect(() => {
    if (
      !("IntersectionObserver" in window) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const targets = document.querySelectorAll<HTMLElement>(REVEAL_TARGETS);
    if (!targets.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const target = entry.target as HTMLElement;
          target.classList.remove("scroll-reveal-pending");
          target.addEventListener(
            "animationend",
            () => target.classList.remove("scroll-reveal-visible"),
            { once: true }
          );
          target.classList.add("scroll-reveal-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -28px 0px" }
    );

    targets.forEach((target, index) => {
      target.style.setProperty(
        "--scroll-reveal-delay",
        `${Math.min(index * 55, 330)}ms`
      );
      if (target.getBoundingClientRect().top >= window.innerHeight) {
        target.classList.add("scroll-reveal-pending");
      }
      observer.observe(target);
    });

    return () => observer.disconnect();
  }, [pathname]);

  return (
    <>
      <div aria-hidden="true" className="winter-background" />
      <div aria-hidden="true" className="winter-snowfall">
        {SNOWFLAKES.map((snowflake, index) => (
          <span
            key={index}
            className="winter-snowflake"
            style={snowflake}
          >
            ❄
          </span>
        ))}
      </div>
    </>
  );
}
