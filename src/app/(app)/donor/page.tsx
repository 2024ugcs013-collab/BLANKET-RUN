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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/20 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            {data?.donor?.name ? `Welcome, ${data.donor.name}` : "My Donation Pickups"}
          </h1>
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="p-4 sm:p-5 bg-[#DCEAF5]/90 border-white/60">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Active Pickups
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
            {activeCount}
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Dropped at Hub
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
            {completedCount}
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Units Donated
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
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
        <Card className="text-center py-12 space-y-3 border-dashed border-white/60 bg-white/88">
          <p className="text-base font-semibold text-[#102D49]">
            No pickup requests yet
          </p>
          <Link href="/donor/new" className="inline-block pt-1">
            <Button variant="primary">Create Pickup</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-3">
          {pickups.map((pickup) => (
            <Link
              key={pickup.pickupId}
              href={`/donor/pickups/${pickup.pickupId}`}
              className="block group"
            >
              <Card className="transition-all group-hover:border-[#102D49]/45 group-hover:shadow-[0_6px_20px_-8px_rgba(16,45,73,0.12)]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#102D49]">
                        {formatItemsSummary(pickup.items)}
                      </span>
                      <StatusBadge kind="pickup" value={pickup.status} />
                    </div>
                    <p className="text-xs text-[#52677C] truncate">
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

                  <span className="text-xs font-medium text-[#102D49] group-hover:underline">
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
