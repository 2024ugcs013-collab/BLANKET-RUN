import React from "react";
import Link from "next/link";
import { APP_NAME } from "@/lib/constants";
import { Snowfall } from "@/components/ui/Snowfall";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative min-h-screen flex flex-col bg-[#0B1F35] overflow-x-clip">
      {/* Continuous snowy pine forest backdrop matching the landing page */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/images/winter-forest-hero.jpg')" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#0B1F35]/68 via-[#0B1F35]/58 to-[#0B1F35]/84"
      />

      <Snowfall intensity="subtle" scope="fixed" tone="dark" className="z-10" />

      <header className="relative z-20 border-b border-white/15 bg-[#0B1F35]/45 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-xs font-semibold text-[#102D49] shadow-xs">
              SS
            </span>
            <span className="text-base font-semibold tracking-tight text-white">
              {APP_NAME}
            </span>
          </Link>
          <span className="rounded-full border border-white/25 bg-white/12 px-3 py-1 text-[11px] font-medium text-[#DCEAF5]">
            Delhi NCR Winter Relief
          </span>
        </div>
      </header>

      <main className="relative z-20 flex-1 flex items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
