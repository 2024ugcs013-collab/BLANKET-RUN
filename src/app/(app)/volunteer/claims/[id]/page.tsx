"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { CANCEL_REASON_LABELS, OTP_CONFIG } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import {
  formatCountdown,
  formatIstDateTime,
  formatItemsSummary,
} from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { useIdempotentMutation } from "@/hooks/useIdempotentMutation";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { OtpInput } from "@/components/forms/OtpInput";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { Claim, VerifyDeliveryOtpResult } from "@/types/api";

function VolunteerClaimDetailContent() {
  const params = useParams<{ id: string }>();
  const claimId = params.id;
  const { user } = useAuthRole();

  const otpMetaStorageKey = `sheltersync_otp_meta_DELIVERY_${claimId}`;
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [departedChecked, setDepartedChecked] = useState(false);
  const [markingPickedUp, setMarkingPickedUp] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpValue, setOtpValue] = useState("");
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [resendCount, setResendCount] = useState(0);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number>(
    OTP_CONFIG.maxAttempts
  );
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [verifiedResult, setVerifiedResult] = useState<VerifyDeliveryOtpResult | null>(null);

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
      // ignore
    }
  }, [otpMetaStorageKey]);

  const fetcher = useCallback(async () => {
    return apiClient.getClaimById({ claimId });
  }, [claimId]);

  const {
    data: claim,
    loading,
    error,
    refresh,
  } = useRealtimeChannel<Claim | null>(
    claimId ? (`claim:${claimId}` as const) : null,
    fetcher,
    { enabled: Boolean(claimId) && !verifiedResult }
  );

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const verifyDeliveryMutation = useIdempotentMutation(
    apiClient.verifyDeliveryOtp
  );
  const cancelClaimMutation = useIdempotentMutation(apiClient.cancelClaim);

  const handleMarkPickedUp = async () => {
    if (!claim) return;
    if (!departedChecked) {
      setActionError(
        "Please tick the box confirming you have departed from the collection point first."
      );
      return;
    }
    setMarkingPickedUp(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiClient.markPickedUp({ claimId: claim.claimId });
      setDepartedChecked(false);
      setActionNotice(
        "Marked as departed from the collection point! The shelter is now restricted to decrease-only changes (cannot increase needs mid-delivery). Deliver to the shelter and send the delivery OTP."
      );
      await refresh();
    } catch (err) {
      setActionError(parseDomainError(err).message);
    } finally {
      setMarkingPickedUp(false);
    }
  };

  const handleSendDeliveryOtp = async () => {
    if (!claim) return;
    setSendingOtp(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await apiClient.sendOtp({
        purpose: "DELIVERY",
        refId: claim.claimId,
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
        "6-digit delivery OTP sent to the shelter coordinator."
      );
      await refresh();
    } catch (err) {
      setActionError(parseDomainError(err).message);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyDeliveryOtp = async () => {
    if (!claim) return;
    setActionError(null);
    setActionNotice(null);
    const res = await verifyDeliveryMutation.mutate({
      claimId: claim.claimId,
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
        "Delivery verified! Stock dispatched, all details logged for Admin, and active claim removed."
      );
    } else if (verifyDeliveryMutation.domainError?.code === "OTP_MISMATCH") {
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

  const handleCancelClaim = async () => {
    if (!claim) return;
    setActionError(null);
    const res = await cancelClaimMutation.mutate({ claimId: claim.claimId });
    if (res) {
      setCancelModalOpen(false);
      setActionNotice(
        "Claim cancelled. Reserved stock and request lines have been released."
      );
      await refresh();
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
              Delivery Claim #{verifiedResult.claimId}
            </h1>
          </div>
          <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-extrabold text-[#166534]">
            VERIFIED & LOGGED
          </span>
        </div>

        <Alert tone="success" title="Delivery Verified & Claim Completed">
          The shelter delivery OTP was verified. Stock has been dispatched, all
          delivery details have been recorded in the Admin Activity Logger, and
          this active claim has been removed.
        </Alert>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Logged Delivery Summary</CardTitle>
              <CardDescription>
                {log?.verifiedAt || log?.deliveredAt
                  ? `Verified at ${formatIstDateTime(log.verifiedAt || log.deliveredAt)}`
                  : "Saved in Admin Logs"}
              </CardDescription>
            </div>
          </CardHeader>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Claim ID</dt>
              <dd className="mt-0.5 font-bold text-[#0F2C2E]">
                {verifiedResult.claimId}
              </dd>
            </div>
            {log?.shelterName && (
              <div>
                <dt className="text-xs font-semibold text-[#64748B]">Shelter</dt>
                <dd className="mt-0.5 font-bold text-[#0F2C2E]">
                  {log.shelterName}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs font-semibold text-[#64748B]">Delivered Items</dt>
              <dd className="mt-0.5 font-bold text-[#0F2C2E]">
                {formatItemsSummary(log?.items || verifiedResult.items || {})}
              </dd>
            </div>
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

  if (error || !claim) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <Link href="/volunteer" className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline">
          ← Back to My Tasks
        </Link>
        <Alert tone="error">{error || "Delivery claim not found."}</Alert>
      </div>
    );
  }

  const expiryCountdown = formatCountdown(claim.claimExpiresAt * 1000, nowMs);
  const canCancel = claim.status === "CLAIMED" || claim.status === "PICKED_UP";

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
            Delivery Claim #{claim.claimId}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge kind="urgency" value={claim.snapshot.urgency} />
          <StatusBadge kind="claim" value={claim.status} />
        </div>
      </div>

      {actionNotice && <Alert tone="success">{actionNotice}</Alert>}
      {(actionError ||
        verifyDeliveryMutation.error ||
        cancelClaimMutation.error) && (
        <Alert tone="error">
          {actionError ||
            verifyDeliveryMutation.error ||
            cancelClaimMutation.error}
        </Alert>
      )}

      {claim.status === "CLAIMED" && (
        <Alert tone={expiryCountdown.expired ? "error" : "warning"}>
          {expiryCountdown.expired
            ? "Your 2-hour hub pickup window has expired."
            : `Hub pickup window expires in ${expiryCountdown.label}. Collect reserved items from ${claim.snapshot.collectionPointName} and mark picked up.`}
        </Alert>
      )}

      {claim.status === "CANCELLED" &&
        claim.cancelReason === "SHELTER_REDUCED" && (
          <Alert tone="warning" title="Returned to Hub — Shelter Reduced Request">
            The shelter reduced or cancelled this request mid-route. The claimed
            units have been returned to{" "}
            <strong>{claim.snapshot.collectionPointName}</strong> inventory and
            your vehicle capacity has been restored.
          </Alert>
        )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>{claim.snapshot.shelterName}</CardTitle>
            <CardDescription>
              Collection Hub: {claim.snapshot.collectionPointName}
            </CardDescription>
          </div>
          <span className="rounded-full bg-[#DCEAF5] px-3 py-1 text-xs font-medium text-[#102D49] tabular-nums">
            {claim.totalUnits} total units
          </span>
        </CardHeader>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Reserved Items
            </dt>
            <dd className="mt-0.5 font-semibold text-[#102D49]">
              {formatItemsSummary(claim.items)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#52677C]">
              Claimed At
            </dt>
            <dd className="mt-0.5 text-[#102D49]">
              {formatIstDateTime(claim.createdAt)}
            </dd>
          </div>
          {claim.pickedUpAt && (
            <div>
              <dt className="text-xs font-medium text-[#52677C]">
                Picked Up From Hub
              </dt>
              <dd className="mt-0.5 text-[#102D49]">
                {formatIstDateTime(claim.pickedUpAt)}
              </dd>
            </div>
          )}
          {claim.deliveredAt && (
            <div>
              <dt className="text-xs font-medium text-[#52677C]">
                Delivered At
              </dt>
              <dd className="mt-0.5 font-semibold text-[#165532]">
                {formatIstDateTime(claim.deliveredAt)}
              </dd>
            </div>
          )}
          {claim.cancelReason && (
            <div>
              <dt className="text-xs font-medium text-[#52677C]">
                Cancel Reason
              </dt>
              <dd className="mt-0.5 text-[#991B1B]">
                {CANCEL_REASON_LABELS[claim.cancelReason]}
              </dd>
            </div>
          )}
        </dl>

        {claim.status === "CLAIMED" && (
          <div className="mt-5 pt-4 border-t border-[#EDF4FA] space-y-3">
            <label className="flex items-start gap-3 rounded-xl border border-[#C6DAEB] bg-[#F8FBFF] p-3.5 cursor-pointer hover:bg-[#EDF4FA] transition-colors">
              <input
                type="checkbox"
                checked={departedChecked}
                onChange={(e) => {
                  setDepartedChecked(e.target.checked);
                  setActionError(null);
                }}
                className="mt-0.5 h-4 w-4 rounded border-[#94A3B8] text-[#102D49] focus:ring-[#102D49] accent-[#102D49] cursor-pointer shrink-0"
              />
              <span className="text-xs sm:text-sm leading-snug">
                <span className="block font-semibold text-[#102D49]">
                  I have departed from {claim.snapshot.collectionPointName} with
                  these items
                </span>
                <span className="mt-0.5 block text-xs text-[#52677C]">
                  Ticking this marks your departure and restricts the shelter
                  from increasing their requested needs mid-delivery (decrease
                  only).
                </span>
              </span>
            </label>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                loading={markingPickedUp}
                disabled={!departedChecked}
                onClick={() => void handleMarkPickedUp()}
              >
                Confirm Departure & Mark Picked Up
              </Button>
              {canCancel && (
                <Button
                  variant="outline"
                  onClick={() => setCancelModalOpen(true)}
                >
                  Cancel Claim
                </Button>
              )}
            </div>
          </div>
        )}

        {claim.status === "PICKED_UP" && (
          <div className="mt-5 pt-4 border-t border-[#EDF4FA]">
            <div className="flex items-start gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-3.5">
              <input
                type="checkbox"
                checked
                disabled
                readOnly
                aria-label="Departed from collection point"
                className="mt-0.5 h-4 w-4 rounded accent-[#B45309] shrink-0"
              />
              <div className="text-xs sm:text-sm leading-snug">
                <p className="font-semibold text-[#92400E]">
                  Departed from {claim.snapshot.collectionPointName}
                  {claim.pickedUpAt
                    ? ` · ${formatIstDateTime(claim.pickedUpAt)}`
                    : ""}
                </p>
                <p className="mt-0.5 text-xs text-[#92400E]/90">
                  Mid-delivery restriction active: the shelter can only decrease
                  requested quantities and cannot increase needs.
                </p>
              </div>
            </div>
          </div>
        )}
      </Card>

      {claim.status === "PICKED_UP" && (
        <Card className="space-y-4">
          <CardHeader>
            <div>
              <CardTitle>Complete Shelter Handover</CardTitle>
              <CardDescription>
                Deliver <strong>{formatItemsSummary(claim.items)}</strong> (
                {claim.totalUnits} units) to {claim.snapshot.shelterName}, send
                a delivery OTP, and enter the code they share with you. Any
                mid-route reductions by the shelter automatically return unused
                units to {claim.snapshot.collectionPointName}.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              loading={sendingOtp}
              disabled={resendCount >= OTP_CONFIG.maxResends}
              onClick={() => void handleSendDeliveryOtp()}
            >
              {otpExpiresAt ? "Re-send Delivery OTP" : "Send Delivery OTP to Shelter"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCancelModalOpen(true)}
            >
              Cancel Claim
            </Button>
          </div>

          <OtpInput
            value={otpValue}
            onChange={setOtpValue}
            expiresAtMs={otpExpiresAt}
            resendCount={resendCount}
            attemptsRemaining={attemptsRemaining}
            onResend={handleSendDeliveryOtp}
            resendLoading={sendingOtp}
            error={verifyDeliveryMutation.error}
          />

          <Button
            type="button"
            variant="primary"
            fullWidth
            loading={verifyDeliveryMutation.loading}
            disabled={otpValue.trim().length !== OTP_CONFIG.length}
            onClick={() => void handleVerifyDeliveryOtp()}
          >
            Verify OTP, Log & Complete Delivery
          </Button>
        </Card>
      )}

      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancel Delivery Claim?"
        description="Reserved stock will be returned to the collection hub."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCancelModalOpen(false)}
            >
              Keep Claim
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={cancelClaimMutation.loading}
              onClick={() => void handleCancelClaim()}
            >
              Confirm Cancel Claim
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#52677C]">
          Claim <strong>{claim.claimId}</strong> ({formatItemsSummary(claim.items)}) will be cancelled.
        </p>
      </Modal>
    </div>
  );
}

export default function VolunteerClaimDetailPage() {
  return (
    <RoleGuard allowedRoles={["Volunteer"]}>
      <VolunteerClaimDetailContent />
    </RoleGuard>
  );
}
