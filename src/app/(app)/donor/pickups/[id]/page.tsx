"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import {
  CANCELLABLE_PICKUP_STATUSES,
  PICKUP_STATUS_META,
} from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import {
  formatCountdown,
  formatIstDateTime,
  formatItemsSummary,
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
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { DemoOtpNotification, PickupRequest } from "@/types/api";

function DonorPickupDetailContent() {
  const params = useParams<{ id: string }>();
  const pickupId = params.id;
  const { user } = useAuthRole();

  const [demoOtp, setDemoOtp] = useState<DemoOtpNotification | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false);
  const [slotValue, setSlotValue] = useState<PickupSlotValue>(() =>
    getDefaultPickupSlotValue()
  );
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleNotice, setRescheduleNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetcher = useCallback(async () => {
    return apiClient.getPickupById({ donorId: user?.sub, pickupId });
  }, [user?.sub, pickupId]);

  const {
    data: pickup,
    loading,
    error,
    refresh,
  } = useRealtimeChannel<PickupRequest | null>(
    pickupId ? (`pickup:${pickupId}` as const) : null,
    fetcher,
    { enabled: Boolean(pickupId && user?.sub) }
  );

  useEffect(() => {
    let active = true;
    const pickupStatus = pickup?.status;
    const currentPickupId = pickup?.pickupId;
    const shouldShowOtp =
      pickupStatus === "OPEN" ||
      pickupStatus === "ACCEPTED" ||
      pickupStatus === "AWAITING_OTP";
    async function loadOtp() {
      if (!currentPickupId || !shouldShowOtp) {
        setDemoOtp(null);
        return;
      }
      try {
        const otpRec = await apiClient.getMyDemoOtp({
          purpose: "PICKUP",
          refId: currentPickupId,
        });
        if (active) setDemoOtp(otpRec);
      } catch {
        if (active) setDemoOtp(null);
      }
    }
    void loadOtp();
    return () => {
      active = false;
    };
  }, [pickup?.pickupId, pickup?.status, pickup?.updatedAt]);

  useEffect(() => {
    if (!demoOtp) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [demoOtp]);

  const handleCancelPickup = async () => {
    if (!pickup) return;
    setCancelling(true);
    setActionError(null);
    try {
      await apiClient.cancelPickupRequest({ pickupId: pickup.pickupId });
      setCancelModalOpen(false);
      await refresh();
    } catch (err) {
      setActionError(parseDomainError(err).message);
    } finally {
      setCancelling(false);
    }
  };

  const openRescheduleModal = () => {
    setSlotValue(getDefaultPickupSlotValue());
    setActionError(null);
    setRescheduleModalOpen(true);
  };

  const handleReschedulePickup = async () => {
    if (!pickup) return;
    const resolved = resolvePickupSlotValue(slotValue);
    if (!resolved || !resolved.isValid) {
      setActionError(
        "Please pick an upcoming date and 2-hour meetup slot."
      );
      return;
    }

    setRescheduling(true);
    setActionError(null);
    try {
      const updated = await apiClient.reschedulePickupRequest({
        pickupId: pickup.pickupId,
        availabilitySlot: resolved.availabilitySlot,
        slotStartAt: resolved.slotStartAt,
        slotEndAt: resolved.slotEndAt,
      });
      setRescheduleModalOpen(false);
      setRescheduleNotice(
        `Pickup rescheduled to ${updated.availabilitySlot}. ${
          updated.isActivate
            ? "Your request is active now for nearby volunteers!"
            : "It will automatically activate 2 hours before your new slot."
        }`
      );
      await refresh();
    } catch (err) {
      setActionError(parseDomainError(err).message);
    } finally {
      setRescheduling(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <CardSkeleton lines={4} />
        <CardSkeleton lines={2} />
      </div>
    );
  }

  if (error || !pickup) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <Link href="/donor" className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline">
          ← Back to My Pickups
        </Link>
        {error ? (
          <Alert tone="error">{error}</Alert>
        ) : (
          <Alert tone="info" title="Pickup Not Active">
            This pickup request is no longer active. If your volunteer just
            verified the OTP, it has been logged for the admin and removed from
            the active queue.
          </Alert>
        )}
      </div>
    );
  }

  const showOtpCard =
    (pickup.status === "OPEN" && !pickup.isTimedOut) ||
    pickup.status === "ACCEPTED" ||
    pickup.status === "AWAITING_OTP";
  const hasVerifiedHandover =
    pickup.status === "AWAITING_OTP" ||
    pickup.status === "CONFIRMED" ||
    pickup.status === "DROPPED_OFF";
  const canCancel = CANCELLABLE_PICKUP_STATUSES.includes(pickup.status);
  const otpCountdown = demoOtp
    ? formatCountdown(demoOtp.expiresAt, nowMs)
    : null;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            href="/donor"
            className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
          >
            ← Back to My Pickups
          </Link>
          <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Pickup #{pickup.pickupId}
          </h1>
        </div>
        <StatusBadge kind="pickup" value={pickup.status} />
      </div>

      {actionError && <Alert tone="error">{actionError}</Alert>}

      {/* Recipient OTP Card (shown to Donor while pickup is active before confirmation) */}
      {showOtpCard && (
        <Card className="border-2 border-[#102D49] bg-[#EDF4FA]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#102D49]">
                {pickup.status === "AWAITING_OTP"
                  ? "Recipient Handover Code (Demo OTP)"
                  : "Pickup Verification OTP"}
              </p>
              <p className="text-sm text-[#52677C]">
                {pickup.status === "AWAITING_OTP"
                  ? "Read this 6-digit code to your volunteer only after confirming the verified item counts below."
                  : "Share this 6-digit code with your assigned volunteer when handing over your items."}
              </p>
            </div>
            {otpCountdown && (
              <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#102D49] border border-[#C6DAEB] tabular-nums">
                {otpCountdown.expired ? "Expired" : `Valid ${otpCountdown.label}`}
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-5 py-4 border border-[#C6DAEB]">
            <span className="text-3xl sm:text-4xl font-semibold tracking-[0.28em] text-[#102D49] tabular-nums">
              {demoOtp?.otp || "------"}
            </span>
            <span className="text-xs font-medium text-[#52677C]">
              {pickup.status === "AWAITING_OTP"
                ? "Bound to verified items"
                : "Refreshed on handover"}
            </span>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Pickup Status & Details</CardTitle>
            <CardDescription>
              {PICKUP_STATUS_META[pickup.status].description}
            </CardDescription>
          </div>
        </CardHeader>

        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Donation Items
            </dt>
            <dd className="mt-0.5 font-semibold text-[#102D49]">
              {formatItemsSummary(pickup.items)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Verified Handover Items
            </dt>
            <dd className="mt-0.5 font-semibold text-[#102D49]">
              {hasVerifiedHandover && pickup.items
                ? formatItemsSummary(pickup.items)
                : "Pending volunteer arrival"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Pickup Address
            </dt>
            <dd className="mt-0.5 text-[#102D49]">{pickup.pickupAddress}</dd>
          </div>
          {pickup.status === "OPEN" && (
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">
                Pickup Broadcast Status
              </dt>
              <dd className="mt-0.5 font-semibold text-[#1E293B]">
                {pickup.isTimedOut
                  ? "Timed out — paused until you reschedule a new slot"
                  : pickup.isActivate === false
                    ? "Scheduled — activates 2h before meetup"
                    : `Active — searching within ${pickup.searchRadiusKm ?? 5} km`}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Collection Hub
            </dt>
            <dd className="mt-0.5 font-medium text-[#102D49]">
              {pickup.collectionPointId}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Assigned Volunteer
            </dt>
            <dd className="mt-0.5 text-[#102D49]">
              {pickup.volunteerId || "Waiting for volunteer"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Last Updated
            </dt>
            <dd className="mt-0.5 text-[#102D49]">
              {formatIstDateTime(pickup.updatedAt)}
            </dd>
          </div>
        </dl>

        {rescheduleNotice && (
          <div className="mt-5">
            <Alert tone="success" title="Pickup Rescheduled">
              {rescheduleNotice}
            </Alert>
          </div>
        )}

        {pickup.status === "OPEN" && pickup.isTimedOut && (
          <div className="mt-5">
            <Alert tone="warning" title="We're Sorry — Pickup Window Timed Out">
              <p>
                {pickup.timeoutMessage ||
                  "We're truly sorry — no volunteer was able to pick up your donation before the meetup window closed. Please choose a new convenient time slot so we can notify nearby volunteers!"}
              </p>
              <div className="mt-3">
                <Button size="sm" onClick={openRescheduleModal}>
                  Reschedule Pickup
                </Button>
              </div>
            </Alert>
          </div>
        )}

        {(canCancel || pickup.status === "OPEN") && (
          <div className="mt-6 border-t border-[#F0EAE0] pt-4 flex flex-wrap justify-end gap-2">
            {pickup.status === "OPEN" && (
              <Button
                variant="outline"
                size="sm"
                onClick={openRescheduleModal}
              >
                Reschedule Time Slot
              </Button>
            )}
            {canCancel && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setCancelModalOpen(true)}
              >
                Cancel Pickup Request
              </Button>
            )}
          </div>
        )}
      </Card>

      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancel Pickup Request?"
        description="This will unassign any waiting volunteer and mark the pickup as cancelled."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCancelModalOpen(false)}
            >
              Keep Pickup
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={cancelling}
              onClick={() => void handleCancelPickup()}
            >
              Confirm Cancel
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#52677C]">
          Pickup <strong>{pickup.pickupId}</strong> ({formatItemsSummary(pickup.items)}) can only be cancelled before OTP confirmation.
        </p>
      </Modal>

      <Modal
        open={rescheduleModalOpen}
        onClose={() => {
          if (!rescheduling) setRescheduleModalOpen(false);
        }}
        title="Reschedule Pickup Slot"
        description={`Select a new date and 2-hour meetup window for pickup ${pickup.pickupId}.`}
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={rescheduling}
              onClick={() => setRescheduleModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              loading={rescheduling}
              onClick={() => void handleReschedulePickup()}
            >
              Save New Time Slot
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {actionError && <Alert tone="error">{actionError}</Alert>}
          <p className="text-sm text-[#475569]">
            We appreciate your patience! Pick a fresh 2-hour window and
            we&apos;ll automatically bring your request back into the volunteer
            queue.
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

export default function DonorPickupDetailPage() {
  return (
    <RoleGuard allowedRoles={["Donor"]}>
      <DonorPickupDetailContent />
    </RoleGuard>
  );
}
