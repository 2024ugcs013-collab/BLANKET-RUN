import React from "react";

export type SnowfallIntensity = "hero" | "subtle" | "minimal";

interface SnowflakeSpec {
  left: string;
  size: number;
  opacity: number;
  duration: string;
  delay: string;
  drift: string;
  layer: "far" | "mid" | "near";
  desktopOnly?: boolean;
  tint: "white" | "ice";
}

// 3-layer depth snowfall:
// - far: tiny, slow, soft opacity (background atmospheric depth)
// - mid: balanced size/speed (middle air layer)
// - near: slightly larger, faster, subtle blur (foreground 3D depth)
const HERO_FLAKES: SnowflakeSpec[] = [
  // Far layer
  { left: "4%", size: 2.5, opacity: 0.48, duration: "24s", delay: "-4s", drift: "12px", layer: "far", tint: "ice" },
  { left: "14%", size: 2.5, opacity: 0.45, duration: "26s", delay: "-13s", drift: "-10px", layer: "far", desktopOnly: true, tint: "white" },
  { left: "26%", size: 2.5, opacity: 0.5, duration: "23s", delay: "-8s", drift: "14px", layer: "far", tint: "ice" },
  { left: "39%", size: 2, opacity: 0.42, duration: "28s", delay: "-19s", drift: "-12px", layer: "far", desktopOnly: true, tint: "white" },
  { left: "51%", size: 2.5, opacity: 0.48, duration: "25s", delay: "-11s", drift: "10px", layer: "far", tint: "ice" },
  { left: "64%", size: 2, opacity: 0.45, duration: "27s", delay: "-16s", drift: "-10px", layer: "far", desktopOnly: true, tint: "white" },
  { left: "77%", size: 2.5, opacity: 0.5, duration: "24s", delay: "-6s", drift: "12px", layer: "far", tint: "ice" },
  { left: "89%", size: 2, opacity: 0.46, duration: "26s", delay: "-21s", drift: "-12px", layer: "far", desktopOnly: true, tint: "white" },
  // Mid layer
  { left: "8%", size: 4, opacity: 0.72, duration: "16s", delay: "-2s", drift: "18px", layer: "mid", tint: "white" },
  { left: "19%", size: 3.5, opacity: 0.68, duration: "18s", delay: "-10s", drift: "-16px", layer: "mid", desktopOnly: true, tint: "ice" },
  { left: "31%", size: 4, opacity: 0.74, duration: "15.5s", delay: "-5.5s", drift: "16px", layer: "mid", tint: "white" },
  { left: "44%", size: 3.5, opacity: 0.66, duration: "17.5s", delay: "-12.5s", drift: "-18px", layer: "mid", desktopOnly: true, tint: "white" },
  { left: "56%", size: 4.5, opacity: 0.76, duration: "16.5s", delay: "-7s", drift: "20px", layer: "mid", tint: "ice" },
  { left: "68%", size: 3.5, opacity: 0.68, duration: "18.5s", delay: "-14s", drift: "-15px", layer: "mid", desktopOnly: true, tint: "white" },
  { left: "81%", size: 4, opacity: 0.74, duration: "15s", delay: "-3.5s", drift: "16px", layer: "mid", tint: "white" },
  { left: "94%", size: 3.5, opacity: 0.68, duration: "17s", delay: "-9.5s", drift: "-14px", layer: "mid", desktopOnly: true, tint: "ice" },
  // Near 3D foreground layer (slightly larger, faster, soft optical blur)
  { left: "11%", size: 6.5, opacity: 0.85, duration: "11s", delay: "-3s", drift: "26px", layer: "near", tint: "white" },
  { left: "35%", size: 7, opacity: 0.8, duration: "10.5s", delay: "-7.5s", drift: "-24px", layer: "near", desktopOnly: true, tint: "white" },
  { left: "59%", size: 6, opacity: 0.84, duration: "11.5s", delay: "-1.5s", drift: "22px", layer: "near", tint: "white" },
  { left: "73%", size: 7, opacity: 0.78, duration: "10s", delay: "-6s", drift: "-26px", layer: "near", desktopOnly: true, tint: "ice" },
  { left: "86%", size: 6, opacity: 0.82, duration: "11.5s", delay: "-9s", drift: "20px", layer: "near", tint: "white" },
  { left: "23%", size: 5.5, opacity: 0.76, duration: "12s", delay: "-5s", drift: "-22px", layer: "near", desktopOnly: true, tint: "white" },
];

const SUBTLE_FLAKES: SnowflakeSpec[] = [
  { left: "6%", size: 3, opacity: 0.5, duration: "24s", delay: "-3s", drift: "12px", layer: "far", tint: "ice" },
  { left: "18%", size: 4, opacity: 0.62, duration: "19s", delay: "-11s", drift: "-16px", layer: "mid", desktopOnly: true, tint: "ice" },
  { left: "31%", size: 5, opacity: 0.58, duration: "16s", delay: "-6s", drift: "18px", layer: "near", tint: "ice" },
  { left: "46%", size: 3, opacity: 0.48, duration: "25s", delay: "-15s", drift: "-12px", layer: "far", desktopOnly: true, tint: "white" },
  { left: "58%", size: 4, opacity: 0.64, duration: "20s", delay: "-9s", drift: "16px", layer: "mid", tint: "ice" },
  { left: "72%", size: 5, opacity: 0.55, duration: "17s", delay: "-13s", drift: "-18px", layer: "near", desktopOnly: true, tint: "ice" },
  { left: "85%", size: 3.5, opacity: 0.56, duration: "22s", delay: "-5s", drift: "14px", layer: "mid", tint: "ice" },
  { left: "94%", size: 3, opacity: 0.48, duration: "26s", delay: "-17s", drift: "-10px", layer: "far", desktopOnly: true, tint: "white" },
];

const MINIMAL_FLAKES: SnowflakeSpec[] = [
  { left: "9%", size: 3, opacity: 0.46, duration: "24s", delay: "-5s", drift: "12px", layer: "far", tint: "ice" },
  { left: "29%", size: 4, opacity: 0.54, duration: "21s", delay: "-14s", drift: "-14px", layer: "mid", desktopOnly: true, tint: "ice" },
  { left: "54%", size: 3.5, opacity: 0.5, duration: "23s", delay: "-9s", drift: "14px", layer: "mid", tint: "ice" },
  { left: "77%", size: 4.5, opacity: 0.48, duration: "19s", delay: "-16s", drift: "-16px", layer: "near", desktopOnly: true, tint: "ice" },
  { left: "91%", size: 3, opacity: 0.45, duration: "25s", delay: "-7s", drift: "10px", layer: "far", tint: "ice" },
];

export interface SnowfallProps {
  intensity?: SnowfallIntensity;
  /** "absolute" uses container query height (cqh) inside a section; "fixed" falls across the full viewport (vh). */
  scope?: "fixed" | "absolute";
  /** "dark" uses bright white flakes for dark hero photography; "light" uses soft blue-silver flakes for light backgrounds. */
  tone?: "light" | "dark";
  className?: string;
}

export function Snowfall({
  intensity = "subtle",
  scope = "fixed",
  tone = "light",
  className = "",
}: SnowfallProps) {
  const flakes =
    intensity === "hero"
      ? HERO_FLAKES
      : intensity === "minimal"
        ? MINIMAL_FLAKES
        : SUBTLE_FLAKES;

  const isFixed = scope === "fixed";

  return (
    <div
      aria-hidden="true"
      className={[
        "pointer-events-none select-none overflow-hidden",
        isFixed ? "fixed inset-0 z-40" : "winter-snow-container absolute inset-0 z-20",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {flakes.map((flake, idx) => {
        const bg =
          tone === "dark"
            ? flake.tint === "white"
              ? "rgba(255, 255, 255, 0.95)"
              : "rgba(220, 234, 245, 0.9)"
            : flake.tint === "white"
              ? "rgba(128, 160, 191, 0.72)"
              : "rgba(148, 178, 204, 0.66)";

        const shadow =
          tone === "dark"
            ? flake.layer === "near"
              ? "0 0 12px rgba(255, 255, 255, 0.85)"
              : "0 0 6px rgba(255, 255, 255, 0.55)"
            : "0 0 5px rgba(169, 189, 207, 0.45)";

        const blur = flake.layer === "near" ? "blur(0.75px)" : undefined;

        return (
          <span
            key={idx}
            className={[
              isFixed ? "winter-flake" : "winter-flake-local",
              flake.desktopOnly ? "hidden sm:block" : "block",
            ].join(" ")}
            style={
              {
                left: flake.left,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                opacity: flake.opacity,
                backgroundColor: bg,
                boxShadow: shadow,
                filter: blur,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
                "--snow-drift": flake.drift,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
