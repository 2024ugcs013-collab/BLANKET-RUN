"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/amplify-client";
import { parseDomainError } from "@/lib/auth-helpers";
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
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { Claim, NearbyItem, NearbyPickupRequest, VolunteerTasksData } from "@/types/api";

function VolunteerDashboardContent() {
  const { user } = useAuthRole();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [departureClaim, setDepartureClaim] = useState<Claim | null>(null);
  const [markingDeparture, setMarkingDeparture] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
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

  const handleConfirmDeparture = async () => {
    if (!departureClaim) return;
    setMarkingDeparture(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiClient.markPickedUp({ claimId: departureClaim.claimId });
      setActionNotice(
        `Marked departed from ${departureClaim.snapshot.collectionPointName} for ${departureClaim.snapshot.shelterName}. The shelter is now restricted to decrease-only mid-route changes.`
      );
      setDepartureClaim(null);
      await refresh();
    } catch (err) {
      setActionError(parseDomainError(err).message);
    } finally {
      setMarkingDeparture(false);
    }
  };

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

      {/* Active Pickups & Claims Meter */}
      <Card className="flex flex-wrap items-center justify-between gap-4 bg-[#DCEAF5]/90 border-white/60">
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
        <p className="text-xs font-medium text-[#52677C] tabular-nums">
          {activeClaims.length} claims · {pastItemsCount} completed
        </p>
      </Card>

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

      {actionNotice && <Alert tone="success">{actionNotice}</Alert>}
      {(error || actionError) && (
        <Alert tone="error">{error || actionError}</Alert>
      )}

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
                        {pickup.availabilitySlot && (
                          <p className="text-xs font-semibold text-[#102D49]">
                            Donor available: {pickup.availabilitySlot}
                          </p>
                        )}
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
                  <Card
                    key={claim.claimId}
                    className="transition-all hover:border-[#102D49]/45 hover:shadow-[0_6px_20px_-8px_rgba(16,45,73,0.12)]"
                  >
                    <Link
                      href={`/volunteer/claims/${claim.claimId}`}
                      className="block group"
                    >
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
                    </Link>

                    {claim.status === "CLAIMED" && (
                      <div className="mt-3 border-t border-[#EDF4FA] pt-2.5">
                        <label className="inline-flex items-center gap-2 rounded-lg border border-[#C6DAEB] bg-[#F8FBFF] px-2.5 py-1.5 text-[11px] font-medium text-[#102D49] hover:bg-[#EDF4FA] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={false}
                            onChange={() => {
                              setActionError(null);
                              setDepartureClaim(claim);
                            }}
                            className="h-3.5 w-3.5 rounded accent-[#102D49] cursor-pointer"
                          />
                          <span>
                            Departed from collection point (locks shelter
                            increases)
                          </span>
                        </label>
                      </div>
                    )}

                    {claim.status === "PICKED_UP" && (
                      <div className="mt-3 border-t border-[#EDF4FA] pt-2.5">
                        <p className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/30 bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-medium text-[#92400E]">
                          ✓ Departed · shelter decrease-only
                        </p>
                      </div>
                    )}
                  </Card>
                );
              })
            )}
          </section>
        </div>
      )}

      <Modal
        open={Boolean(departureClaim)}
        onClose={() => {
          if (!markingDeparture) setDepartureClaim(null);
        }}
        title="Confirm Departure from Collection Point?"
        description="This marks the items as picked up and restricts the shelter from increasing their requested needs mid-delivery."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={markingDeparture}
              onClick={() => setDepartureClaim(null)}
            >
              Not Yet
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={markingDeparture}
              onClick={() => void handleConfirmDeparture()}
            >
              Confirm Departed
            </Button>
          </>
        }
      >
        {departureClaim && (
          <p className="text-sm text-[#52677C]">
            Confirm that you have departed from{" "}
            <strong className="text-[#102D49]">
              {departureClaim.snapshot.collectionPointName}
            </strong>{" "}
            with{" "}
            <strong className="text-[#102D49]">
              {formatItemsSummary(departureClaim.items)}
            </strong>{" "}
            for{" "}
            <strong className="text-[#102D49]">
              {departureClaim.snapshot.shelterName}
            </strong>
            . After this, the shelter can only decrease quantities — increasing
            needs will be locked.
          </p>
        )}
      </Modal>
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
