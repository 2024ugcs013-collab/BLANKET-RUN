"use client";

import React, { useMemo, useState } from "react";
import { formatDistanceKm, formatItemsSummary } from "@/lib/format";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Button } from "@/components/ui/Button";
import type { NearbyItem } from "@/types/api";

export interface NearbyMapProps {
  center: { lat: number; lng: number };
  items: NearbyItem[];
  onSelectItem?: (item: NearbyItem) => void;
  emptyText?: string;
}

function getItemKey(item: NearbyItem): string {
  if (item.entityType === "CollectionPoint") return item.collectionPointId;
  if (item.entityType === "PickupRequest") return item.pickupId;
  return item.requestId;
}

function getItemTitle(item: NearbyItem): string {
  if (item.entityType === "CollectionPoint") return item.name;
  if (item.entityType === "PickupRequest") return item.pickupAddress;
  return item.shelterName;
}

export function NearbyMap({
  center,
  items,
  onSelectItem,
  emptyText = "No nearby items within range.",
}: NearbyMapProps) {
  const [viewMode, setViewMode] = useState<"split" | "map" | "list">("split");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const bounds = useMemo(() => {
    const lats = [center.lat, ...items.map((i) => i.lat)];
    const lngs = [center.lng, ...items.map((i) => i.lng)];
    const minLat = Math.min(...lats) - 0.015;
    const maxLat = Math.max(...lats) + 0.015;
    const minLng = Math.min(...lngs) - 0.015;
    const maxLng = Math.max(...lngs) + 0.015;
    return {
      minLat,
      maxLat,
      minLng,
      maxLng,
      latSpan: Math.max(0.02, maxLat - minLat),
      lngSpan: Math.max(0.02, maxLng - minLng),
    };
  }, [center, items]);

  const toPercent = (lat: number, lng: number) => {
    const x = ((lng - bounds.minLng) / bounds.lngSpan) * 86 + 7;
    const y = (1 - (lat - bounds.minLat) / bounds.latSpan) * 82 + 9;
    return { x: Math.max(6, Math.min(94, x)), y: Math.max(8, Math.min(92, y)) };
  };

  const centerPos = toPercent(center.lat, center.lng);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#5B6472]">
          Showing {items.length} nearby Delhi {items.length === 1 ? "match" : "matches"}
        </p>
        <div className="inline-flex rounded-xl border border-[#D6CCC0] bg-white p-0.5">
          {(["split", "map", "list"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={[
                "rounded-lg px-3 py-1 text-xs font-semibold capitalize cursor-pointer",
                viewMode === mode
                  ? "bg-[#0F3D3E] text-white"
                  : "text-[#475569] hover:bg-[#FAF7F2]",
              ].join(" ")}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D6CCC0] bg-[#FAF7F2] p-8 text-center text-sm text-[#64748B]">
          {emptyText}
        </div>
      ) : (
        <div
          className={[
            "grid gap-4",
            viewMode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1",
          ].join(" ")}
        >
          {viewMode !== "list" && (
            <div className="relative h-72 sm:h-80 overflow-hidden rounded-2xl border border-[#D6CCC0] bg-gradient-to-br from-[#EFE9DC] via-[#F7F3EA] to-[#E6EFEA]">
              {/* Subtle Delhi grid lines */}
              <svg
                className="absolute inset-0 h-full w-full opacity-35"
                aria-hidden="true"
              >
                <defs>
                  <pattern
                    id="delhi-grid"
                    width="32"
                    height="32"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 32 0 L 0 0 0 32"
                      fill="none"
                      stroke="#B8C2BA"
                      strokeWidth="0.7"
                    />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#delhi-grid)" />
              </svg>

              {/* Center marker */}
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
                style={{ left: `${centerPos.x}%`, top: `${centerPos.y}%` }}
                title="Your current reference location"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#0F3D3E] ring-4 ring-[#0F3D3E]/25" />
              </div>

              {/* Nearby pins */}
              {items.map((item) => {
                const key = getItemKey(item);
                const pos = toPercent(item.lat, item.lng);
                const active = selectedId === key;
                const pinBg =
                  item.entityType === "CollectionPoint"
                    ? "bg-[#0F3D3E]"
                    : item.entityType === "PickupRequest"
                      ? "bg-[#D9531E]"
                      : item.urgency === "1_CRITICAL"
                        ? "bg-[#DC2626]"
                        : "bg-[#B45309]";

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSelectedId(key);
                      onSelectItem?.(item);
                    }}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className={[
                      "absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-1 rounded-full border-2 border-white px-2.5 py-1 text-[11px] font-bold text-white shadow-md transition-transform cursor-pointer",
                      pinBg,
                      active ? "scale-110 ring-2 ring-[#0F2C2E]" : "hover:scale-105",
                    ].join(" ")}
                  >
                    <span>
                      {item.entityType === "CollectionPoint"
                        ? "Hub"
                        : item.entityType === "PickupRequest"
                          ? "Pickup"
                          : "Shelter"}
                    </span>
                    <span className="opacity-85">{formatDistanceKm(item.distanceKm)}</span>
                  </button>
                );
              })}

              <div className="absolute bottom-2.5 left-2.5 rounded-lg bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#334155] shadow-xs">
                Delhi NCR Geo Grid · Tap any pin to open
              </div>
            </div>
          )}

          {viewMode !== "map" && (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {items.map((item) => {
                const key = getItemKey(item);
                const active = selectedId === key;

                return (
                  <div
                    key={key}
                    className={[
                      "flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors",
                      active
                        ? "border-[#0F3D3E] bg-[#F0F7F6]"
                        : "border-[#E6DED3] bg-white hover:bg-[#FAF7F2]",
                    ].join(" ")}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#0F2C2E] truncate">
                          {getItemTitle(item)}
                        </p>
                        {item.entityType === "PickupRequest" && (
                          <StatusBadge kind="pickup" value={item.status} />
                        )}
                        {item.entityType === "ShelterRequest" && (
                          <StatusBadge kind="urgency" value={item.urgency} />
                        )}
                      </div>

                      <p className="text-xs text-[#5B6472]">
                        {item.entityType === "CollectionPoint" && item.address}
                        {item.entityType === "PickupRequest" &&
                          `Est: ${formatItemsSummary(item.estimatedItems)}`}
                        {item.entityType === "ShelterRequest" &&
                          `${item.remainingTotal} units still needed`}
                      </p>

                      <p className="text-[11px] font-semibold text-[#0F3D3E]">
                        {formatDistanceKm(item.distanceKm)} away
                      </p>
                    </div>

                    {onSelectItem && (
                      <Button
                        type="button"
                        size="sm"
                        variant={active ? "secondary" : "outline"}
                        onClick={() => {
                          setSelectedId(key);
                          onSelectItem(item);
                        }}
                      >
                        Open
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
