"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { DELHI_CENTER } from "@/lib/constants";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { useStock } from "@/hooks/useStock";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { StockSummaryCard } from "@/components/inventory/StockSummaryCard";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { AdminQueueData, NearbyCollectionPoint } from "@/types/api";

function AdminOverviewContent() {
  const searchParams = useSearchParams();
  const initialCp = searchParams.get("cp") || "";
  const [cpId, setCpId] = useState(initialCp);
  const [hubOptions, setHubOptions] = useState<
    Array<{ value: string; label: string }>
  >([]);
  const [hubsLoaded, setHubsLoaded] = useState(false);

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
          label: `${cp.name} (${cp.collectionPointId})`,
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

  const {
    stockList,
    totals,
    loading: stockLoading,
    refreshing: stockRefreshing,
    error: stockError,
    refresh: refreshStock,
  } = useStock(cpId);

  const queueFetcher = useCallback(async () => {
    return apiClient.getAdminQueue({ collectionPointId: cpId });
  }, [cpId]);

  const {
    data: queue,
    loading: queueLoading,
    refresh: refreshQueue,
  } = useRealtimeChannel<AdminQueueData>(
    `admin:${cpId}:queue`,
    queueFetcher,
    { enabled: Boolean(cpId) }
  );

  const incomingDropOffs = queue?.pickups.length ?? 0;
  const outgoingHandovers = queue?.claims.length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9531E]">
            Hub Control Center
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2C2E]">
            Collection Hub Overview
          </h1>
          <p className="text-sm text-[#5B6472]">
            Live inventory levels, incoming volunteer drop-offs, and shelter
            dispatch queue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hubOptions.length > 0 && (
            <div className="w-64">
              <Select
                aria-label="Collection Point"
                value={cpId}
                onChange={(e) => setCpId(e.target.value)}
                options={hubOptions}
              />
            </div>
          )}
          <Link href="/admin/hubs">
            <Button variant="primary" size="sm">
              + Add Collection Point
            </Button>
          </Link>
          {cpId && (
            <Button
              variant="outline"
              size="sm"
              loading={stockRefreshing}
              onClick={() => {
                void refreshStock();
                void refreshQueue();
              }}
            >
              Refresh
            </Button>
          )}
        </div>
      </div>

      {hubsLoaded && hubOptions.length === 0 && (
        <Card className="border-dashed border-[#D6CFC4] text-center py-10 space-y-3">
          <p className="text-base font-extrabold text-[#0F2C2E]">
            No collection points configured yet
          </p>
          <p className="text-sm text-[#5B6472] max-w-md mx-auto">
            Add your first collection hub so Donor pickups can auto-assign to
            the nearest hub and inventory can be tracked here.
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <Link href="/admin/hubs">
              <Button variant="primary">+ Add Collection Point</Button>
            </Link>
            <Link href="/admin/users">
              <Button variant="secondary">Register Volunteer / Shelter</Button>
            </Link>
          </div>
        </Card>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Total Available
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#15803D] tabular-nums">
            {totals.available}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Reserved for Claims
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#B45309] tabular-nums">
            {totals.reserved}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Drop-Offs Waiting
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F3D3E] tabular-nums">
            {queueLoading ? "…" : incomingDropOffs}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Handovers Waiting
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#D9531E] tabular-nums">
            {queueLoading ? "…" : outgoingHandovers}
          </p>
        </Card>
      </div>

      {stockError && <Alert tone="error">{stockError}</Alert>}

      {/* Per-item Live Stock Cards */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-[#0F2C2E]">
            Live Per-Item Inventory
          </h2>
          <div className="flex gap-2">
            <Link href="/admin/users">
              <Button size="sm" variant="secondary">
                Register Volunteer / Shelter
              </Button>
            </Link>
            <Link href={`/admin/stock?cp=${encodeURIComponent(cpId)}`}>
              <Button size="sm" variant="outline">
                Full Stock Ledger
              </Button>
            </Link>
            <Link href={`/admin/queue?cp=${encodeURIComponent(cpId)}`}>
              <Button size="sm" variant="primary">
                Open CPQ Queue ({incomingDropOffs + outgoingHandovers})
              </Button>
            </Link>
          </div>
        </div>

        {stockLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stockList.map((stock) => (
              <StockSummaryCard key={stock.itemType} stock={stock} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <RoleGuard allowedRoles={["Admin"]}>
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <AdminOverviewContent />
      </Suspense>
    </RoleGuard>
  );
}
