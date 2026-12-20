"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { APP_NAME, USE_MOCKS } from "@/lib/constants";
import { getRoleHomeRoute } from "@/lib/auth-helpers";
import { resetMockDb } from "@/lib/mock-data";
import { useAuthRole } from "@/hooks/useAuthRole";
import { Button } from "@/components/ui/Button";
import type { UserRole } from "@/types/api";

interface NavItem {
  href: string;
  label: string;
}

const ROLE_NAV: Record<UserRole, NavItem[]> = {
  Donor: [
    { href: "/donor", label: "My Pickups" },
    { href: "/donor/new", label: "New Pickup" },
  ],
  Volunteer: [
    { href: "/volunteer", label: "My Tasks" },
    { href: "/volunteer/discover", label: "Discover Nearby" },
  ],
  Shelter: [
    { href: "/shelter", label: "Requests" },
    { href: "/shelter/new", label: "New Request" },
    { href: "/shelter/deliveries", label: "Deliveries & OTP" },
  ],
  Admin: [
    { href: "/admin", label: "Overview" },
    { href: "/admin/hubs", label: "Hubs" },
    { href: "/admin/queue", label: "CPQ Queue" },
    { href: "/admin/stock", label: "Stock Ledger" },
    { href: "/admin/logs", label: "Activity Logs" },
    { href: "/admin/users", label: "Users" },
  ],
};

export default function AppShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { role, user, switchMockRole, signOutUser } = useAuthRole();

  const navItems = role ? ROLE_NAV[role] : [];
  const isAdminOverview = pathname === "/admin";

  const handleSignOut = async () => {
    await signOutUser();
    router.push("/login");
  };

  return (
    <div
      className="relative flex min-h-screen flex-col bg-transparent pb-20 sm:pb-0"
    >
      {/* Sticky Header */}
      <header
        className="sticky top-0 z-30 border-b border-white/10 bg-[#07192D]/70 text-white shadow-lg backdrop-blur-xl"
      >
        <div
          className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6"
        >
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href={role ? getRoleHomeRoute(role) : "/"}
              className="flex items-center gap-2 shrink-0"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#D9531E] text-xs font-black text-white">
                SS
              </span>
              <span className="text-base font-extrabold tracking-tight">
                {APP_NAME}
              </span>
            </Link>

            {role && (
              <span className="hidden xs:inline-flex rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-[#FDE68A]">
                {role}
              </span>
            )}

            <nav className="hidden sm:flex items-center gap-1">
              {navItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== `/${role?.toLowerCase()}` &&
                    pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={[
                      "rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors",
                      active
                        ? "bg-sky-100 text-[#08263C] shadow-sm"
                        : "text-slate-200 hover:bg-white/10 hover:text-white",
                    ].join(" ")}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {USE_MOCKS && (
              <div className="hidden md:flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1">
                <span className="text-[11px] font-semibold text-[#FDE68A]">
                  Mock:
                </span>
                <select
                  aria-label="Switch mock role"
                  value={role || ""}
                  onChange={(e) => {
                    const next = e.target.value as UserRole;
                    if (!next) return;
                    switchMockRole(next);
                    router.push(getRoleHomeRoute(next));
                  }}
                  className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  {(["Donor", "Volunteer", "Shelter", "Admin"] as UserRole[]).map(
                    (r) => (
                      <option key={r} value={r} className="text-[#0F172A]">
                        {r}
                      </option>
                    )
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    resetMockDb();
                    window.location.reload();
                  }}
                  className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-white/15 hover:bg-white/25 cursor-pointer"
                  title="Reset seeded Delhi mock database"
                >
                  Reset
                </button>
              </div>
            )}

            {user?.email && (
              <span className="hidden lg:inline text-xs text-[#B6D0CE] max-w-[170px] truncate">
                {user.email}
              </span>
            )}

            <Link
              href="/onboarding"
              className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
            >
              Profile
            </Link>

            <Button
              size="sm"
              variant="outline"
              onClick={handleSignOut}
              className="border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={
          isAdminOverview
            ? "page-surface w-full flex-1 p-0"
            : "page-surface page-surface-glass mx-auto my-5 w-full max-w-6xl flex-1 rounded-3xl border border-white/20 bg-slate-900/50 px-4 py-5 shadow-xl backdrop-blur-2xl sm:my-7 sm:px-6 sm:py-7"
        }
      >
        {children}
      </main>

      {/* Mobile Bottom Nav */}
      {navItems.length > 0 && (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-white/10 bg-[#07192D]/90 px-2 py-1.5 shadow-lg backdrop-blur-xl sm:hidden"
        >
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={[
                  "flex-1 rounded-xl py-2 text-center text-xs font-bold transition-colors",
                  active
                    ? "bg-sky-100 text-[#08263C]"
                    : "text-slate-300 hover:bg-white/10",
                ].join(" ")}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
