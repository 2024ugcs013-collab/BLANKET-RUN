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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/20 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/30 p-1.5 backdrop-blur-xl">
          {hubOptions.length > 0 && (
            <div className="w-auto min-w-[140px] max-w-[220px]">
              <Select
                aria-label="Collection Point"
                value={cpId}
                onChange={(e) => setCpId(e.target.value)}
                options={hubOptions}
                className="!min-h-[30px] !rounded-lg !border-white/15 !bg-white/10 !py-1 !pl-2.5 !pr-7 !text-xs !text-white"
              />
            </div>
          )}
          <Link href="/admin/hubs">
            <Button
              variant="primary"
              size="sm"
              className="!min-h-[30px] !rounded-lg !px-2.5 !py-1 !text-xs"
            >
              + Add Hub
            </Button>
          </Link>
          {cpId && (
            <Button
              variant="outline"
              size="sm"
              loading={stockRefreshing}
              className="!min-h-[30px] !rounded-lg !border-white/20 !bg-white/10 !px-2.5 !py-1 !text-xs !text-white hover:!bg-white/20"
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
        <Card className="border-dashed border-white/60 bg-white/88 text-center py-12 space-y-3">
          <p className="text-base font-semibold text-[#102D49]">
            No collection points configured yet
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Link href="/admin/hubs">
              <Button variant="primary">+ Add Hub</Button>
            </Link>
            <Link href="/admin/users">
              <Button variant="secondary">Manage Users</Button>
            </Link>
          </div>
        </Card>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Card className="p-4 sm:p-5 bg-[#DCEAF5]/90 border-white/60">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Total Available
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
            {totals.available}
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Reserved for Claims
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
            {totals.reserved}
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Drop-Offs Waiting
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
            {queueLoading ? "…" : incomingDropOffs}
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#52677C]">
            Handovers Waiting
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-semibold text-[#102D49] tabular-nums">
            {queueLoading ? "…" : outgoingHandovers}
          </p>
        </Card>
      </div>

      {stockError && (
        <Alert tone="error" className="mx-auto max-w-[1440px]">
          {stockError}
        </Alert>
      )}

      {/* Per-item Live Stock Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white">
            Inventory
          </h2>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/stock?cp=${encodeURIComponent(cpId)}`}>
              <Button
                size="sm"
                variant="outline"
                className="!border-white/20 !bg-white/10 !text-white hover:!bg-white/20"
              >
                Stock Ledger
              </Button>
            </Link>
            <Link href={`/admin/queue?cp=${encodeURIComponent(cpId)}`}>
              <Button size="sm" variant="primary">
                View Queue ({incomingDropOffs + outgoingHandovers})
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
              <StockSummaryCard
                key={stock.itemType}
                stock={stock}
              />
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
