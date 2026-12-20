"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { APP_NAME, USE_MOCKS } from "@/lib/constants";
import { getRoleHomeRoute } from "@/lib/auth-helpers";
import { resetMockDb } from "@/lib/mock-data";
import { useAuthRole } from "@/hooks/useAuthRole";
import { Button } from "@/components/ui/Button";
import { Snowfall } from "@/components/ui/Snowfall";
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
    { href: "/admin/logs", label: "Dispatch Logs" },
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
  const isDashboardHome =
    pathname === "/donor" ||
    pathname === "/volunteer" ||
    pathname === "/shelter" ||
    pathname === "/admin";

  const handleSignOut = async () => {
    await signOutUser();
    router.push("/login");
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#F8FBFF] pb-20 sm:pb-0">
      <Snowfall
        intensity={isDashboardHome ? "subtle" : "minimal"}
        scope="fixed"
        tone="light"
      />

      {/* Sticky Winter Header */}
      <header className="sticky top-0 z-30 border-b border-[#D8E3EC] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href={role ? getRoleHomeRoute(role) : "/"}
              className="flex items-center gap-2.5 shrink-0"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#102D49] text-xs font-semibold tracking-tight text-white shadow-xs">
                SS
              </span>
              <span className="text-base font-semibold tracking-tight text-[#102D49]">
                {APP_NAME}
              </span>
            </Link>

            {role && (
              <span className="hidden xs:inline-flex rounded-full border border-[#C6DAEB] bg-[#EDF4FA] px-2.5 py-0.5 text-[11px] font-medium text-[#102D49]">
                {role}
              </span>
            )}

            <nav className="hidden sm:flex items-center gap-1" aria-label="Workspace">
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
                      "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap",
                      active
                        ? "bg-[#DCEAF5] text-[#102D49]"
                        : "text-[#52677C] hover:bg-[#EDF4FA] hover:text-[#102D49]",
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
              <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-[#D8E3EC] bg-[#EDF4FA] px-2.5 py-1">
                <span className="text-[11px] font-medium text-[#52677C]">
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
                  className="bg-transparent text-xs font-medium text-[#102D49] focus:outline-none cursor-pointer"
                >
                  {(["Donor", "Volunteer", "Shelter", "Admin"] as UserRole[]).map(
                    (r) => (
                      <option key={r} value={r} className="text-[#102D49]">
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
                  className="rounded-md bg-white border border-[#D8E3EC] px-2 py-0.5 text-[10px] font-medium text-[#102D49] hover:bg-[#DCEAF5] cursor-pointer transition-colors"
                  title="Reset seeded Delhi mock database"
                >
                  Reset
                </button>
              </div>
            )}

            {user?.email && (
              <span className="hidden lg:inline text-xs text-[#52677C] max-w-[170px] truncate">
                {user.email}
              </span>
            )}

            <Link
              href="/onboarding"
              className="rounded-lg border border-[#D8E3EC] bg-[#F8FBFF] px-3 py-1.5 text-xs font-medium text-[#102D49] hover:bg-[#EDF4FA] transition-colors"
            >
              Profile
            </Link>

            <Button size="sm" variant="outline" onClick={handleSignOut}>
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-20 mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>

      {/* Mobile Bottom Nav */}
      {navItems.length > 0 && (
        <nav
          aria-label="Mobile workspace"
          className="fixed bottom-0 inset-x-0 z-30 flex sm:hidden gap-1 overflow-x-auto border-t border-[#D8E3EC] bg-white/95 backdrop-blur-md px-2 py-1.5 shadow-[0_-4px_20px_rgba(16,45,73,0.06)]"
        >
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={[
                  "flex-1 shrink-0 rounded-xl px-2.5 py-2 text-center text-[11px] font-medium whitespace-nowrap transition-colors",
                  active
                    ? "bg-[#102D49] text-white"
                    : "text-[#52677C] hover:bg-[#EDF4FA] hover:text-[#102D49]",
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
