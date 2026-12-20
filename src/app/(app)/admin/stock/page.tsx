"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { DELHI_CENTER, ITEM_META } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { formatIstDateTime } from "@/lib/format";
import { useStock } from "@/hooks/useStock";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { ItemType, NearbyCollectionPoint } from "@/types/api";

function AdminStockContent() {
  const searchParams = useSearchParams();
  const [cpId, setCpId] = useState(searchParams.get("cp") || "");
  const [hubOptions, setHubOptions] = useState<
    Array<{ value: string; label: string }>
  >([]);
  const [hubsLoaded, setHubsLoaded] = useState(false);
  const { stockList, loading, refreshing, error, refresh } = useStock(cpId);

  const [adjustItem, setAdjustItem] = useState<ItemType | null>(null);
  const [delta, setDelta] = useState<number>(5);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    if (!Number.isInteger(delta) || delta === 0) {
      setModalError("Enter a non-zero integer adjustment.");
      return;
    }

    setSaving(true);
    setModalError(null);
    setNotice(null);
    try {
      await apiClient.adjustStock({
        collectionPointId: cpId,
        itemType: adjustItem,
        delta,
      });
      setNotice(
        `Adjusted ${ITEM_META[adjustItem].label} stock by ${delta > 0 ? `+${delta}` : delta}.`
      );
      setAdjustItem(null);
      await refresh();
    } catch (err) {
      setModalError(parseDomainError(err).message);
    } finally {
      setSaving(false);
    }
  };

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
            Stock Ledger &amp; Adjustments
          </h1>
          <p className="mt-1 text-sm text-[#DCEAF5]/85">
            Enforces invariant: Available + Reserved + Dispatched = Total
            Received.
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
      {error && <Alert tone="error">{error}</Alert>}

      {hubsLoaded && hubOptions.length === 0 ? (
        <Card className="border-dashed border-white/60 bg-white/88 text-center py-10 space-y-3">
          <p className="text-base font-semibold text-[#102D49]">
            No collection points added yet
          </p>
          <p className="text-sm text-[#52677C]">
            Add a collection point first to manage its inventory ledger.
          </p>
          <Link href="/admin/hubs" className="inline-block">
            <Button variant="primary">+ Add Collection Point</Button>
          </Link>
        </Card>
      ) : loading || !hubsLoaded ? (
        <CardSkeleton lines={5} />
      ) : (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>
                Hub Inventory Table
                {hubOptions.find((o) => o.value === cpId)?.label
                  ? ` — ${hubOptions.find((o) => o.value === cpId)?.label}`
                  : ""}
              </CardTitle>
              <CardDescription>
                Use Adjust Stock for manual walk-in donations or damaged write-offs.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D8E3EC] text-xs font-medium uppercase tracking-wider text-[#52677C]">
                  <th className="py-2.5 pr-3">Item</th>
                  <th className="py-2.5 px-2 text-right">Available</th>
                  <th className="py-2.5 px-2 text-right">Reserved</th>
                  <th className="py-2.5 px-2 text-right">Dispatched</th>
                  <th className="py-2.5 px-2 text-right">Total Recv</th>
                  <th className="py-2.5 px-2 text-center">Invariant</th>
                  <th className="py-2.5 px-2">Updated</th>
                  <th className="py-2.5 pl-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF4FA] tabular-nums">
                {stockList.map((row) => {
                  const balanced =
                    row.availableQuantity +
                      row.reservedQuantity +
                      row.dispatchedQuantity ===
                    row.totalReceived;

                  return (
                    <tr key={row.itemType} className="hover:bg-[#F8FBFF]">
                      <td className="py-3 pr-3 font-semibold text-[#102D49]">
                        {ITEM_META[row.itemType].pluralLabel}
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-[#102D49]">
                        {row.availableQuantity}
                      </td>
                      <td className="py-3 px-2 text-right font-medium text-[#7A5616]">
                        {row.reservedQuantity}
                      </td>
                      <td className="py-3 px-2 text-right font-medium text-[#52677C]">
                        {row.dispatchedQuantity}
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-[#102D49]">
                        {row.totalReceived}
                      </td>
                      <td className="py-3 px-2 text-center">
                        <span
                          className={[
                            "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            balanced
                              ? "border-[#BBF7D0] bg-[#F2FBF5] text-[#165532]"
                              : "border-[#F1C5C5] bg-[#FDF3F3] text-[#8A1F1F]",
                          ].join(" ")}
                        >
                          {balanced ? "Valid" : "Mismatch"}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-xs text-[#52677C]">
                        {formatIstDateTime(row.updatedAt)}
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setAdjustItem(row.itemType);
                            setDelta(5);
                            setModalError(null);
                          }}
                        >
                          Adjust
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(adjustItem)}
        onClose={() => setAdjustItem(null)}
        title={`Adjust ${adjustItem ? ITEM_META[adjustItem].pluralLabel : ""} Stock`}
        description="Positive numbers add walk-in stock; negative numbers deduct available units."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAdjustItem(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="adjust-stock-form"
              variant="primary"
              size="sm"
              loading={saving}
            >
              Apply Adjustment
            </Button>
          </>
        }
      >
        <form id="adjust-stock-form" onSubmit={handleAdjust} className="space-y-3">
          {modalError && <Alert tone="error">{modalError}</Alert>}
          <Input
            label="Quantity Delta (e.g. +10 or -3)"
            type="number"
            value={delta}
            onChange={(e) =>
              setDelta(Number.parseInt(e.target.value || "0", 10))
            }
            hint="Cannot reduce below 0 available units."
          />
        </form>
      </Modal>
    </div>
  );
}

export default function AdminStockPage() {
  return (
    <RoleGuard allowedRoles={["Admin"]}>
      <Suspense fallback={<CardSkeleton lines={5} />}>
        <AdminStockContent />
      </Suspense>
    </RoleGuard>
  );
}
