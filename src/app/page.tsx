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

export default function LandingPage() {
  const router = useRouter();
  const { user, role, switchMockRole } = useAuthRole();

  const handleQuickDemo = (targetRole: UserRole) => {
    switchMockRole(targetRole);
    router.push(getRoleHomeRoute(targetRole));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#E6DED3] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F3D3E] text-sm font-black text-white">
              SS
            </span>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-[#0F2C2E]">
                {APP_NAME}
              </span>
              <span className="hidden sm:inline-block ml-2 rounded-full bg-[#FFF7ED] px-2 py-0.5 text-[11px] font-bold text-[#D9531E]">
                Delhi NCR Winter Drive
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {user && role ? (
              <Link href={getRoleHomeRoute(role)}>
                <Button size="sm" variant="secondary">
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
      <section className="relative overflow-hidden bg-[#0F3D3E] text-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold text-[#FDE68A]">
              <span className="h-2 w-2 rounded-full bg-[#F97316]" />
              Live Winter Relief Network · Delhi NCR
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
              Every warm blanket tracked from doorstep to night shelter.
            </h1>
            <p className="max-w-2xl text-sm sm:text-base text-[#D1E3E2] leading-relaxed">
              {APP_NAME} connects generous Delhi donors, field volunteers,
              collection hubs, and night shelters through real-time stock
              reservations and verified 6-digit OTP handovers—zero waste, zero
              double-claiming.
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
                  className="border-white/30 bg-white/10 text-white hover:bg-white/20"
                >
                  Admin / Volunteer / Shelter Sign In
                </Button>
              </Link>
            </div>
          </div>

          {/* Impact Snapshot Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-5 sm:p-6 backdrop-blur-sm space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#FDE68A]">
                  Network Commitments
                </p>
                <span className="rounded-full bg-[#15803D] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  100% Verified
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#0A2E2F] p-3.5">
                  <p className="text-2xl font-extrabold text-white">4 Items</p>
                  <p className="text-xs text-[#B6D0CE]">
                    Blankets, Jackets, Sweaters, Socks
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A2E2F] p-3.5">
                  <p className="text-2xl font-extrabold text-[#FDBA74]">
                    OTP Lock
                  </p>
                  <p className="text-xs text-[#B6D0CE]">
                    Payload-bound pickup & delivery codes
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A2E2F] p-3.5">
                  <p className="text-2xl font-extrabold text-white">15 km</p>
                  <p className="text-xs text-[#B6D0CE]">
                    Geohash-indexed Delhi NCR matching
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A2E2F] p-3.5">
                  <p className="text-2xl font-extrabold text-[#86EFAC]">
                    2h Hold
                  </p>
                  <p className="text-xs text-[#B6D0CE]">
                    Auto-released stock reservations
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Mock Mode Quick Explorer */}
      {USE_MOCKS && (
        <section className="border-b border-[#E6DED3] bg-[#FFF7ED]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#C2410C]">
                Mock Mode Active (Delhi Demo Data)
              </p>
              <p className="text-xs text-[#7C2D12]">
                Jump straight into any role workspace with pre-seeded Connaught
                Place & Yamuna Pushta data:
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
                    Enter as {r}
                  </Button>
                )
              )}
            </div>
          </div>
        </section>
      )}

      {/* Role Journeys */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14 space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9531E]">
            Community Roles
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F2C2E]">
            One coordinated journey from warmth donated to lives protected
          </h2>
          <p className="text-sm text-[#5B6472]">
            Designed for field donors and volunteer runners on mobile, and hub
            admins and night shelter coordinators on desktop.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {ROLE_CARDS.map((card) => {
            const meta = ROLE_LABELS[card.role];
            return (
              <Card key={card.role} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold text-[#0F2C2E]">
                      {meta.label}
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${card.accent}`}
                    >
                      {card.badge}
                    </span>
                  </div>
                  <p className="text-sm text-[#5B6472]">{meta.description}</p>
                  <ul className="space-y-1.5 text-sm text-[#334155]">
                    {card.highlights.map((item) => (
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

      <footer className="border-t border-[#E6DED3] bg-white py-6 text-center text-xs text-[#64748B]">
        {APP_NAME} · Delhi NCR Winter Relief Logistics · All timestamps displayed in IST
      </footer>
    </div>
  );
}
