"use client";

import React, { useCallback } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/amplify-client";
import {
  formatIstDateTime,
  formatItemsSummary,
  sumItems,
} from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { DonorDashboardData } from "@/types/api";

function DonorDashboardContent() {
  const { user } = useAuthRole();

  const fetcher = useCallback(async () => {
    return apiClient.getDonorDashboard({ donorId: user?.sub });
  }, [user?.sub]);

  const { data, loading, error, refresh, refreshing } =
    useRealtimeChannel<DonorDashboardData>(
      user?.sub ? (`donor:${user.sub}:pickups` as const) : null,
      fetcher,
      { enabled: Boolean(user?.sub) }
    );

  const pickups = data?.pickups ?? [];
  const activeCount = pickups.filter((p) =>
    ["OPEN", "ACCEPTED", "AWAITING_OTP", "CONFIRMED"].includes(p.status)
  ).length;
  const completedCount = pickups.filter((p) => p.status === "DROPPED_OFF").length;
  const totalUnits = pickups
    .filter((p) => p.status !== "CANCELLED")
    .reduce(
      (acc, p) => acc + sumItems(p.items),
      0
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9531E]">
            Donor Workspace
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2C2E]">
            {data?.donor?.name ? `Welcome, ${data.donor.name}` : "My Donation Pickups"}
          </h1>
          <p className="text-sm text-[#5B6472]">
            Schedule doorstep pickups and share handover OTPs with verified
            volunteers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={refreshing}
            onClick={() => void refresh()}
          >
            Refresh
          </Button>
          <Link href="/donor/new">
            <Button variant="primary">+ New Pickup</Button>
          </Link>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">Active Pickups</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F2C2E] tabular-nums">
            {activeCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">Dropped at Hub</p>
          <p className="mt-1 text-2xl font-extrabold text-[#15803D] tabular-nums">
            {completedCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">Units Donated</p>
          <p className="mt-1 text-2xl font-extrabold text-[#D9531E] tabular-nums">
            {totalUnits}
          </p>
        </Card>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="space-y-3">
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
        </div>
      ) : pickups.length === 0 ? (
        <Card className="text-center py-10 space-y-3">
          <p className="text-base font-bold text-[#0F2C2E]">
            No pickup requests yet
          </p>
          <p className="text-sm text-[#5B6472] max-w-md mx-auto">
            Ready to donate blankets, jackets, sweaters, or warm socks? Create
            a pickup request and a nearby volunteer will collect it.
          </p>
          <Link href="/donor/new" className="inline-block pt-1">
            <Button variant="primary">Schedule Your First Pickup</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-3">
          {pickups.map((pickup) => (
            <Link
              key={pickup.pickupId}
              href={`/donor/pickups/${pickup.pickupId}`}
              className="block"
            >
              <Card className="transition-colors hover:border-[#0F3D3E]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#0F2C2E]">
                        {formatItemsSummary(pickup.items)}
                      </span>
                      <StatusBadge kind="pickup" value={pickup.status} />
                    </div>
                    <p className="text-xs text-[#5B6472] truncate">
                      {pickup.pickupAddress}
                    </p>
                    {pickup.availabilitySlot && (
                      <p className="text-xs font-semibold text-[#0F3D3E]">
                        Meetup: {pickup.availabilitySlot}
                        {pickup.status === "OPEN" && (
                          <span className="ml-1.5 text-[#64748B]">
                            {pickup.isActivate === false
                              ? "· Scheduled (activates 2h before)"
                              : `· Active (${pickup.searchRadiusKm ?? 5} km)`}
                          </span>
                        )}
                      </p>
                    )}
                    <p className="text-[11px] text-[#64748B]">
                      Created {formatIstDateTime(pickup.createdAt)} · Hub{" "}
                      <span className="font-semibold text-[#0F2C2E]">
                        {pickup.collectionPointId}
                      </span>
                    </p>
                  </div>

                  <span className="text-xs font-bold text-[#0F3D3E]">
                    {["OPEN", "ACCEPTED", "AWAITING_OTP"].includes(pickup.status)
                      ? "View OTP →"
                      : "Track →"}
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DonorDashboardPage() {
  return (
    <RoleGuard allowedRoles={["Donor"]}>
      <DonorDashboardContent />
    </RoleGuard>
  );
}
