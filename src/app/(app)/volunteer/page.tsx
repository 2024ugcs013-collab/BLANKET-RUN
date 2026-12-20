"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/amplify-client";
import { DELHI_CENTER } from "@/lib/constants";
import {
  formatCountdown,
  formatDistanceKm,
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
import type { NearbyItem, NearbyPickupRequest, VolunteerTasksData } from "@/types/api";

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

  const lookupLat =
    locationTracker.lastCoords?.live_lat ??
    volunteer?.live_lat ??
    DELHI_CENTER.lat;
  const lookupLng =
    locationTracker.lastCoords?.live_long ??
    volunteer?.live_long ??
    DELHI_CENTER.lng;

  const nearbyFetcher = useCallback(async () => {
    return apiClient.listNearby({
      lat: lookupLat,
      lng: lookupLng,
      prefix: "PICKUP#",
      radiusKm: 35,
    });
  }, [lookupLat, lookupLng]);

  const {
    data: nearbyPickups = [],
    refresh: refreshUrgent,
  } = useRealtimeChannel<NearbyItem[]>(
    user?.sub ? ("geo:urgent:open" as const) : null,
    nearbyFetcher,
    { enabled: Boolean(user?.sub), initialData: [] }
  );

  const urgentPickups = nearbyPickups.filter(
    (item): item is NearbyPickupRequest =>
      item.entityType === "PickupRequest" &&
      item.status === "OPEN" &&
      item.isActivate === true &&
      (!item.slotEndAt || Date.parse(item.slotEndAt) > nowMs)
  );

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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9531E]">
            Volunteer Field Console
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2C2E]">
            {volunteer?.name ? `Hi, ${volunteer.name}` : "My Field Runs"}
          </h1>
          <p className="text-sm text-[#5B6472]">
            Manage donor pickups, hub reservations, and verified shelter deliveries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={refreshing}
            onClick={() => {
              void refresh();
              void refreshUrgent();
            }}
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
        <Card className="md:col-span-2 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Vehicle Capacity Meter
              </p>
              <p className="mt-0.5 text-xl font-extrabold text-[#0F2C2E] tabular-nums">
                {capRem}{" "}
                <span className="text-sm font-medium text-[#64748B]">
                  / {capTotal} units remaining
                </span>
              </p>
            </div>
            <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#065F46]">
              {capUsed} units loaded
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-[#EFE8DC]">
            <div
              className="h-full bg-[#0F3D3E] transition-all"
              style={{ width: `${capPct}%` }}
            />
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Active Pickups & Claims
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#0F2C2E] tabular-nums">
              {volunteer?.activePickups ?? activePickups.length}{" "}
              <span className="text-sm font-medium text-[#64748B]">
                / {volunteer?.maxActivePickups ?? 3} pickups
              </span>
            </p>
          </div>
          <p className="text-xs text-[#64748B] mt-2">
            {activeClaims.length} active claims · {pastItemsCount} completed runs
          </p>
        </Card>
      </div>

      {/* Live Location Sharing */}
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F3D3E]">
              Live Location Sharing
            </p>
            <span
              className={[
                "rounded-full px-2 py-0.5 text-[11px] font-bold",
                locationTracker.tracking
                  ? "bg-[#DCFCE7] text-[#166534]"
                  : "bg-[#F1F5F9] text-[#475569]",
              ].join(" ")}
            >
              {locationTracker.tracking
                ? locationTracker.syncing
                  ? "Syncing…"
                  : "Active"
                : "Paused"}
            </span>
          </div>
          <p className="text-xs text-[#5B6472] tabular-nums">
            {locationTracker.lastCoords
              ? `Synced ${locationTracker.lastCoords.live_lat.toFixed(5)}, ${locationTracker.lastCoords.live_long.toFixed(5)}${locationTracker.lastSentAt ? ` · ${formatIstDateTime(locationTracker.lastSentAt)}` : ""}`
              : volunteer?.live_lat != null && volunteer?.live_long != null
                ? `Last saved ${volunteer.live_lat.toFixed(5)}, ${volunteer.live_long.toFixed(5)}${volunteer.locationUpdatedAt ? ` · ${formatIstDateTime(volunteer.locationUpdatedAt)}` : ""}`
                : "Updates every 20s or after moving 50m while active."}
          </p>
          {locationTracker.error && (
            <p className="text-xs font-medium text-[#DC2626]">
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

      {urgentPickups.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2]/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                Active Pickup Queue · Within 2 Hours
              </p>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0F2C2E]">
                Activated Donor Pickups ({urgentPickups.length})
              </h2>
            </div>
            <Link
              href="/volunteer/discover?tab=PICKUP"
              className="text-xs font-bold text-[#B91C1C] hover:underline"
            >
              View all open pickups →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {urgentPickups.map((pickup) => (
              <Link
                key={pickup.pickupId}
                href={`/volunteer/pickups/${pickup.pickupId}?donorId=${encodeURIComponent(pickup.donorId)}`}
                className="block"
              >
                <Card className="border-[#FCA5A5] hover:border-[#B91C1C] transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-extrabold text-[#B91C1C]">
                          Active · {pickup.searchRadiusKm ?? 5} km
                        </span>
                        <span className="text-sm font-bold text-[#0F2C2E]">
                          {formatItemsSummary(pickup.items)}
                        </span>
                      </div>
                      <p className="text-xs text-[#5B6472] truncate">
                        {pickup.pickupAddress}
                      </p>
                      {pickup.availabilitySlot && (
                        <p className="text-xs font-semibold text-[#C2410C]">
                          Meetup: {pickup.availabilitySlot}
                        </p>
                      )}
                      <p className="text-[11px] text-[#64748B]">
                        {formatDistanceKm(pickup.distanceKm)} away · Hub{" "}
                        {pickup.collectionPointId}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#B91C1C] shrink-0">
                      Accept →
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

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
              <h2 className="text-lg font-extrabold text-[#0F2C2E]">
                Assigned Donor Pickups ({activePickups.length})
              </h2>
              <Link
                href="/volunteer/discover?tab=PICKUP"
                className="text-xs font-bold text-[#D9531E] hover:underline"
              >
                Find pickups →
              </Link>
            </div>

            {activePickups.length === 0 ? (
              <Card className="text-center py-8 text-sm text-[#64748B]">
                No active donor pickups assigned. Browse open pickups nearby.
              </Card>
            ) : (
              activePickups.map((pickup) => (
                <Link
                  key={pickup.pickupId}
                  href={`/volunteer/pickups/${pickup.pickupId}`}
                  className="block"
                >
                  <Card className="hover:border-[#0F3D3E] transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#0F2C2E]">
                            {formatItemsSummary(pickup.items)}
                          </span>
                          <StatusBadge kind="pickup" value={pickup.status} />
                        </div>
                        <p className="text-xs text-[#5B6472] truncate">
                          {pickup.pickupAddress}
                        </p>
                        {pickup.availabilitySlot && (
                          <p className="text-xs font-semibold text-[#0F3D3E]">
                            Donor available: {pickup.availabilitySlot}
                          </p>
                        )}
                        <p className="text-[11px] text-[#64748B]">
                          Hub {pickup.collectionPointId} · Updated{" "}
                          {formatIstDateTime(pickup.updatedAt)}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-[#0F3D3E] shrink-0">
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
              <h2 className="text-lg font-extrabold text-[#0F2C2E]">
                Shelter Delivery Claims ({activeClaims.length})
              </h2>
              <Link
                href="/volunteer/discover?tab=REQ"
                className="text-xs font-bold text-[#D9531E] hover:underline"
              >
                Find requests →
              </Link>
            </div>

            {activeClaims.length === 0 ? (
              <Card className="text-center py-8 text-sm text-[#64748B]">
                No active shelter claims. Claim an open shelter request to
                deliver reserved hub stock.
              </Card>
            ) : (
              activeClaims.map((claim) => {
                const cd = formatCountdown(claim.claimExpiresAt * 1000, nowMs);
                return (
                  <Link
                    key={claim.claimId}
                    href={`/volunteer/claims/${claim.claimId}`}
                    className="block"
                  >
                    <Card className="hover:border-[#0F3D3E] transition-colors">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#0F2C2E]">
                              {claim.snapshot.shelterName}
                            </span>
                            <StatusBadge kind="claim" value={claim.status} />
                            <StatusBadge
                              kind="urgency"
                              value={claim.snapshot.urgency}
                            />
                          </div>
                          <p className="text-xs text-[#5B6472]">
                            {formatItemsSummary(claim.items)} · From{" "}
                            {claim.snapshot.collectionPointName}
                          </p>
                          {claim.status === "CLAIMED" && (
                            <p className="text-[11px] font-bold text-[#B45309] tabular-nums">
                              {cd.expired
                                ? "Reservation expired"
                                : `Hub hold expires in ${cd.label}`}
                            </p>
                          )}
                        </div>
                        <span className="text-xs font-bold text-[#0F3D3E] shrink-0">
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
