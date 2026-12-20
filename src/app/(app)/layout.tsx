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
    { href: "/admin/logs", label: "Activity Logs" },
    { href: "/admin/users", label: "Reg. entities" },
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
    <div className="relative min-h-screen flex flex-col bg-[#0B1F35] pb-20 sm:pb-0 overflow-x-clip">
      {/* Continuous snowy pine forest backdrop matching the landing page */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/images/winter-forest-hero.jpg')" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#0B1F35]/76 via-[#0B1F35]/68 to-[#0B1F35]/86"
      />

      <Snowfall
        intensity={isDashboardHome ? "subtle" : "minimal"}
        scope="fixed"
        tone="dark"
        className="z-10"
      />

      {/* Sticky Frosted Winter Header */}
      <header className="sticky top-0 z-30 border-b border-white/15 bg-[#0B1F35]/62 text-white backdrop-blur-xl shadow-[0_8px_28px_-14px_rgba(5,16,28,0.55)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href={role ? getRoleHomeRoute(role) : "/"}
              className="flex items-center gap-2.5 shrink-0"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-xs font-semibold tracking-tight text-[#102D49] shadow-xs">
                SS
              </span>
              <span className="text-base font-semibold tracking-tight text-white">
                {APP_NAME}
              </span>
            </Link>

            {role && (
              <span className="hidden xs:inline-flex rounded-full border border-white/25 bg-white/12 px-2.5 py-0.5 text-[11px] font-medium text-[#DCEAF5]">
                {role}
              </span>
            )}

            <nav className="hidden sm:flex items-center gap-1" aria-label="Workspace">
              {navItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== `/${role?.toLowerCase()}` &&
                    pathname.startsWith(item.href));
                const isRegEntities = item.href === "/admin/users";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={[
                      "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap",
                      isRegEntities ? "border border-red-500" : "",
                      active
                        ? "bg-white text-[#102D49] shadow-xs"
                        : "text-[#DCEAF5]/85 hover:bg-white/12 hover:text-white",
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
              <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 backdrop-blur-sm">
                <span className="text-[11px] font-medium text-[#DCEAF5]/80">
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
                  className="bg-transparent text-xs font-medium text-white focus:outline-none cursor-pointer"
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
                  className="rounded-md border border-white/25 bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-white/25 cursor-pointer transition-colors"
                  title="Reset seeded Delhi mock database"
                >
                  Reset
                </button>
              </div>
            )}

            {user?.email && (
              <span className="hidden lg:inline text-xs text-[#A9BDCF] max-w-[170px] truncate">
                {user.email}
              </span>
            )}

            <Link
              href="/onboarding"
              className="rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
            >
              Profile
            </Link>

            <Button
              size="sm"
              variant="outline"
              onClick={handleSignOut}
              className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:border-white/55 shadow-none"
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
            ? "page-surface mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
            : "page-surface page-surface-glass mx-auto my-5 w-full max-w-6xl flex-1 rounded-3xl border border-white/20 bg-slate-900/50 px-4 py-5 shadow-xl backdrop-blur-2xl sm:my-7 sm:px-6 sm:py-7"
        }
      >
        {children}
      </main>

      {/* Mobile Bottom Frosted Nav */}
      {navItems.length > 0 && (
        <nav
          aria-label="Mobile workspace"
          className="fixed bottom-0 inset-x-0 z-30 flex sm:hidden gap-1 overflow-x-auto border-t border-white/15 bg-[#0B1F35]/90 backdrop-blur-xl px-2 py-1.5 shadow-[0_-8px_28px_rgba(5,16,28,0.45)]"
        >
          {navItems.map((item) => {
            const active = pathname === item.href;
            const isRegEntities = item.href === "/admin/users";
            return (
              <Link
                key={item.href}
                href={item.href}
                className={[
                  "flex-1 shrink-0 rounded-xl px-2.5 py-2 text-center text-[11px] font-medium whitespace-nowrap transition-colors",
                  isRegEntities ? "border border-red-500" : "",
                  active
                    ? "bg-white text-[#102D49]"
                    : "text-[#DCEAF5]/85 hover:bg-white/10 hover:text-white",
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
