"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { APP_NAME, USE_MOCKS } from "@/lib/constants";
import { getRoleHomeRoute } from "@/lib/auth-helpers";
import { useAuthRole } from "@/hooks/useAuthRole";
import { Button } from "@/components/ui/Button";
import { KineticText } from "@/components/ui/KineticText";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { RoleCardStack, type RoleStackItem } from "@/components/ui/RoleCardStack";
import { Snowfall } from "@/components/ui/Snowfall";
import { TiltCard } from "@/components/ui/TiltCard";
import { WinterQuoteBanner } from "@/components/ui/WinterQuoteBanner";
import type { UserRole } from "@/types/api";

const ROLE_CARDS: RoleStackItem[] = [
  {
    num: "01",
    role: "Donor",
    badge: "Give Warmth",
    tagline: "Donate winter wear from home.",
    cta: "Register as Donor",
  },
  {
    num: "02",
    role: "Volunteer",
    badge: "On The Ground",
    tagline: "Pick up & deliver warmth nearby.",
    cta: "Sign in as Volunteer",
  },
  {
    num: "03",
    role: "Shelter",
    badge: "Frontline Care",
    tagline: "Request winter items when needed.",
    cta: "Sign in as Shelter",
  },
  {
    num: "04",
    role: "Admin",
    badge: "Hub Control",
    tagline: "Manage stock, hubs & deliveries.",
    cta: "Sign in as Admin",
  },
];

const COMMITMENTS = [
  { value: "4 Items", label: "Blankets, jackets, sweaters, socks" },
  { value: "OTP Lock", label: "Safe code check at every handover" },
  { value: "15 km", label: "Matches donors and shelters nearby" },
  { value: "2h Hold", label: "Items freed if pickup is missed" },
];

const MARQUEE_TOP = [
  "Blankets",
  "Jackets",
  "Sweaters",
  "Warm Socks",
  "Delhi NCR",
  "Safe Handovers",
];

const MARQUEE_BOTTOM = [
  "Doorstep Pickups",
  "Nearby Matching",
  "Night Shelters",
  "Verified Codes",
  "Community Hubs",
  "Winter Relief",
];

function MarqueeRow({
  items,
  direction,
}: {
  items: string[];
  direction: "left" | "right";
}) {
  const repeated = [...items, ...items, ...items, ...items];
  return (
    <div className="overflow-hidden whitespace-nowrap py-1.5">
      <div
        className={
          direction === "left"
            ? "winter-marquee-track-left"
            : "winter-marquee-track-right"
        }
      >
        {repeated.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            className="inline-flex items-center gap-6 px-3 text-xs sm:text-sm font-medium uppercase tracking-[0.18em] text-[#DCEAF5]/85"
          >
            <span>{label}</span>
            <span
              aria-hidden="true"
              className="winter-diamond-spin inline-block h-1.5 w-1.5 bg-[#DCEAF5]/60"
            />
          </span>
        ))}
      </div>
    </div>
  );
}

export default function LandingPage() {
  const router = useRouter();
  const { user, role, switchMockRole } = useAuthRole();
  const [scrolled, setScrolled] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * -18, y: ny * -12 });
  };

  const handleHeroMouseLeave = () => {
    setParallax({ x: 0, y: 0 });
  };

  const handleQuickDemo = (targetRole: UserRole) => {
    switchMockRole(targetRole);
    router.push(getRoleHomeRoute(targetRole));
  };

  return (
    <div
      onMouseMove={handleHeroMouseMove}
      onMouseLeave={handleHeroMouseLeave}
      className="relative min-h-screen flex flex-col bg-[#0B1F35] overflow-x-clip"
    >
      {/* Continuous full-page snowy pine forest backdrop with mouse parallax */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-[-24px] z-0 bg-cover bg-center bg-no-repeat transition-transform duration-300 ease-out will-change-transform"
        style={{
          backgroundImage: "url('/images/winter-forest-hero.jpg')",
          transform: `translate3d(${parallax.x.toFixed(1)}px, ${parallax.y.toFixed(1)}px, 0) scale(1.06)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#0B1F35]/68 via-[#0B1F35]/58 to-[#0B1F35]/84"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-r from-[#0B1F35]/72 via-[#0B1F35]/28 to-[#0B1F35]/52"
      />

      {/* Continuous 3-Layer Depth Snowfall across the entire homepage */}
      <Snowfall intensity="hero" scope="fixed" tone="dark" className="z-10" />
      {/* Frosted Glass Navbar (floats over snowy hero, turns frosted white on scroll) */}
      <header
        className={[
          "fixed top-0 inset-x-0 z-50 border-b transition-all duration-300 backdrop-blur-md",
          scrolled
            ? "border-[#D8E3EC] bg-white/92 text-[#102D49] shadow-[0_6px_24px_-12px_rgba(16,45,73,0.18)]"
            : "border-white/15 bg-[#0B1F35]/28 text-white",
        ].join(" ")}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              className={[
                "flex h-9 w-9 items-center justify-center rounded-xl text-sm font-semibold transition-colors shadow-xs",
                scrolled
                  ? "bg-[#102D49] text-white"
                  : "bg-white/95 text-[#102D49]",
              ].join(" ")}
            >
              SS
            </span>
            <div className="flex items-center">
              <span
                className={[
                  "text-lg font-semibold tracking-tight transition-colors",
                  scrolled ? "text-[#102D49]" : "text-white",
                ].join(" ")}
              >
                {APP_NAME}
              </span>
              <span
                className={[
                  "hidden sm:inline-block ml-2.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                  scrolled
                    ? "border-[#C6DAEB] bg-[#EDF4FA] text-[#102D49]"
                    : "border-white/25 bg-white/12 text-[#DCEAF5]",
                ].join(" ")}
              >
                Delhi NCR Winter Drive
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {user && role ? (
              <Link href={getRoleHomeRoute(role)}>
                <Button
                  size="sm"
                  variant={scrolled ? "primary" : "secondary"}
                  className={
                    scrolled
                      ? ""
                      : "bg-white text-[#102D49] border-white hover:bg-[#EDF4FA]"
                  }
                >
                  Open {role} Workspace
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button
                    size="sm"
                    variant="outline"
                    className={
                      scrolled
                        ? ""
                        : "border-white/35 bg-white/10 text-white hover:bg-white/20 hover:border-white/60 shadow-none"
                    }
                  >
                    Sign In
                  </Button>
                </Link>
                <Link href="/signup">
                  <Button
                    size="sm"
                    variant={scrolled ? "primary" : "secondary"}
                    className={
                      scrolled
                        ? ""
                        : "bg-white text-[#102D49] border-white hover:bg-[#EDF4FA]"
                    }
                  >
                    Donor Sign Up
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Full-Screen Seamless 3D Snowy Pine Forest Hero with Kinetic Typography */}
      <section className="relative z-20 flex min-h-[88vh] flex-col justify-center text-white pt-20 pb-12 sm:pb-14">

        <div className="relative z-30 mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <span
              className="winter-hero-enter inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-xs font-medium text-[#DCEAF5] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
              style={{ animationDelay: "40ms" }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#DCEAF5]" />
              Delhi NCR Winter Relief
            </span>

            <h1
              className="winter-hero-enter text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-tight leading-[1.1] text-white drop-shadow-[0_4px_24px_rgba(11,31,53,0.45)]"
              style={{ animationDelay: "100ms" }}
            >
              <KineticText
                text="Every warm blanket tracked from doorstep to night shelter."
                stepMs={75}
              />
            </h1>

            <p
              className="winter-hero-enter max-w-xl text-base sm:text-lg text-[#DCEAF5]/92 leading-relaxed"
              style={{ animationDelay: "220ms" }}
            >
              Connecting Delhi donors, volunteers, and night shelters so winter
              clothes reach the right people—safely and on time.
            </p>

            <div
              className="winter-hero-enter flex flex-wrap items-center gap-3 pt-1"
              style={{ animationDelay: "340ms" }}
            >
              <Link href={user && role ? getRoleHomeRoute(role) : "/signup"}>
                <Button
                  size="lg"
                  variant="secondary"
                  className="bg-white text-[#102D49] border-white hover:bg-[#EDF4FA] shadow-[0_14px_30px_-10px_rgba(11,31,53,0.55)]"
                >
                  {user && role ? "Go to Dashboard" : "Register as Donor"}
                </Button>
              </Link>
              <Link href="/login">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/35 bg-white/10 text-white hover:bg-white/20 hover:border-white/60 backdrop-blur-md shadow-none"
                >
                  Admin / Volunteer / Shelter Sign In
                </Button>
              </Link>
            </div>
          </div>

          {/* Floating 3D Frosted Glass Network Commitments Panel */}
          <div
            className="winter-hero-enter lg:col-span-5"
            style={{ animationDelay: "260ms" }}
          >
            <div className="winter-float-panel">
              <TiltCard
                maxTilt={7}
                glareTone="dark"
                className="rounded-3xl border border-white/25 bg-white/12 p-5 sm:p-6 backdrop-blur-xl shadow-[0_30px_70px_-20px_rgba(5,16,28,0.68),inset_0_1px_0_rgba(255,255,255,0.28)] space-y-4"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-[#DCEAF5]">
                  Network Commitments
                </p>

                <div className="grid grid-cols-2 gap-3">
                  {COMMITMENTS.map((item) => (
                    <div
                      key={item.value}
                      className="rounded-2xl border border-white/15 bg-[#0B1F35]/62 p-4 backdrop-blur-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                    >
                      <p className="text-xl sm:text-2xl font-semibold text-white tabular-nums">
                        {item.value}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#DCEAF5]/82">
                        {item.label}
                      </p>
                    </div>
                  ))}
                </div>
              </TiltCard>
            </div>
          </div>
        </div>
      </section>

      {/* Dual Opposite-Scrolling Frosted Winter Marquee Ticker */}
      <section
        aria-label="Relief network highlights"
        className="relative z-20 border-y border-white/15 bg-[#0B1F35]/45 backdrop-blur-md py-2.5 space-y-0.5 select-none"
      >
        <MarqueeRow items={MARQUEE_TOP} direction="left" />
        <MarqueeRow items={MARQUEE_BOTTOM} direction="right" />
      </section>

      {/* Mock Mode Quick Explorer */}
      {USE_MOCKS && (
        <section className="relative z-20 border-b border-white/15 bg-[#0B1F35]/60 backdrop-blur-md text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#DCEAF5]">
                Mock Mode Active (Delhi Demo Data)
              </p>
              <p className="text-xs text-[#A9BDCF]">
                Jump straight into any role workspace with pre-seeded Connaught
                Place &amp; Yamuna Pushta data:
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["Donor", "Volunteer", "Shelter", "Admin"] as UserRole[]).map(
                (r) => (
                  <Button
                    key={r}
                    size="sm"
                    variant={role === r ? "secondary" : "outline"}
                    className={
                      role === r
                        ? "bg-white text-[#102D49] border-white hover:bg-[#EDF4FA]"
                        : "border-white/30 bg-white/10 text-white hover:bg-white/20 shadow-none"
                    }
                    onClick={() => handleQuickDemo(r)}
                  >
                    Enter as {r}
                  </Button>
                )
              )}
            </div>
          </div>
        </section>
      )}

      {/* Community Roles + Quote Banner over continuous snowy forest & snowfall */}
      <main className="relative z-20 flex-1">
        <div className="relative z-10 mx-auto w-full max-w-6xl space-y-8 sm:space-y-10 px-4 py-10 sm:px-6 sm:py-12">
          <RevealOnScroll>
            <RoleCardStack items={ROLE_CARDS} onQuickDemo={handleQuickDemo} />
          </RevealOnScroll>

          <RevealOnScroll delayMs={100}>
            <WinterQuoteBanner />
          </RevealOnScroll>
        </div>
      </main>

      {/* Deep Winter Navy Contrast Footer */}
      <footer className="relative z-20 border-t border-white/15 bg-[#0B1F35]/75 backdrop-blur-md py-6 text-center text-xs text-[#A9BDCF]">
        <span className="font-medium text-white">{APP_NAME}</span>
        {" · Delhi NCR Winter Relief · Times in IST"}
      </footer>
    </div>
  );
}
