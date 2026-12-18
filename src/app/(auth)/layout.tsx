import React from "react";
import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2]">
      <header className="border-b border-[#E6DED3] bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F3D3E] text-xs font-black text-white">
              SS
            </span>
            <span className="text-base font-extrabold text-[#0F2C2E]">
              {APP_NAME}
            </span>
          </Link>
          <span className="text-xs font-semibold text-[#64748B]">
            Delhi NCR Winter Relief
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
