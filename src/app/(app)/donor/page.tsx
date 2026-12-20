"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/amplify-client";
import { parseDomainError } from "@/lib/auth-helpers";
import {
  formatIstDateTime,
  formatItemsSummary,
  sumItems,
} from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { RoleGuard } from "@/components/auth/RoleGuard";
import {
  getDefaultPickupSlotValue,
  PickupSlotPicker,
  resolvePickupSlotValue,
  type PickupSlotValue,
} from "@/components/forms/PickupSlotPicker";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { DonorDashboardData, PickupRequest } from "@/types/api";

function DonorDashboardContent() {
  const { user } = useAuthRole();
  const [rescheduleTarget, setRescheduleTarget] =
    useState<PickupRequest | null>(null);
  const [slotValue, setSlotValue] = useState<PickupSlotValue>(() =>
    getDefaultPickupSlotValue()
  );
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [rescheduleNotice, setRescheduleNotice] = useState<string | null>(null);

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
  const timedOutPickups = pickups.filter(
    (p) => p.status === "OPEN" && p.isTimedOut === true
  );
  const openRescheduleModal = (pickup: PickupRequest) => {
    setRescheduleTarget(pickup);
    setSlotValue(getDefaultPickupSlotValue());
    setRescheduleError(null);
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget) return;
    const resolved = resolvePickupSlotValue(slotValue);
    if (!resolved || !resolved.isValid) {
      setRescheduleError(
        "Please pick an upcoming date and 2-hour meetup slot."
      );
      return;
    }

    setRescheduling(true);
    setRescheduleError(null);
    try {
      const updated = await apiClient.reschedulePickupRequest({
        pickupId: rescheduleTarget.pickupId,
        availabilitySlot: resolved.availabilitySlot,
        slotStartAt: resolved.slotStartAt,
        slotEndAt: resolved.slotEndAt,
      });
      setRescheduleTarget(null);
      setRescheduleNotice(
        `Pickup ${updated.pickupId} rescheduled to ${updated.availabilitySlot}. ${
          updated.isActivate
            ? "It is active right now for nearby volunteers!"
            : "We'll automatically activate it 2 hours before your slot."
        }`
      );
      await refresh();
    } catch (err) {
      setRescheduleError(parseDomainError(err).message);
    } finally {
      setRescheduling(false);
    }
  };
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

      {rescheduleNotice && (
        <Alert tone="success" title="Pickup Rescheduled">
          {rescheduleNotice}
        </Alert>
      )}

      {timedOutPickups.length > 0 && (
        <div className="rounded-2xl border border-[#F3D0A4] bg-[#FFF8EE] p-5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#92400E]">
                {timedOutPickups.length === 1
                  ? "We're really sorry — your pickup window timed out"
                  : `We're really sorry — ${timedOutPickups.length} pickup windows timed out`}
              </h2>
              <p className="mt-1 text-xs text-[#78350F]">
                No volunteer could reach the pickup before the scheduled slot
                ended, so the request has been paused. Pick a new convenient
                2-hour slot below whenever you&apos;re ready.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {timedOutPickups.map((p) => (
              <div
                key={p.pickupId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#F3D0A4]/80 bg-white p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#92400E]">
                      {p.pickupId}
                    </span>
                    <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-bold text-[#B45309]">
                      Timed Out · Inactive
                    </span>
                    <span className="text-xs font-semibold text-[#0F2C2E]">
                      {formatItemsSummary(p.items)}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569]">
                    {p.timeoutMessage ||
                      `We're truly sorry — no volunteer was able to pick up your donation${
                        p.availabilitySlot ? ` for ${p.availabilitySlot}` : ""
                      } before the meetup window closed.`}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Missed window: {p.availabilitySlot || "Scheduled window"}{" "}
                    · {p.pickupAddress}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button size="sm" onClick={() => openRescheduleModal(p)}>
                    Reschedule Pickup
                  </Button>
                  <Link href={`/donor/pickups/${p.pickupId}`}>
                    <Button size="sm" variant="outline">
                      View Details
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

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
                          <span
                            className={[
                              "ml-1.5",
                              pickup.isTimedOut
                                ? "text-[#B45309]"
                                : "text-[#64748B]",
                            ].join(" ")}
                          >
                            {pickup.isTimedOut
                              ? "· Timed out (apology & reschedule needed)"
                              : pickup.isActivate === false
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
                    {pickup.status === "OPEN" && pickup.isTimedOut
                      ? "Reschedule →"
                      : ["OPEN", "ACCEPTED", "AWAITING_OTP"].includes(
                            pickup.status
                          )
                        ? "View OTP →"
                        : "Track →"}
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => {
          if (!rescheduling) setRescheduleTarget(null);
        }}
        title="Reschedule Pickup Slot"
        description={
          rescheduleTarget
            ? `Choose a new 2-hour meetup window for ${formatItemsSummary(rescheduleTarget.items)} (${rescheduleTarget.pickupId}).`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={rescheduling}
              onClick={() => setRescheduleTarget(null)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              loading={rescheduling}
              onClick={() => void handleConfirmReschedule()}
            >
              Save New Time Slot
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {rescheduleError && <Alert tone="error">{rescheduleError}</Alert>}
          <p className="text-sm text-[#475569]">
            Thank you for hanging in there with us! Once you save a new slot, we
            will reactivate your request 2 hours beforehand (or right away if
            your slot starts within 2 hours).
          </p>
          <PickupSlotPicker
            value={slotValue}
            onChange={setSlotValue}
            title="New Availability to Meet Volunteer"
          />
        </div>
      </Modal>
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
