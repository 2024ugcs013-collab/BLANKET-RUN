"use client";

import React, { useRef, useState } from "react";

export interface TiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Max tilt angle in degrees on desktop hover. */
  maxTilt?: number;
  /** Subtle moving light highlight sheen behind content on hover. */
  glare?: boolean;
  /** Tone for the sheen ("light" on white cards, "dark" on frosted hero panels). */
  glareTone?: "light" | "dark";
}

export function TiltCard({
  maxTilt = 6,
  glare = true,
  glareTone = "light",
  className = "",
  style,
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}: TiltCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState(
    "perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)"
  );
  const [glarePos, setGlarePos] = useState({ x: 50, y: 50, opacity: 0 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseMove?.(e);
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const rotateY = (px - 0.5) * maxTilt * 2;
    const rotateX = (0.5 - py) * maxTilt * 2;

    setTransform(
      `perspective(1100px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateZ(8px)`
    );
    setGlarePos({ x: px * 100, y: py * 100, opacity: 1 });
  };

  const handleLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseLeave?.(e);
    setTransform(
      "perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)"
    );
    setGlarePos((prev) => ({ ...prev, opacity: 0 }));
  };

  const glareColor =
    glareTone === "dark"
      ? "rgba(220, 234, 245, 0.16)"
      : "rgba(220, 234, 245, 0.35)";

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={[
        "relative will-change-transform transition-[transform,box-shadow,border-color] duration-200 ease-out",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        transform,
        transformStyle: "preserve-3d",
        ...style,
      }}
      {...rest}
    >
      {/* Sheen stays strictly behind card content (z-0) so text is always crisp */}
      {glare && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 rounded-[inherit] transition-opacity duration-300"
          style={{
            opacity: glarePos.opacity,
            background: `radial-gradient(280px circle at ${glarePos.x}% ${glarePos.y}%, ${glareColor}, transparent 70%)`,
          }}
        />
      )}
      <div className="relative z-10 flex h-full flex-col justify-between gap-[inherit]">
        {children}
      </div>
    </div>
  );
}
