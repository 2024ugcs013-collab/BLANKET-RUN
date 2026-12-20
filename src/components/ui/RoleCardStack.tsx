"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ROLE_LABELS, USE_MOCKS } from "@/lib/constants";
import { Button } from "@/components/ui/Button";
import type { UserRole } from "@/types/api";

export interface RoleStackItem {
  num: string;
  role: UserRole;
  badge: string;
  tagline: string;
  cta: string;
}

export interface RoleCardStackProps {
  items: RoleStackItem[];
  onQuickDemo: (role: UserRole) => void;
}

export function RoleCardStack({ items, onQuickDemo }: RoleCardStackProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 3400);

    return () => window.clearInterval(id);
  }, [paused, items.length]);

  const renderCta = (card: RoleStackItem, isActive: boolean) => {
    if (USE_MOCKS) {
      return (
        <Button
          variant={isActive ? "primary" : "outline"}
          size="sm"
          onClick={() => onQuickDemo(card.role)}
          className="group/btn"
        >
          <span>Launch {card.role} Demo</span>
          <span className="transition-transform duration-200 group-hover/btn:translate-x-1">
            →
          </span>
        </Button>
      );
    }

    if (card.role === "Donor") {
      return (
        <Link href="/signup">
          <Button variant="primary" size="sm" className="group/btn">
            <span>{card.cta}</span>
            <span className="transition-transform duration-200 group-hover/btn:translate-x-1">
              →
            </span>
          </Button>
        </Link>
      );
    }

    return (
      <Link href="/login">
        <Button
          variant={isActive ? "primary" : "outline"}
          size="sm"
          className="group/btn"
        >
          <span>{card.cta}</span>
          <span className="transition-transform duration-200 group-hover/btn:translate-x-1">
            →
          </span>
        </Button>
      </Link>
    );
  };

  return (
    <div
      className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center lg:gap-12"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Left Sticky Column — editorial intro + interactive 01–04 selector */}
      <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-28">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#DCEAF5]">
            Community Roles
          </p>
          <div className="h-[2px] w-12 rounded-full bg-gradient-to-r from-white to-[#A9BDCF]/60" />
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.14] text-white drop-shadow-[0_4px_20px_rgba(5,16,28,0.45)]">
            One simple journey from donor to shelter.
          </h2>
          <p className="text-sm text-[#DCEAF5]/85 leading-relaxed max-w-sm">
            Small acts of warmth add up quickly when a city shows up for its
            neighbors.
          </p>
        </div>

        {/* Interactive step selector */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2">
          {items.map((item, idx) => {
            const active = idx === activeIndex;
            const meta = ROLE_LABELS[item.role];
            return (
              <button
                key={item.role}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={[
                  "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 cursor-pointer backdrop-blur-md",
                  active
                    ? "border-white bg-white text-[#102D49] shadow-[0_12px_26px_-10px_rgba(5,16,28,0.55)]"
                    : "border-white/20 bg-white/10 text-[#DCEAF5] hover:border-white/40 hover:bg-white/18 hover:text-white",
                ].join(" ")}
              >
                <span
                  className={[
                    "font-mono text-[11px] font-semibold tabular-nums",
                    active ? "text-[#52677C]" : "text-[#A9BDCF]",
                  ].join(" ")}
                >
                  {item.num}
                </span>
                <span className="text-xs font-medium truncate">
                  {meta.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Column — Desktop CSS 3D Vertical Card Stack */}
      <div className="hidden lg:block lg:col-span-7">
        <div
          className="relative h-[300px] w-full"
          style={{ perspective: "1400px", transformStyle: "preserve-3d" }}
        >
          {items.map((item, idx) => {
            const meta = ROLE_LABELS[item.role];
            const rawOffset = (idx - activeIndex + items.length) % items.length;
            const isFront = rawOffset === 0;
            const translateY =
              rawOffset === 0 ? 0 : rawOffset === 1 ? 46 : rawOffset === 2 ? 90 : -32;
            const translateZ =
              rawOffset === 0 ? 52 : rawOffset === 1 ? -12 : rawOffset === 2 ? -70 : -42;
            const rotateX =
              rawOffset === 0 ? 0 : rawOffset === 1 ? -4 : rawOffset === 2 ? -7 : 4;
            const scale =
              rawOffset === 0 ? 1 : rawOffset === 1 ? 0.94 : rawOffset === 2 ? 0.88 : 0.92;
            const opacity =
              rawOffset === 0 ? 1 : rawOffset === 1 ? 0.84 : rawOffset === 2 ? 0.58 : 0.45;
            const zIndex =
              rawOffset === 0 ? 40 : rawOffset === 1 ? 30 : rawOffset === 2 ? 20 : 10;

            return (
              <div
                key={item.role}
                onClick={() => setActiveIndex(idx)}
                style={{
                  transform: `translate3d(0, ${translateY}px, ${translateZ}px) rotateX(${rotateX}deg) scale(${scale})`,
                  opacity,
                  zIndex,
                  transformStyle: "preserve-3d",
                }}
                className={[
                  "absolute inset-x-0 top-[36px] rounded-3xl border bg-white p-6 sm:p-7 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer will-change-transform",
                  isFront
                    ? "border-[#A9BDCF] shadow-[0_28px_60px_-20px_rgba(16,45,73,0.28),0_4px_12px_rgba(16,45,73,0.05)]"
                    : "border-[#D8E3EC] shadow-[0_16px_34px_-22px_rgba(16,45,73,0.18)]",
                ].join(" ")}
              >
                {/* Decorative winter number */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-6 top-5 font-mono text-3xl font-semibold tracking-tight text-[#DCEAF5] select-none"
                >
                  {item.num}
                </span>

                <div className="relative z-10 flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex rounded-full border border-[#C6DAEB] bg-[#EDF4FA] px-3 py-0.5 text-[11px] font-medium text-[#102D49]">
                      {item.badge}
                    </span>
                  </div>

                  <div className="space-y-1.5 max-w-md">
                    <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#102D49]">
                      {meta.label}
                    </h3>
                    <p className="text-sm sm:text-base text-[#52677C] leading-relaxed">
                      {item.tagline}
                    </p>
                  </div>

                  <div className="pt-1">{renderCta(item, isFront)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile / Tablet fallback — clean responsive 4-card grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:hidden">
        {items.map((item) => {
          const meta = ROLE_LABELS[item.role];
          return (
            <div
              key={item.role}
              className="flex flex-col justify-between gap-5 rounded-2xl border border-[#D8E3EC] bg-white p-5 shadow-[0_12px_28px_-16px_rgba(16,45,73,0.16)]"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex rounded-full border border-[#C6DAEB] bg-[#EDF4FA] px-2.5 py-0.5 text-[11px] font-medium text-[#102D49]">
                    {item.badge}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#A9BDCF]">
                    {item.num}
                  </span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold text-[#102D49]">
                    {meta.label}
                  </h3>
                  <p className="text-sm text-[#52677C]">{item.tagline}</p>
                </div>
              </div>
              <div>{renderCta(item, item.role === "Donor")}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
