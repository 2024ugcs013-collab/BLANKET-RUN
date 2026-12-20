"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { ITEM_META, ITEM_TYPES } from "@/lib/constants";
import { formatDistanceKm, formatIstDateTime, sumItems } from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { useIdempotentMutation } from "@/hooks/useIdempotentMutation";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { useStock } from "@/hooks/useStock";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { ItemLineEditor } from "@/components/forms/ItemLineEditor";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type {
  ItemType,
  NearbyCollectionPoint,
  RequestWithClaimsData,
  Volunteer,
} from "@/types/api";

function VolunteerRequestDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestId = params.id;
  const shelterIdParam = searchParams.get("shelterId") ?? undefined;
  const { user } = useAuthRole();

  const [volunteer, setVolunteer] = useState<Volunteer | null>(null);
  const [volunteerLoaded, setVolunteerLoaded] = useState(false);
  const [hubs, setHubs] = useState<NearbyCollectionPoint[]>([]);
  const [selectedCpId, setSelectedCpId] = useState("");
  const [claimItems, setClaimItems] = useState<Record<string, number>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const reqFetcher = useCallback(async () => {
    return apiClient.getRequestWithClaims({
      shelterId: shelterIdParam,
      requestId,
    });
  }, [shelterIdParam, requestId]);

  const {
    data: reqData,
    loading,
    error,
  } = useRealtimeChannel<RequestWithClaimsData>(
    requestId ? (`req:${requestId}` as const) : null,
    reqFetcher,
    { enabled: Boolean(requestId) }
  );

  const req = reqData?.request;

  const { stockByItem, loading: stockLoading } = useStock(selectedCpId);

  useEffect(() => {
    let active = true;
    async function loadMeta() {
      try {
        const vol = await apiClient.getVolunteerProfile({ volunteerId: user?.sub });
        if (active) setVolunteer(vol);
      } catch {
        // ignore
      } finally {
        if (active) setVolunteerLoaded(true);
      }
    }
    if (user?.sub) void loadMeta();
    return () => {
      active = false;
    };
  }, [user?.sub]);

  useEffect(() => {
    let active = true;
    async function loadHubs() {
      if (!req) return;
      try {
        const nearby = await apiClient.listNearby({
          lat: req.lat,
          lng: req.lng,
          prefix: "CP#",
          radiusKm: 35,
        });
        if (!active) return;
        const cps = nearby.filter(
          (i): i is NearbyCollectionPoint => i.entityType === "CollectionPoint"
        );
        setHubs(cps);
        setSelectedCpId((prev) =>
          cps.length > 0 && !cps.some((c) => c.collectionPointId === prev)
            ? cps[0].collectionPointId
            : prev
        );
      } catch {
        // keep default
      }
    }
    void loadHubs();
  }, [req?.requestId, req?.lat, req?.lng]);

  const maxByItem = useMemo(() => {
    const map: Partial<Record<ItemType, number>> = {};
    if (!req) return map;
    for (const itemType of ITEM_TYPES) {
      const rem = req.lines[itemType]?.remaining ?? 0;
      const avail = stockByItem[itemType]?.availableQuantity ?? 0;
      map[itemType] = Math.min(rem, avail);
    }
    return map;
  }, [req, stockByItem]);

  const claimMutation = useIdempotentMutation(apiClient.acceptDeliveryRequest);

  const totalClaimUnits = sumItems(claimItems);
  const remainingCap = volunteer ? volunteer.remainingCapacity : 0;
  const overCapacity = volunteerLoaded && totalClaimUnits > remainingCap;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!req) return;

    if (!volunteer) {
      setFormError("Volunteer profile not found. Complete onboarding first.");
      return;
    }
    if (!selectedCpId) {
      setFormError("No active collection hub is available yet. Ask an Admin to add a collection point.");
      return;
    }
    if (totalClaimUnits <= 0) {
      setFormError("Select at least 1 item to claim.");
      return;
    }
    if (overCapacity) {
      setFormError(
        `Claim total (${totalClaimUnits}) exceeds your remaining vehicle capacity (${remainingCap}).`
      );
      return;
    }

    const createdClaim = await claimMutation.mutate({
      shelterId: req.shelterId,
      requestId: req.requestId,
      collectionPointId: selectedCpId,
      items: claimItems,
    });

    if (createdClaim) {
      router.push(`/volunteer/claims/${createdClaim.claimId}`);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <CardSkeleton lines={4} />
        <CardSkeleton lines={4} />
      </div>
    );
  }

  if (error || !req) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Link href="/volunteer/discover" className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline">
          ← Back to Discover
        </Link>
        <Alert tone="error">{error || "Shelter request not found."}</Alert>
      </div>
    );
  }

  const canClaim =
    req.remainingTotal > 0 &&
    (req.status === "OPEN" || req.status === "PARTIALLY_CLAIMED");

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            href="/volunteer/discover"
            className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
          >
            ← Back to Discover
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            {req.shelterName}
          </h1>
          <p className="text-xs text-[#DCEAF5]/85">
            Request #{req.requestId} · Posted {formatIstDateTime(req.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge kind="urgency" value={req.urgency} />
          <StatusBadge kind="request" value={req.status} />
        </div>
      </div>

      {/* Breakdown + CP Stock Comparison */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Requested Items vs Collection Hub Stock</CardTitle>
            <CardDescription>
              Claim full or partial quantities available at your chosen hub.
            </CardDescription>
          </div>
          <div className="w-full sm:w-64">
            <Select
              aria-label="Source Collection Hub"
              value={selectedCpId}
              onChange={(e) => setSelectedCpId(e.target.value)}
              options={
                hubs.length > 0
                  ? hubs.map((h) => ({
                      value: h.collectionPointId,
                      label: `${h.name} (${formatDistanceKm(h.distanceKm)})`,
                    }))
                  : [{ value: "", label: "No collection hubs available" }]
              }
            />
          </div>
        </CardHeader>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#D8E3EC] text-xs font-medium uppercase tracking-wider text-[#52677C]">
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 px-2 text-right">Requested</th>
                <th className="py-2 px-2 text-right">Claimed</th>
                <th className="py-2 px-2 text-right">Delivered</th>
                <th className="py-2 px-2 text-right">Still Needed</th>
                <th className="py-2 pl-2 text-right">Hub Avail.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF4FA] tabular-nums">
              {Object.entries(req.lines).map(([key, line]) => {
                const avail = stockByItem[key as ItemType]?.availableQuantity ?? 0;
                return (
                  <tr key={key}>
                    <td className="py-2.5 pr-3 font-semibold text-[#102D49]">
                      {ITEM_META[key as ItemType]?.pluralLabel ?? key}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#52677C]">{line.requested}</td>
                    <td className="py-2.5 px-2 text-right text-[#7A5616]">
                      {line.claimed}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#165532]">
                      {line.delivered}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-[#102D49]">
                      {line.remaining}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-semibold text-[#102D49]">
                      {stockLoading ? "…" : avail}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {canClaim ? (
        <Card elevated>
          <CardHeader>
            <div>
              <CardTitle>Claim Delivery Run</CardTitle>
              <CardDescription>
                Remaining vehicle capacity:{" "}
                <strong className="text-[#102D49]">
                  {volunteerLoaded ? `${remainingCap} units` : "Loading…"}
                </strong>
                . Reserved stock is held for 2 hours.
              </CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {volunteerLoaded && !volunteer && (
              <Alert tone="warning">
                Volunteer profile missing. Please complete{" "}
                <Link href="/onboarding" className="underline font-bold">
                  onboarding
                </Link>{" "}
                before claiming deliveries.
              </Alert>
            )}
            {(formError || claimMutation.error) && (
              <Alert tone="error">{formError || claimMutation.error}</Alert>
            )}
            {overCapacity && (
              <Alert tone="warning">
                Selected total ({totalClaimUnits} units) exceeds your remaining
                vehicle capacity ({remainingCap} units).
              </Alert>
            )}

            <ItemLineEditor
              value={claimItems}
              onChange={(next) => {
                setClaimItems(next);
                setFormError(null);
                claimMutation.clearError();
              }}
              maxByItem={maxByItem}
              allowedItems={
                Object.keys(req.lines).filter((k) =>
                  ITEM_TYPES.includes(k as ItemType)
                ) as ItemType[]
              }
              helperLabel="Quantities to Claim from Hub"
            />

            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={claimMutation.loading}
              disabled={totalClaimUnits <= 0 || overCapacity || !volunteer}
            >
              Reserve Stock & Claim Delivery ({totalClaimUnits} units)
            </Button>
          </form>
        </Card>
      ) : (
        <Alert tone="info">
          This shelter request is currently <strong>{req.status}</strong> and has
          no open remaining units to claim.
        </Alert>
      )}
    </div>
  );
}

export default function VolunteerRequestDetailPage() {
  return (
    <RoleGuard allowedRoles={["Volunteer"]}>
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <VolunteerRequestDetailContent />
      </Suspense>
    </RoleGuard>
  );
}
