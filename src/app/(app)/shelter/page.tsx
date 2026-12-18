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
  const remainingUnits = requests
    .filter((r) => r.status !== "CANCELLED")
    .reduce((acc, r) => acc + r.remainingTotal, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9531E]">
            Night Shelter Coordinator
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2C2E]">
            {shelter?.name || "Shelter Supply Requests"}
          </h1>
          <p className="text-sm text-[#5B6472]">
            {shelter?.address ||
              "Post urgent winter requests and verify incoming volunteer deliveries."}
          </p>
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

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">Total Requests</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F2C2E] tabular-nums">
            {requests.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">Units Needed</p>
          <p className="mt-1 text-2xl font-extrabold text-[#D9531E] tabular-nums">
            {remainingUnits}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            En Route (OTP Ready)
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#15803D] tabular-nums">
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
        <Card className="text-center py-10 space-y-3">
          <p className="text-base font-bold text-[#0F2C2E]">
            No winter requests posted yet
          </p>
          <p className="text-sm text-[#5B6472]">
            Create a request specifying blanket, jacket, sweater, or sock counts
            and urgency level.
          </p>
          <Link href="/shelter/new" className="inline-block">
            <Button variant="primary">Create First Request</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <Link
              key={req.requestId}
              href={`/shelter/requests/${req.requestId}`}
              className="block"
            >
              <Card className="hover:border-[#0F3D3E] transition-colors">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#0F2C2E]">
                        Request #{req.requestId}
                      </span>
                      <StatusBadge kind="urgency" value={req.urgency} />
                      <StatusBadge kind="request" value={req.status} />
                    </div>
                    <p className="text-xs text-[#475569]">
                      {Object.entries(req.lines)
                        .map(
                          ([item, line]) =>
                            `${item}: ${line.delivered}/${line.requested} delivered (${line.remaining} open)`
                        )
                        .join(" · ")}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Updated {formatIstDateTime(req.updatedAt)} · Remaining:{" "}
                      <strong>{req.remainingTotal}</strong> units
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#0F3D3E]">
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
