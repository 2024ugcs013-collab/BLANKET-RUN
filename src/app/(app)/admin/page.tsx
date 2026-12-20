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
    <div
      className="relative min-h-[calc(100vh-7rem)] w-full space-y-6 overflow-hidden px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10"
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-extrabold uppercase tracking-[0.2em] text-sky-200">
            ShelterSync · Admin
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Hub overview
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/15 bg-slate-950/30 p-2 backdrop-blur-xl">
          {hubOptions.length > 0 && (
            <div className="w-64">
              <Select
                aria-label="Collection Point"
                value={cpId}
                onChange={(e) => setCpId(e.target.value)}
                options={hubOptions}
                className="!border-white/15 !bg-white/10 !text-white"
              />
            </div>
          )}
          <Link href="/admin/hubs">
            <Button variant="primary" size="sm">
              + Add Hub
            </Button>
          </Link>
          {cpId && (
            <Button
              variant="outline"
              size="sm"
              loading={stockRefreshing}
              className="!border-white/20 !bg-white/10 !text-white hover:!bg-white/20"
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
        <Card className="mx-auto max-w-[1440px] space-y-3 border-dashed !border-white/25 !bg-slate-950/35 py-8 text-center text-white shadow-xl backdrop-blur-xl">
          <p className="text-base font-extrabold transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03] hover:text-sky-100">
            No hubs yet
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <Link href="/admin/hubs">
              <Button variant="primary">+ Add Hub</Button>
            </Link>
            <Link href="/admin/users">
              <Button variant="secondary">Manage Users</Button>
            </Link>
          </div>
        </Card>
      )}

      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="group !border-white/20 !bg-slate-950/35 p-4 text-white shadow-xl backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:!bg-slate-950/45 hover:shadow-2xl">
          <p className="origin-left text-xs font-semibold text-slate-200 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:scale-[1.03] group-hover:text-white group-hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.55)]">
            Available
          </p>
          <p className="mt-1 text-2xl font-extrabold text-sky-100 tabular-nums">
            {totals.available}
          </p>
        </Card>
        <Card className="group !border-white/20 !bg-slate-950/35 p-4 text-white shadow-xl backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:!bg-slate-950/45 hover:shadow-2xl">
          <p className="origin-left text-xs font-semibold text-slate-200 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:scale-[1.03] group-hover:text-white group-hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.55)]">
            Reserved
          </p>
          <p className="mt-1 text-2xl font-extrabold text-amber-300 tabular-nums">
            {totals.reserved}
          </p>
        </Card>
        <Card className="group !border-white/20 !bg-slate-950/35 p-4 text-white shadow-xl backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:!bg-slate-950/45 hover:shadow-2xl">
          <p className="origin-left text-xs font-semibold text-slate-200 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:scale-[1.03] group-hover:text-white group-hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.55)]">
            Drop-offs
          </p>
          <p className="mt-1 text-2xl font-extrabold text-sky-200 tabular-nums">
            {queueLoading ? "…" : incomingDropOffs}
          </p>
        </Card>
        <Card className="group !border-white/20 !bg-slate-950/35 p-4 text-white shadow-xl backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:!bg-slate-950/45 hover:shadow-2xl">
          <p className="origin-left text-xs font-semibold text-slate-200 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:scale-[1.03] group-hover:text-white group-hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.55)]">
            Handovers
          </p>
          <p className="mt-1 text-2xl font-extrabold text-sky-100 tabular-nums">
            {queueLoading ? "…" : outgoingHandovers}
          </p>
        </Card>
      </div>

      {stockError && (
        <Alert tone="error" className="mx-auto max-w-[1440px]">
          {stockError}
        </Alert>
      )}

      <section className="mx-auto w-full max-w-[1440px] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-white transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03] hover:text-sky-100">
            Inventory
          </h2>
          <div className="flex gap-2">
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
                Queue ({incomingDropOffs + outgoingHandovers})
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
