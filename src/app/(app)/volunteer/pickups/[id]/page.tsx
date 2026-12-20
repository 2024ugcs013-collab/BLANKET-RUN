"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { OTP_CONFIG } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { formatIstDateTime, formatItemsSummary, sumItems } from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { useIdempotentMutation } from "@/hooks/useIdempotentMutation";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { ItemLineEditor } from "@/components/forms/ItemLineEditor";
import { OtpInput } from "@/components/forms/OtpInput";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { PickupRequest, VerifyPickupOtpResult } from "@/types/api";

function VolunteerPickupDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pickupId = params.id;
  const donorIdParam = searchParams.get("donorId") ?? undefined;
  const { user } = useAuthRole();

  const otpMetaStorageKey = `sheltersync_otp_meta_PICKUP_${pickupId}`;
  const [verifiedItems, setVerifiedItems] = useState<Record<string, number>>({});
  const [initializedItems, setInitializedItems] = useState(false);
  const [otpValue, setOtpValue] = useState("");
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [resendCount, setResendCount] = useState(0);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number>(
    OTP_CONFIG.maxAttempts
  );
  const [sendingOtp, setSendingOtp] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [verifiedResult, setVerifiedResult] = useState<VerifyPickupOtpResult | null>(null);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(otpMetaStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          expiresAt?: number;
          resendCount?: number;
          attemptsRemaining?: number;
        };
        if (parsed.expiresAt && parsed.expiresAt > Date.now()) {
          setOtpExpiresAt(parsed.expiresAt);
        }
        if (typeof parsed.resendCount === "number") {
          setResendCount(parsed.resendCount);
        }
        if (typeof parsed.attemptsRemaining === "number") {
          setAttemptsRemaining(parsed.attemptsRemaining);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [otpMetaStorageKey]);

  const fetcher = useCallback(async () => {
    return apiClient.getPickupById({ donorId: donorIdParam, pickupId });
  }, [donorIdParam, pickupId]);

  const {
    data: pickup,
    loading,
    error,
    refresh,
  } = useRealtimeChannel<PickupRequest | null>(
    pickupId ? (`pickup:${pickupId}` as const) : null,
    fetcher,
    { enabled: Boolean(pickupId) && !verifiedResult }
  );

  useEffect(() => {
    if (pickup && !initializedItems) {
      setVerifiedItems(pickup.items || {});
      setInitializedItems(true);
    }
  }, [pickup, initializedItems]);

  const acceptMutation = useIdempotentMutation(apiClient.acceptPickupRequest);
  const verifyOtpMutation = useIdempotentMutation(apiClient.verifyPickupOtp);

  const handleAccept = async () => {
    if (!pickup) return;
    setActionError(null);
    const res = await acceptMutation.mutate({
      donorId: pickup.donorId,
      pickupId: pickup.pickupId,
    });
    if (res) {
      setActionNotice("Pickup accepted! Head to the donor location.");
      await refresh();
    }
  };

  const handleSendOtp = async () => {
    if (!pickup) return;
    setActionError(null);
    setActionNotice(null);
    if (sumItems(verifiedItems) <= 0) {
      setActionError("Enter at least 1 verified item before sending OTP.");
      return;
    }
    setSendingOtp(true);
    try {
      const res = await apiClient.sendOtp({
        purpose: "PICKUP",
        refId: pickup.pickupId,
        donorId: pickup.donorId,
        items: verifiedItems,
      });
      const nextResend = resendCount + 1;
      setOtpExpiresAt(res.expiresAt);
      setResendCount(nextResend);
      setAttemptsRemaining(OTP_CONFIG.maxAttempts);
      setOtpValue("");
      try {
        window.sessionStorage.setItem(
          otpMetaStorageKey,
          JSON.stringify({
            expiresAt: res.expiresAt,
            resendCount: nextResend,
            attemptsRemaining: OTP_CONFIG.maxAttempts,
          })
        );
      } catch {
        // ignore
      }
      setActionNotice(
        "6-digit OTP sent to the donor. Ask the donor to share the code from their screen."
      );
      await refresh();
    } catch (err) {
      setActionError(parseDomainError(err).message);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!pickup) return;
    setActionError(null);
    setActionNotice(null);
    if (otpValue.trim().length !== OTP_CONFIG.length) {
      setActionError("Enter the full 6-digit OTP from the donor.");
      return;
    }
    const res = await verifyOtpMutation.mutate({
      donorId: pickup.donorId,
      pickupId: pickup.pickupId,
      otp: otpValue.trim(),
    });
    if (res) {
      try {
        window.sessionStorage.removeItem(otpMetaStorageKey);
      } catch {
        // ignore
      }
      setVerifiedResult(res);
      setActionNotice(
        "Pickup OTP verified! All details have been logged for the Admin and this pickup request has been removed from the active queue."
      );
    } else if (verifyOtpMutation.domainError?.code === "OTP_MISMATCH") {
      setAttemptsRemaining((a) => {
        const next = Math.max(0, a - 1);
        try {
          window.sessionStorage.setItem(
            otpMetaStorageKey,
            JSON.stringify({
              expiresAt: otpExpiresAt,
              resendCount,
              attemptsRemaining: next,
            })
          );
        } catch {
          // ignore
        }
        return next;
      });
    }
  };

  const handleRelease = async () => {
    if (!pickup) return;
    setReleasing(true);
    setActionError(null);
    try {
      await apiClient.releasePickup({
        donorId: pickup.donorId,
        pickupId: pickup.pickupId,
      });
      setReleaseModalOpen(false);
      router.push("/volunteer");
    } catch (err) {
      setActionError(parseDomainError(err).message);
    } finally {
      setReleasing(false);
    }
  };

  if (verifiedResult) {
    const log = verifiedResult.adminLog;
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Link
              href="/volunteer"
              className="text-xs font-bold text-[#0F3D3E] hover:underline"
            >
              ← Back to Volunteer Tasks
            </Link>
            <h1 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#0F2C2E]">
              Pickup #{verifiedResult.pickupId}
            </h1>
          </div>
          <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-extrabold text-[#166534]">
            VERIFIED & LOGGED
          </span>
        </div>

        <Alert tone="success" title="Handover Verified & Request Completed">
          The donor OTP was verified. Hub stock has been updated, all pickup details
          have been recorded in the Admin Activity Logger, and this active pickup
          request has been deleted from the queue.
        </Alert>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Logged Handover Summary</CardTitle>
              <CardDescription>
                {log?.verifiedAt
                  ? `Verified at ${formatIstDateTime(log.verifiedAt)}`
                  : "Saved in Admin Logs"}
              </CardDescription>
            </div>
          </CardHeader>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Pickup ID</dt>
              <dd className="mt-0.5 font-bold text-[#0F2C2E]">
                {verifiedResult.pickupId}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Verified Items</dt>
              <dd className="mt-0.5 font-bold text-[#0F2C2E]">
                {formatItemsSummary(log?.items || verifiedResult.items || {})}
              </dd>
            </div>
            {log?.pickupAddress && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Pickup Address</dt>
                <dd className="mt-0.5 text-[#1E293B]">{log.pickupAddress}</dd>
              </div>
            )}
            {log?.collectionPointId && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Collection Hub</dt>
                <dd className="mt-0.5 font-semibold text-[#0F2C2E]">
                  {log.collectionPointId}
                </dd>
              </div>
            )}
            {log?.donorId && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Donor ID</dt>
                <dd className="mt-0.5 text-[#1E293B]">{log.donorId}</dd>
              </div>
            )}
            {typeof log?.totalUnits === "number" && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Total Units</dt>
                <dd className="mt-0.5 font-extrabold text-[#15803D] tabular-nums">
                  {log.totalUnits}
                </dd>
              </div>
            )}
          </dl>

          <div className="mt-5 pt-4 border-t border-[#F0EAE0]">
            <Link href="/volunteer">
              <Button variant="primary" fullWidth>
                Back to My Tasks
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <CardSkeleton lines={4} />
        <CardSkeleton lines={3} />
      </div>
    );
  }

  if (error || !pickup) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <Link href="/volunteer" className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline">
          ← Back to My Tasks
        </Link>
        <Alert tone="error">{error || "Pickup not found."}</Alert>
      </div>
    );
  }

  const isAssignedToMe = Boolean(user?.sub && pickup.volunteerId === user.sub);
  const canVerify =
    isAssignedToMe &&
    (pickup.status === "ACCEPTED" || pickup.status === "AWAITING_OTP");

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            href="/volunteer"
            className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
          >
            ← Back to Volunteer Tasks
          </Link>
          <h1 className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Pickup #{pickup.pickupId}
          </h1>
        </div>
        <StatusBadge kind="pickup" value={pickup.status} />
      </div>

      {actionNotice && <Alert tone="success">{actionNotice}</Alert>}
      {(actionError || acceptMutation.error || verifyOtpMutation.error) && (
        <Alert tone="error">
          {actionError || acceptMutation.error || verifyOtpMutation.error}
        </Alert>
      )}

      {pickup.status === "OPEN" && pickup.isTimedOut ? (
        <Alert tone="warning" title="Timed Out — Awaiting Donor Reschedule">
          The meetup window ({pickup.availabilitySlot || "scheduled window"})
          expired before this request was picked up. It is paused until the
          donor chooses a new pickup time slot.
        </Alert>
      ) : (
        pickup.status === "OPEN" &&
        pickup.isActivate === false && (
          <Alert tone="info" title="Scheduled Pickup — Not Active Yet">
            This pickup activates automatically 2 hours before the donor&apos;s
            meetup slot ({pickup.availabilitySlot || "scheduled window"}).
          </Alert>
        )
      )}

      {pickup.status === "OPEN" &&
        pickup.isActivate === true &&
        (!pickup.slotEndAt || Date.parse(pickup.slotEndAt) > Date.now()) && (
          <Alert tone="warning" title="Active Pickup — Ready for Collection">
            This donor&apos;s meetup window (
            {pickup.availabilitySlot || "upcoming slot"}) is active and
            broadcasting within {pickup.searchRadiusKm ?? 5} km (expands every 5
            minutes if unclaimed).
          </Alert>
        )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Donor Pickup Details</CardTitle>
            <CardDescription>
              Destination Hub: {pickup.collectionPointId} · Created{" "}
              {formatIstDateTime(pickup.createdAt)}
            </CardDescription>
          </div>
        </CardHeader>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Pickup Address
            </dt>
            <dd className="mt-0.5 font-medium text-[#102D49]">
              {pickup.pickupAddress}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Donation Items
            </dt>
            <dd className="mt-0.5 font-semibold text-[#102D49]">
              {formatItemsSummary(pickup.items)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-[#64748B]">
              Donor Availability Slot
            </dt>
            <dd className="mt-0.5 font-semibold text-[#0F3D3E]">
              {pickup.availabilitySlot || "Flexible / Not specified"}
            </dd>
          </div>
        </dl>

        {pickup.status === "OPEN" && (
          <div className="mt-5 pt-4 border-t border-[#EDF4FA]">
            <Button
              variant="primary"
              fullWidth
              loading={acceptMutation.loading}
              disabled={
                pickup.isActivate === false || pickup.isTimedOut === true
              }
              onClick={() => void handleAccept()}
            >
              {pickup.isTimedOut
                ? "Pickup Timed Out"
                : pickup.isActivate === false
                  ? "Waiting for 2h Activation Window"
                  : "Accept This Pickup"}
            </Button>
          </div>
        )}
      </Card>

      {canVerify && (
        <Card className="space-y-5">
          <CardHeader>
            <div>
              <CardTitle>Enter Handover OTP to Verify & Complete</CardTitle>
              <CardDescription>
                Ask the donor for the 6-digit Pickup Verification OTP shown on
                their screen. Upon verification, all details are saved to Admin
                Logs and this active request is removed. If the item count
                changes, send a fresh OTP first.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="space-y-3">
            <OtpInput
              value={otpValue}
              onChange={setOtpValue}
              expiresAtMs={otpExpiresAt}
              resendCount={resendCount}
              attemptsRemaining={attemptsRemaining}
              onResend={handleSendOtp}
              resendLoading={sendingOtp}
              error={verifyOtpMutation.error}
            />

            <Button
              type="button"
              variant="primary"
              fullWidth
              loading={verifyOtpMutation.loading}
              disabled={otpValue.trim().length !== OTP_CONFIG.length}
              onClick={() => void handleVerifyOtp()}
            >
              Verify OTP, Log & Complete Pickup
            </Button>
          </div>

          <div className="space-y-3 pt-4 border-t border-[#EDF4FA]">
            <ItemLineEditor
              value={verifiedItems}
              onChange={(next) => {
                setVerifiedItems(next);
                verifyOtpMutation.resetKey();
              }}
              helperLabel="Adjust Collected Item Counts (optional — re-send OTP if changed)"
            />

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                loading={sendingOtp}
                disabled={resendCount >= OTP_CONFIG.maxResends}
                onClick={() => void handleSendOtp()}
              >
                {pickup.status === "AWAITING_OTP"
                  ? "Re-send Pickup OTP to Donor"
                  : "Refresh & Re-send OTP"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReleaseModalOpen(true)}
              >
                Release Pickup
              </Button>
            </div>
          </div>
        </Card>
      )}

      {pickup.status === "CONFIRMED" && isAssignedToMe && (
        <Alert tone="info" title="Ready for Collection Hub Drop-Off">
          Items ({formatItemsSummary(pickup.items)}) are confirmed. Bring them to{" "}
          <strong>{pickup.collectionPointId}</strong> so the Hub Admin can mark
          this run as Dropped Off.
        </Alert>
      )}

      <Modal
        open={releaseModalOpen}
        onClose={() => setReleaseModalOpen(false)}
        title="Release Pickup Back to Pool?"
        description="Another nearby volunteer will be able to accept this pickup."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReleaseModalOpen(false)}
            >
              Keep Pickup
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={releasing}
              onClick={() => void handleRelease()}
            >
              Release Pickup
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#52677C]">
          Any active OTP for pickup <strong>{pickup.pickupId}</strong> will be
          cleared.
        </p>
      </Modal>
    </div>
  );
}

export default function VolunteerPickupDetailPage() {
  return (
    <RoleGuard allowedRoles={["Volunteer"]}>
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <VolunteerPickupDetailContent />
      </Suspense>
    </RoleGuard>
  );
}
