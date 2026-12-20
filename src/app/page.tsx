"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { APP_NAME, ROLE_LABELS, USE_MOCKS } from "@/lib/constants";
import { getRoleHomeRoute } from "@/lib/auth-helpers";
import { useAuthRole } from "@/hooks/useAuthRole";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { UserRole } from "@/types/api";

const ROLE_CARDS: Array<{
  role: UserRole;
  badge: string;
  accent: string;
  highlights: string[];
}> = [
  {
    role: "Donor",
    badge: "Give Warmth",
    accent: "bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]",
    highlights: [
      "Schedule doorstep winter pickups across Delhi NCR",
      "Share a secure 6-digit OTP at handover",
      "Track when your blankets reach the collection hub",
    ],
  },
  {
    role: "Volunteer",
    badge: "On The Ground",
    accent: "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]",
    highlights: [
      "Discover nearby open pickups & urgent shelter requests",
      "Claim deliveries matched to your vehicle capacity",
      "Verify pickups and shelter drop-offs via OTP",
    ],
  },
  {
    role: "Shelter",
    badge: "Frontline Care",
    accent: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    highlights: [
      "Post critical, high, or normal item requests",
      "Adjust or cancel quantities mid-route safely",
      "Confirm incoming deliveries with OTP codes",
    ],
  },
  {
    role: "Admin",
    badge: "Hub Control",
    accent: "bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]",
    highlights: [
      "Monitor live available, reserved & dispatched stock",
      "Approve hub drop-offs and volunteer dispatches",
      "Audit daily IST delivery logs across shelters",
    ],
  },
];

const RELIEF_TERMS = [
  "Donor pickups",
  "Local hub matching",
  "Verified handovers",
  "Volunteer runs",
  "Shelter deliveries",
  "Warm essentials",
];

export default function LandingPage() {
  const router = useRouter();
  const { user, role, switchMockRole } = useAuthRole();

  const handleQuickDemo = (targetRole: UserRole) => {
    switchMockRole(targetRole);
    router.push(getRoleHomeRoute(targetRole));
  };

  return (
    <div className="page-surface relative flex min-h-screen flex-col bg-transparent">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07192D]/65 text-white backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-sm font-black text-white">
              SS
            </span>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-white">
                {APP_NAME}
              </span>
              <span className="ml-2 hidden rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-sky-100 sm:inline-block">
                Delhi NCR Winter Drive
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {user && role ? (
              <Link href={getRoleHomeRoute(role)}>
                <Button
                  size="sm"
                  variant="outline"
                  className="!border-white/20 !bg-white/10 !text-white hover:!bg-white/20"
                >
                  Open {role} Workspace
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button size="sm" variant="outline">
                    Sign In
                  </Button>
                </Link>
                <Link href="/signup">
                  <Button size="sm" variant="primary">
                    Donor Sign Up
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden text-white">
        <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-5" data-scroll-reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold text-amber-100 backdrop-blur-xl">
              <span className="motion-safe:animate-pulse h-2 w-2 rounded-full bg-[#F97316]" />
              Live Winter Relief Network · Delhi NCR
            </span>
            <h1 className="hover-pop text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl">
              Every warm blanket tracked from doorstep to night shelter.
            </h1>
            <p className="hover-pop max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">
              One live Delhi network for donors, volunteers, hubs, and shelters—
              with verified pickups and deliveries.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href={user ? getRoleHomeRoute(role) : "/signup"}>
                <Button size="lg" variant="primary">
                  {user ? "Go to Dashboard" : "Register as Donor"}
                </Button>
              </Link>
              <Link href="/login">
                <Button
                  size="lg"
                  variant="outline"
                  className="!border-white/25 !bg-white/10 !text-white backdrop-blur-xl hover:!bg-white/20"
                >
                  Admin / Volunteer / Shelter Sign In
                </Button>
              </Link>
            </div>
          </div>

          {/* Impact Snapshot Card */}
          <div className="lg:col-span-5">
            <div
              className="space-y-4 rounded-2xl border border-white/20 bg-white/10 p-5 shadow-2xl backdrop-blur-2xl transition-all duration-300 hover:-translate-y-1 hover:bg-white/15 sm:p-6"
              data-scroll-reveal
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#FDE68A]">
                  At a glance
                </p>
                <span className="rounded-full bg-[#15803D] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  100% Verified
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-3.5">
                  <p className="text-2xl font-extrabold text-white">4 Items</p>
                  <p className="text-xs text-slate-300">Blankets to warm essentials</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-3.5">
                  <p className="text-2xl font-extrabold text-[#FDBA74]">
                    OTP Lock
                  </p>
                  <p className="text-xs text-slate-300">Verified handovers</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-3.5">
                  <p className="text-2xl font-extrabold text-white">15 km</p>
                  <p className="text-xs text-slate-300">Local hub matching</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-3.5">
                  <p className="text-2xl font-extrabold text-sky-200">
                    2h Hold
                  </p>
                  <p className="text-xs text-slate-300">Timed reservations</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        className="relief-marquee border-y border-white/10 bg-slate-950/25 py-4 backdrop-blur-xl"
        aria-label="ShelterSync relief network"
      >
        <p className="sr-only">{RELIEF_TERMS.join(" · ")}</p>
        <div className="relief-marquee-viewport">
          <div className="relief-marquee-track" aria-hidden="true">
            {[0, 1].map((group) => (
              <div className="relief-marquee-group" key={group}>
                {RELIEF_TERMS.map((term) => (
                  <span className="relief-marquee-item" key={term}>
                    {term}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Mock Mode Quick Explorer */}
      {USE_MOCKS && (
        <section className="border-y border-white/10 bg-slate-950/25 backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                Demo mode
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["Donor", "Volunteer", "Shelter", "Admin"] as UserRole[]).map(
                (r) => (
                  <Button
                    key={r}
                    size="sm"
                    variant={role === r ? "secondary" : "outline"}
                    onClick={() => handleQuickDemo(r)}
                  >
                    {r}
                  </Button>
                )
              )}
            </div>
          </div>
        </section>
      )}

      {/* Role Journeys */}
      <main className="page-surface-glass mx-auto my-8 w-full max-w-6xl flex-1 space-y-8 rounded-3xl border border-white/20 bg-slate-900/50 px-4 py-8 shadow-2xl backdrop-blur-2xl sm:px-6 sm:py-10">
        <div className="max-w-2xl space-y-2" data-scroll-reveal>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9531E]">
            Community Roles
          </p>
          <h2 className="hover-pop text-2xl font-extrabold text-[#0F2C2E] sm:text-3xl">
            One network. Four roles.
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {ROLE_CARDS.map((card) => {
            const meta = ROLE_LABELS[card.role];
            return (
              <Card key={card.role} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="hover-pop text-lg font-extrabold text-[#0F2C2E]">
                      {meta.label}
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${card.accent}`}
                    >
                      {card.badge}
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-sm text-[#334155]">
                    {card.highlights.slice(0, 2).map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D9531E]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2">
                  {USE_MOCKS ? (
                    <Button
                      variant="outline"
                      fullWidth
                      onClick={() => handleQuickDemo(card.role)}
                    >
                      Launch {card.role} Demo
                    </Button>
                  ) : card.role === "Donor" ? (
                    <Link href="/signup">
                      <Button variant="primary" fullWidth>
                        Register as Donor
                      </Button>
                    </Link>
                  ) : (
                    <Link href="/login">
                      <Button variant="outline" fullWidth>
                        Sign in as {card.role} (Sign-In Only)
                      </Button>
                    </Link>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </main>

      <footer className="border-t border-white/10 bg-[#07192D]/65 py-5 text-center text-xs text-slate-300 backdrop-blur-xl">
        {APP_NAME} · Delhi NCR Winter Relief
      </footer>
    </div>
  );
}
