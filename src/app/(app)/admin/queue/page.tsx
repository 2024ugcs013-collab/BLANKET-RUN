"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { DELHI_CENTER } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { formatIstDateTime, formatItemsSummary } from "@/lib/format";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { AdminQueueData, NearbyCollectionPoint } from "@/types/api";

function AdminQueueContent() {
  const searchParams = useSearchParams();
  const [cpId, setCpId] = useState(searchParams.get("cp") || "");
  const [hubOptions, setHubOptions] = useState<
    Array<{ value: string; label: string }>
  >([]);
  const [hubsLoaded, setHubsLoaded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadHubs() {
      try {
        const items = await apiClient.listNearby({
          lat: DELHI_CENTER.lat,
          lng: DELHI_CENTER.lng,
          prefix: "CP#",
          radiusKm: 50,
        });
        if (!active) return;
        const cps = items.filter(
          (i): i is NearbyCollectionPoint => i.entityType === "CollectionPoint"
        );
        const options = cps.map((cp) => ({
          value: cp.collectionPointId,
          label: cp.name,
        }));
        setHubOptions(options);
        setCpId((prev) =>
          options.some((o) => o.value === prev)
            ? prev
            : (options[0]?.value ?? "")
        );
      } catch {
        if (active) setHubOptions([]);
      } finally {
        if (active) setHubsLoaded(true);
      }
    }
    void loadHubs();
    return () => {
      active = false;
    };
  }, []);

  const fetcher = useCallback(async () => {
    return apiClient.getAdminQueue({ collectionPointId: cpId });
  }, [cpId]);

  const { data, loading, refreshing, error, refresh } =
    useRealtimeChannel<AdminQueueData>(
      cpId ? `admin:${cpId}:queue` : null,
      fetcher,
      { enabled: Boolean(cpId) }
    );

  const handleConfirmDropOff = async (donorId: string, pickupId: string) => {
    setBusyId(pickupId);
    setActionError(null);
    setNotice(null);
    try {
      await apiClient.confirmDropOff({ donorId, pickupId });
      setNotice(`Confirmed drop-off for pickup ${pickupId}.`);
      await refresh();
    } catch (err) {
      setActionError(parseDomainError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkPickedUp = async (claimId: string) => {
    setBusyId(claimId);
    setActionError(null);
    setNotice(null);
    try {
      await apiClient.markPickedUp({ claimId });
      setNotice(`Handed over claim ${claimId} for shelter delivery.`);
      await refresh();
    } catch (err) {
      setActionError(parseDomainError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const pickups = data?.pickups ?? [];
  const claims = data?.claims ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/admin?cp=${encodeURIComponent(cpId)}`}
            className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
          >
            ← Back to Hub Overview
          </Link>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Collection Point Queue (CPQ)
          </h1>
          <p className="mt-1 text-sm text-[#DCEAF5]/85">
            Check in incoming donor pickups and hand over reserved shelter
            claims.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hubOptions.length > 0 && (
            <div className="w-56">
              <Select
                aria-label="Collection Point"
                value={cpId}
                onChange={(e) => setCpId(e.target.value)}
                options={hubOptions}
              />
            </div>
          )}
          <Button
            size="sm"
            variant="outline"
            loading={refreshing}
            disabled={!cpId}
            onClick={() => void refresh()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {(error || actionError) && (
        <Alert tone="error">{error || actionError}</Alert>
      )}

      {hubsLoaded && hubOptions.length === 0 ? (
        <Card className="border-dashed border-white/60 bg-white/88 text-center py-10 space-y-3">
          <p className="text-base font-semibold text-[#102D49]">
            No collection points added yet
          </p>
          <p className="text-sm text-[#52677C]">
            Add a collection point first to view its drop-off and handover queue.
          </p>
          <Link href="/admin/hubs" className="inline-block">
            <Button variant="primary">+ Add Collection Point</Button>
          </Link>
        </Card>
      ) : loading || !hubsLoaded ? (
        <div className="space-y-3">
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Incoming CONFIRMED pickups */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-white">
              Incoming Drop-Offs ({pickups.length})
            </h2>

            {pickups.length === 0 ? (
              <Card className="text-center py-8 text-sm text-[#52677C] border-dashed border-white/60 bg-white/88">
                No confirmed pickups awaiting hub check-in.
              </Card>
            ) : (
              pickups.map((p) => (
                <Card key={p.pickupId} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#102D49]">
                          {p.pickupId}
                        </span>
                        <StatusBadge kind="pickup" value={p.status} />
                      </div>
                      <p className="text-sm font-medium text-[#102D49] mt-1">
                        {formatItemsSummary(p.items)}
                      </p>
                      <p className="text-xs text-[#52677C] mt-0.5">
                        Volunteer {p.volunteerId} · Confirmed{" "}
                        {formatIstDateTime(p.confirmedAt || p.updatedAt)}
                      </p>
                    </div>

                    <Button
                      size="sm"
                      variant="primary"
                      loading={busyId === p.pickupId}
                      onClick={() =>
                        void handleConfirmDropOff(p.donorId, p.pickupId)
                      }
                    >
                      Confirm Drop-Off
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </section>

          {/* Outgoing CLAIMED handovers */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-white">
              Reserved Claims for Dispatch ({claims.length})
            </h2>

            {claims.length === 0 ? (
              <Card className="text-center py-8 text-sm text-[#52677C] border-dashed border-white/60 bg-white/88">
                No reserved shelter claims waiting at this hub.
              </Card>
            ) : (
              claims.map((c) => (
                <Card key={c.claimId} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#102D49]">
                          {c.snapshot.shelterName}
                        </span>
                        <StatusBadge kind="urgency" value={c.snapshot.urgency} />
                        <StatusBadge kind="claim" value={c.status} />
                      </div>
                      <p className="text-sm font-medium text-[#102D49] mt-1">
                        {formatItemsSummary(c.items)}
                      </p>
                      <p className="text-xs text-[#52677C] mt-0.5">
                        Claim {c.claimId} · Volunteer {c.volunteerId} ·{" "}
                        {formatIstDateTime(c.createdAt)}
                      </p>
                    </div>

                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyId === c.claimId}
                      onClick={() => void handleMarkPickedUp(c.claimId)}
                    >
                      Mark Picked Up
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default function AdminQueuePage() {
  return (
    <RoleGuard allowedRoles={["Admin"]}>
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <AdminQueueContent />
      </Suspense>
    </RoleGuard>
  );
}
