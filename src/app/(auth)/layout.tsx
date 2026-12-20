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
    <div className="relative min-h-screen flex flex-col bg-gradient-to-b from-[#EDF4FA] via-[#F8FBFF] to-[#F8FBFF]">
      <Snowfall intensity="subtle" scope="fixed" tone="light" />

      <header className="relative z-20 border-b border-[#D8E3EC] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102D49] text-xs font-semibold text-white">
              SS
            </span>
            <span className="text-base font-semibold tracking-tight text-[#102D49]">
              {APP_NAME}
            </span>
          </Link>
          <span className="rounded-full border border-[#C6DAEB] bg-[#EDF4FA] px-3 py-1 text-[11px] font-medium text-[#102D49]">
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
