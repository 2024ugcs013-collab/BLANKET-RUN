"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { ITEM_META, ITEM_TYPES } from "@/lib/constants";
import { formatIstDateTime, formatItemsSummary, sumItems } from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { useIdempotentMutation } from "@/hooks/useIdempotentMutation";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { ItemLineEditor } from "@/components/forms/ItemLineEditor";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { ItemType, RequestWithClaimsData } from "@/types/api";

function ShelterRequestDetailContent() {
  const params = useParams<{ id: string }>();
  const requestId = params.id;
  const { user } = useAuthRole();

  const [editItems, setEditItems] = useState<Record<string, number>>({});
  const [initialized, setInitialized] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const fetcher = useCallback(async () => {
    return apiClient.getRequestWithClaims({
      shelterId: user?.sub,
      requestId,
    });
  }, [user?.sub, requestId]);

  const { data, loading, error, refresh } =
    useRealtimeChannel<RequestWithClaimsData>(
      user?.sub ? (`shelter:${user.sub}:requests` as const) : null,
      fetcher,
      { enabled: Boolean(requestId && user?.sub) }
    );

  const req = data?.request;
  const claims = data?.claims ?? [];
  const hasPickedUpClaim = claims.some((c) => c.status === "PICKED_UP");
  const maxByItemWhileInTransit = hasPickedUpClaim
    ? (Object.fromEntries(
        Object.entries(req?.lines ?? {}).map(([k, l]) => [k, l.requested])
      ) as Partial<Record<ItemType, number>>)
    : undefined;

  useEffect(() => {
    if (req && !initialized) {
      const initial: Record<string, number> = {};
      for (const [k, l] of Object.entries(req.lines)) {
        if (l.requested > 0) initial[k] = l.requested;
      }
      setEditItems(initial);
      setInitialized(true);
    }
  }, [req, initialized]);

  useEffect(() => {
    if (!req || !hasPickedUp) return;
    setEditItems((prev) => {
      let changed = false;
      const next: Record<string, number> = {};
      for (const [k, qty] of Object.entries(prev)) {
        const max = req.lines[k]?.requested ?? 0;
        const clamped = Math.min(qty, max);
        if (clamped !== qty) changed = true;
        if (clamped > 0) next[k] = clamped;
      }
      return changed ? next : prev;
    });
  }, [req, hasPickedUp]);

  const updateMutation = useIdempotentMutation(apiClient.updateShelterRequest);

  const handleSaveQuantities = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!req) return;
    setFormError(null);
    setNotice(null);

    if (sumItems(editItems) <= 0) {
      setFormError(
        "Use Cancel Request below if you want to reduce all quantities to 0."
      );
      return;
    }
    if (hasPickedUpClaim) {
      for (const [k, q] of Object.entries(editItems)) {
        const currentReq = req.lines[k]?.requested ?? 0;
        if (q > currentReq) {
          setFormError(
            "A volunteer has already picked up items from the hub. You can only decrease quantities here—raise a new request if you need more items."
          );
          return;
        }
      }
    }

    if (hasPickedUp) {
      const hasIncrease = Object.entries(editItems).some(
        ([k, qty]) => qty > (req.lines[k]?.requested ?? 0)
      );
      if (hasIncrease) {
        setFormError(
          "A volunteer has already departed from the collection point with your order. You can only decrease quantities now — increasing or adding items is disabled."
        );
        return;
      }
    }

    const res = await updateMutation.mutate({
      requestId: req.requestId,
      requestedItems: editItems,
      cancel: false,
    });
    if (res) {
      setInitialized(false);
      setNotice(
        "Requested quantities updated. Any decreased units from volunteer claims have been returned to hub inventory."
      );
      await refresh();
    }
  };

  const handleCancelRequest = async () => {
    if (!req) return;
    setNotice(null);
    const res = await updateMutation.mutate({
      requestId: req.requestId,
      cancel: true,
    });
    if (res) {
      setCancelModalOpen(false);
      setNotice(
        "Shelter request cancelled and reserved/in-transit hub units returned to hub inventory."
      );
      await refresh();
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
        <Link href="/shelter" className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline">
          ← Back to Shelter Requests
        </Link>
        <Alert tone="error">{error || "Request not found."}</Alert>
      </div>
    );
  }

  const isClosed = req.status === "CANCELLED" || req.status === "FULFILLED";

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            href="/shelter"
            className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
          >
            ← Back to Shelter Requests
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Request #{req.requestId}
          </h1>
          <p className="text-xs text-[#DCEAF5]/85">
            Updated {formatIstDateTime(req.updatedAt)} · Version {req.version}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge kind="urgency" value={req.urgency} />
          <StatusBadge kind="request" value={req.status} />
        </div>
      </div>

      {req.status === "REDUCED_OVERCLAIMED" && (
        <Alert
          tone="warning"
          title="Overclaimed After Mid-Route Reduction (REDUCED_OVERCLAIMED)"
        >
          You reduced requested quantities below items already picked up or
          delivered by volunteers. Existing out-for-delivery runs will finish
          safely, and no new claims can be made on this request.
        </Alert>
      )}

      {notice && <Alert tone="success">{notice}</Alert>}
      {(formError || updateMutation.error) && (
        <Alert tone="error">{formError || updateMutation.error}</Alert>
      )}

      {/* Breakdown Table */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Per-Item Fulfillment Breakdown</CardTitle>
            <CardDescription>
              Live tally across requested, hub-claimed, delivered, and open
              remaining units.
            </CardDescription>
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
                <th className="py-2 pl-2 text-right">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF4FA] tabular-nums">
              {Object.entries(req.lines).map(([key, line]) => (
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
                  <td className="py-2.5 pl-2 text-right font-semibold text-[#102D49]">
                    {line.remaining}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mid-route Edit / Cancel */}
      {!isClosed && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>
                {hasPickedUp
                  ? "Adjust Quantities Mid-Route (Decrease Only)"
                  : "Adjust Quantities Mid-Route"}
              </CardTitle>
              <CardDescription>
                {hasPickedUpClaim
                  ? "A volunteer has already departed from the hub. You can decrease quantities (returning excess to hub inventory) or cancel; raise a new request if you need more."
                  : "Increasing adds open demand; decreasing releases excess claims back to hub inventory."}
              </CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={handleSaveQuantities} className="space-y-4">
            {hasPickedUpClaim && (
              <Alert tone="info" title="Volunteer En Route — Decrease or Cancel Only">
                Items have already been picked up from the collection hub, so
                quantities cannot be increased here. Decreasing adds excess
                units back to that hub&apos;s available stock, or you can{" "}
                <Link href="/shelter/new" className="underline font-bold">
                  create a new request
                </Link>{" "}
                for additional items.
              </Alert>
            )}

            <ItemLineEditor
              value={editItems}
              onChange={(next) => {
                setEditItems(next);
                setFormError(null);
                updateMutation.clearError();
              }}
              maxByItem={maxByItemWhileInTransit}
              helperLabel="Updated Target Quantities"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => setCancelModalOpen(true)}
              >
                Cancel Entire Request
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={updateMutation.loading}
              >
                {hasPickedUp
                  ? "Save Decreased Quantities"
                  : "Save Updated Quantities"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Associated Claims */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Volunteer Claims ({claims.length})</CardTitle>
            <CardDescription>
              Volunteers assigned to deliver items for this request.
            </CardDescription>
          </div>
          <Link href="/shelter/deliveries">
            <Button size="sm" variant="outline">
              View Delivery OTPs →
            </Button>
          </Link>
        </CardHeader>

        {claims.length === 0 ? (
          <p className="text-sm text-[#52677C]">No volunteer claims yet.</p>
        ) : (
          <div className="space-y-2.5">
            {claims.map((claim) => (
              <div
                key={claim.claimId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D8E3EC] bg-[#F8FBFF] px-3.5 py-2.5 text-sm"
              >
                <div>
                  <p className="font-semibold text-[#102D49]">
                    {formatItemsSummary(claim.items)}
                  </p>
                  <p className="text-xs text-[#52677C]">
                    Claim {claim.claimId} · Volunteer {claim.volunteerId}
                  </p>
                </div>
                <StatusBadge kind="claim" value={claim.status} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancel Shelter Request?"
        description="Pending un-picked-up claims will be released back to hub inventory."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCancelModalOpen(false)}
            >
              Keep Request
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={updateMutation.loading}
              onClick={() => void handleCancelRequest()}
            >
              Confirm Cancel Request
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#52677C]">
          Any items already in transit (`PICKED_UP`) will still complete cleanly.
        </p>
      </Modal>
    </div>
  );
}

export default function ShelterRequestDetailPage() {
  return (
    <RoleGuard allowedRoles={["Shelter"]}>
      <ShelterRequestDetailContent />
    </RoleGuard>
  );
}
