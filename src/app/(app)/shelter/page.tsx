"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/amplify-client";
import { formatIstDateTime } from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { Claim, Shelter, ShelterRequest } from "@/types/api";

function ShelterDashboardContent() {
  const { user } = useAuthRole();
  const [shelter, setShelter] = useState<Shelter | null>(null);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const s = await apiClient.getShelterProfile({ shelterId: user?.sub });
        if (active) setShelter(s);
      } catch {
        // ignore
      }
    }
    if (user?.sub) void loadProfile();
    return () => {
      active = false;
    };
  }, [user?.sub]);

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

  const requests = data?.requests ?? [];
  const claims = data?.claims ?? [];
  const incomingCount = claims.filter((c) => c.status === "PICKED_UP").length;
  const pickedUpRequestIds = new Set(
    claims.filter((c) => c.status === "PICKED_UP").map((c) => c.requestId)
  );
  const remainingUnits = requests
    .filter((r) => r.status !== "CANCELLED")
    .reduce((acc, r) => acc + r.remainingTotal, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/20 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            {shelter?.name || "Shelter Supply Requests"}
          </h1>
          {shelter?.address && (
            <p className="mt-1 text-sm text-[#DCEAF5]/85">{shelter.address}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={refreshing}
            onClick={() => void refresh()}
          >
            Refresh
          </Button>
          <Link href="/shelter/deliveries">
            <Button variant="secondary" size="sm">
              Incoming Deliveries ({incomingCount})
            </Button>
          </Link>
          <Link href="/shelter/new">
            <Button variant="primary">+ New Request</Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Total Requests
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
            {requests.length}
          </p>
        </Card>
        <Card className="p-4 sm:p-5 bg-[#DCEAF5]/90 border-white/60">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Units Needed
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
            {remainingUnits}
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Incoming
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
            {incomingCount}
          </p>
        </Card>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="space-y-3">
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
        </div>
      ) : requests.length === 0 ? (
        <Card className="text-center py-12 space-y-3 border-dashed border-white/60 bg-white/88">
          <p className="text-base font-semibold text-[#102D49]">
            No winter requests posted yet
          </p>
          <Link href="/shelter/new" className="inline-block">
            <Button variant="primary">Create Request</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <Link
              key={req.requestId}
              href={`/shelter/requests/${req.requestId}`}
              className="block group"
            >
              <Card className="transition-all group-hover:border-[#102D49]/45 group-hover:shadow-[0_6px_20px_-8px_rgba(16,45,73,0.12)]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#102D49]">
                        Request #{req.requestId}
                      </span>
                      <StatusBadge kind="urgency" value={req.urgency} />
                      <StatusBadge kind="request" value={req.status} />
                      {(pickedUpRequestIds.has(req.requestId) ||
                        req.status === "REDUCED_OVERCLAIMED") &&
                        req.status !== "CANCELLED" &&
                        req.status !== "FULFILLED" && (
                          <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-medium text-[#92400E] border border-[#F59E0B]/30">
                            Decrease only (in transit)
                          </span>
                        )}
                    </div>
                    <p className="text-xs text-[#52677C]">
                      {Object.entries(req.lines)
                        .map(
                          ([item, line]) =>
                            `${item}: ${line.delivered}/${line.requested} delivered (${line.remaining} open)`
                        )
                        .join(" · ")}
                    </p>
                    <p className="text-[11px] text-[#52677C]">
                      Updated {formatIstDateTime(req.updatedAt)} · Remaining:{" "}
                      <strong className="text-[#102D49]">{req.remainingTotal}</strong> units
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#102D49] group-hover:underline">
                    Manage →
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

export default function ShelterDashboardPage() {
  return (
    <RoleGuard allowedRoles={["Shelter"]}>
      <ShelterDashboardContent />
    </RoleGuard>
  );
}
