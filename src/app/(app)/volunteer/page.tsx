"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/amplify-client";
import {
  formatCountdown,
  formatIstDateTime,
  formatItemsSummary,
} from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { useVolunteerLocationTracker } from "@/hooks/useVolunteerLocationTracker";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { VolunteerTasksData } from "@/types/api";

function VolunteerDashboardContent() {
  const { user } = useAuthRole();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const locationTracker = useVolunteerLocationTracker();

  const fetcher = useCallback(async () => {
    return apiClient.listVolunteerTasks({ volunteerId: user?.sub });
  }, [user?.sub]);

  const { data, loading, refreshing, error, refresh } =
    useRealtimeChannel<VolunteerTasksData>(
      user?.sub ? (`vol:${user.sub}:tasks` as const) : null,
      fetcher,
      { enabled: Boolean(user?.sub) }
    );

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const volunteer = data?.volunteer;
  const pickups = data?.pickups ?? [];
  const claims = data?.claims ?? [];

  const activePickups = pickups.filter((p) =>
    ["ACCEPTED", "AWAITING_OTP", "CONFIRMED"].includes(p.status)
  );
  const activeClaims = claims.filter((c) =>
    ["CLAIMED", "PICKED_UP"].includes(c.status)
  );
  const pastItemsCount =
    pickups.filter((p) => p.status === "DROPPED_OFF").length +
    claims.filter((c) => c.status === "DELIVERED").length;

  const capTotal = volunteer?.vehicleCapacityUnits ?? 40;
  const capRem = volunteer?.remainingCapacity ?? capTotal;
  const capUsed = Math.max(0, capTotal - capRem);
  const capPct = Math.min(100, Math.round((capUsed / Math.max(1, capTotal)) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/20 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            {volunteer?.name ? `Hi, ${volunteer.name}` : "My Field Runs"}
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
          <Link href="/volunteer/discover">
            <Button variant="primary">Discover Nearby</Button>
          </Link>
        </div>
      </div>

      {/* Vehicle Capacity & Active Pickups Meter */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="md:col-span-2 space-y-3 bg-[#DCEAF5]/90 border-white/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
                Vehicle Capacity
              </p>
              <p className="mt-1 text-2xl font-semibold text-[#102D49] tabular-nums">
                {capRem}{" "}
                <span className="text-sm font-normal text-[#52677C]">
                  / {capTotal} units remaining
                </span>
              </p>
            </div>
            <span className="rounded-full border border-[#C6DAEB] bg-white px-3 py-1 text-xs font-medium text-[#102D49] tabular-nums">
              {capUsed} units loaded
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white border border-[#D8E3EC]">
            <div
              className="h-full bg-[#102D49] transition-all"
              style={{ width: `${capPct}%` }}
            />
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
              Active Pickups & Claims
            </p>
            <p className="mt-1.5 text-2xl font-semibold text-[#102D49] tabular-nums">
              {volunteer?.activePickups ?? activePickups.length}
              <span className="text-sm font-normal text-[#52677C]">
                {" "}/ {volunteer?.maxActivePickups ?? 3}
              </span>
            </p>
          </div>
          <p className="text-xs text-[#52677C] mt-2 tabular-nums">
            {activeClaims.length} claims · {pastItemsCount} completed
          </p>
        </Card>
      </div>

      {/* Live Location Sharing */}
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#102D49]">
              Live Location Sharing
            </p>
            <span
              className={[
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                locationTracker.tracking
                  ? "border-[#BBF7D0] bg-[#F2FBF5] text-[#165532]"
                  : "border-[#D8E3EC] bg-[#EDF4FA] text-[#52677C]",
              ].join(" ")}
            >
              <span
                className={[
                  "h-1.5 w-1.5 rounded-full",
                  locationTracker.tracking ? "bg-[#165532]" : "bg-[#A9BDCF]",
                ].join(" ")}
              />
              {locationTracker.tracking
                ? locationTracker.syncing
                  ? "Syncing…"
                  : "Active"
                : "Paused"}
            </span>
          </div>
          <p className="text-xs text-[#52677C]">
            {locationTracker.lastCoords
              ? `Location updated${locationTracker.lastSentAt ? ` · ${formatIstDateTime(locationTracker.lastSentAt)}` : ""}`
              : volunteer?.locationUpdatedAt
                ? `Last updated · ${formatIstDateTime(volunteer.locationUpdatedAt)}`
                : "Not sharing location yet."}
          </p>
          {locationTracker.error && (
            <p className="text-xs font-medium text-[#B91C1C]">
              {locationTracker.error}
            </p>
          )}
        </div>

        <Button
          type="button"
          size="sm"
          variant={locationTracker.tracking ? "outline" : "secondary"}
          onClick={
            locationTracker.tracking
              ? locationTracker.stop
              : locationTracker.start
          }
        >
          {locationTracker.tracking ? "Stop Sharing" : "Share Live Location"}
        </Button>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="space-y-3">
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Active Donor Pickups */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                My Pickups ({activePickups.length})
              </h2>
              <Link
                href="/volunteer/discover?tab=PICKUP"
                className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
              >
                Find pickups →
              </Link>
            </div>

            {activePickups.length === 0 ? (
              <Card className="text-center py-8 text-sm text-[#52677C] border-dashed border-white/60 bg-white/88">
                No active pickups.
              </Card>
            ) : (
              activePickups.map((pickup) => (
                <Link
                  key={pickup.pickupId}
                  href={`/volunteer/pickups/${pickup.pickupId}`}
                  className="block group"
                >
                  <Card className="transition-all group-hover:border-[#102D49]/45 group-hover:shadow-[0_6px_20px_-8px_rgba(16,45,73,0.12)]">
                    <div className="flex items-start justify-between gap-3">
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
                        <p className="text-[11px] text-[#52677C]">
                          Hub {pickup.collectionPointId} · Updated{" "}
                          {formatIstDateTime(pickup.updatedAt)}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-[#102D49] group-hover:underline shrink-0">
                        Open →
                      </span>
                    </div>
                  </Card>
                </Link>
              ))
            )}
          </section>

          {/* Active Shelter Claims */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                My Deliveries ({activeClaims.length})
              </h2>
              <Link
                href="/volunteer/discover?tab=REQ"
                className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
              >
                Find requests →
              </Link>
            </div>

            {activeClaims.length === 0 ? (
              <Card className="text-center py-8 text-sm text-[#52677C] border-dashed border-white/60 bg-white/88">
                No active deliveries.
              </Card>
            ) : (
              activeClaims.map((claim) => {
                const cd = formatCountdown(claim.claimExpiresAt * 1000, nowMs);
                return (
                  <Link
                    key={claim.claimId}
                    href={`/volunteer/claims/${claim.claimId}`}
                    className="block group"
                  >
                    <Card className="transition-all group-hover:border-[#102D49]/45 group-hover:shadow-[0_6px_20px_-8px_rgba(16,45,73,0.12)]">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#102D49]">
                              {claim.snapshot.shelterName}
                            </span>
                            <StatusBadge kind="claim" value={claim.status} />
                            <StatusBadge
                              kind="urgency"
                              value={claim.snapshot.urgency}
                            />
                          </div>
                          <p className="text-xs text-[#52677C]">
                            {formatItemsSummary(claim.items)} · From{" "}
                            {claim.snapshot.collectionPointName}
                          </p>
                          {claim.status === "CLAIMED" && (
                            <p className="text-[11px] font-medium text-[#7A5616] tabular-nums">
                              {cd.expired
                                ? "Reservation expired"
                                : `Hub hold expires in ${cd.label}`}
                            </p>
                          )}
                        </div>
                        <span className="text-xs font-medium text-[#102D49] group-hover:underline shrink-0">
                          Manage →
                        </span>
                      </div>
                    </Card>
                  </Link>
                );
              })
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default function VolunteerDashboardPage() {
  return (
    <RoleGuard allowedRoles={["Volunteer"]}>
      <VolunteerDashboardContent />
    </RoleGuard>
  );
}
