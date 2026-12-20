"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/amplify-client";
import {
  formatCountdown,
  formatIstDateTime,
  formatItemsSummary,
} from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { Claim, DemoOtpNotification, ShelterRequest } from "@/types/api";

function ShelterDeliveriesContent() {
  const { user } = useAuthRole();
  const [otpsByClaim, setOtpsByClaim] = useState<
    Record<string, DemoOtpNotification | null>
  >({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetcher = useCallback(async () => {
    return apiClient.listShelterItems({ shelterId: user?.sub });
  }, [user?.sub]);

  const { data, loading, refreshing, error, refresh } = useRealtimeChannel<{
    requests: ShelterRequest[];
    claims: Claim[];
  }>(
    user?.sub ? (`shelter:${user.sub}:requests` as const) : null,
    fetcher,
    { enabled: Boolean(user?.sub) }
  );

  const claims = data?.claims ?? [];
  const enRouteClaims = useMemo(
    () => claims.filter((c) => c.status === "PICKED_UP"),
    [claims]
  );
  const otherClaims = useMemo(
    () => claims.filter((c) => c.status !== "PICKED_UP"),
    [claims]
  );
  const enRouteKey = useMemo(
    () => enRouteClaims.map((c) => `${c.claimId}:${c.updatedAt}`).join(","),
    [enRouteClaims]
  );

  useEffect(() => {
    let active = true;
    async function loadOtps() {
      const entries = await Promise.all(
        enRouteClaims.map(async (claim) => {
          try {
            const otp = await apiClient.getMyDemoOtp({
              purpose: "DELIVERY",
              refId: claim.claimId,
            });
            return [claim.claimId, otp] as const;
          } catch {
            return [claim.claimId, null] as const;
          }
        })
      );
      if (active) {
        setOtpsByClaim(Object.fromEntries(entries));
      }
    }
    if (enRouteClaims.length > 0) {
      void loadOtps();
    } else {
      setOtpsByClaim({});
    }
    return () => {
      active = false;
    };
  }, [enRouteKey, enRouteClaims]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/shelter"
            className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
          >
            ← Back to Requests
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Incoming Deliveries & Recipient OTPs
          </h1>
          <p className="mt-1 text-sm text-[#DCEAF5]/85">
            Share the 6-digit OTP below with the arriving volunteer only after
            checking physical items.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          loading={refreshing}
          onClick={() => void refresh()}
        >
          Refresh
        </Button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <CardSkeleton lines={4} />
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-white">
              Out for Delivery ({enRouteClaims.length})
            </h2>

            {enRouteClaims.length === 0 ? (
              <Card className="text-center py-8 text-sm text-[#52677C] border-dashed border-white/60 bg-white/88">
                No deliveries are currently out for handover.
              </Card>
            ) : (
              enRouteClaims.map((claim) => {
                const demoOtp = otpsByClaim[claim.claimId];
                const cd = demoOtp
                  ? formatCountdown(demoOtp.expiresAt, nowMs)
                  : null;

                return (
                  <Card
                    key={claim.claimId}
                    className="border-2 border-[#102D49] bg-[#EDF4FA] space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-[#102D49]">
                            {formatItemsSummary(claim.items)}
                          </span>
                          <StatusBadge kind="claim" value={claim.status} />
                        </div>
                        <p className="text-xs text-[#52677C] mt-0.5">
                          Claim {claim.claimId} · From{" "}
                          {claim.snapshot.collectionPointName} · Volunteer{" "}
                          {claim.volunteerId}
                        </p>
                      </div>

                      {cd && (
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#102D49] border border-[#C6DAEB] tabular-nums">
                          {cd.expired ? "OTP Expired" : `Valid ${cd.label}`}
                        </span>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#C6DAEB] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52677C]">
                          Shelter Handover OTP
                        </p>
                        <p className="text-2xl sm:text-3xl font-semibold tracking-[0.25em] text-[#102D49] tabular-nums">
                          {demoOtp?.otp || "Waiting for volunteer"}
                        </p>
                      </div>
                      <p className="text-xs text-[#52677C] max-w-xs">
                        {demoOtp
                          ? "Give this code to the volunteer once all listed units are received."
                          : "OTP appears here once the volunteer taps Send Delivery OTP on arrival."}
                      </p>
                    </div>
                  </Card>
                );
              })
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-white">
              Reserved & Completed Deliveries ({otherClaims.length})
            </h2>

            {otherClaims.length === 0 ? (
              <Card className="text-center py-6 text-sm text-[#52677C] border-dashed border-white/60 bg-white/88">
                No reserved or past delivery logs yet.
              </Card>
            ) : (
              <div className="space-y-2.5">
                {otherClaims.map((claim) => (
                  <Card key={claim.claimId} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#102D49]">
                          {formatItemsSummary(claim.items)}
                        </p>
                        <p className="text-xs text-[#52677C]">
                          Claim {claim.claimId} · Updated{" "}
                          {formatIstDateTime(
                            claim.deliveredAt || claim.updatedAt
                          )}
                        </p>
                      </div>
                      <StatusBadge kind="claim" value={claim.status} />
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default function ShelterDeliveriesPage() {
  return (
    <RoleGuard allowedRoles={["Shelter"]}>
      <ShelterDeliveriesContent />
    </RoleGuard>
  );
}
