"use client";

import React, { useMemo, useState } from "react";
import { formatDistanceKm, formatItemsSummary } from "@/lib/format";
import {
  LocationMap,
  type MapPinItem,
  type MapPinKind,
} from "@/components/maps/LocationMap";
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
  if (item.entityType === "CollectionPoint") return `cp:${item.collectionPointId}`;
  if (item.entityType === "PickupRequest") return `pickup:${item.pickupId}`;
  return `req:${item.requestId}`;
}

function getItemTitle(item: NearbyItem): string {
  if (item.entityType === "CollectionPoint") return item.name;
  if (item.entityType === "PickupRequest") return item.pickupAddress;
  return item.shelterName;
}

function getPinKind(item: NearbyItem): MapPinKind {
  if (item.entityType === "CollectionPoint") return "collectionPoint";
  if (item.entityType === "PickupRequest") return "pickup";
  return "shelter";
}

function getBadgeDotColor(item: NearbyItem): string {
  if (item.entityType === "CollectionPoint") return "bg-[#DC2626]";
  if (item.entityType === "PickupRequest") return "bg-[#102D49]";
  return "bg-[#7C3AED]";
}

export function NearbyMap({
  center,
  items,
  onSelectItem,
  emptyText = "No nearby items within range.",
}: NearbyMapProps) {
  const [viewMode, setViewMode] = useState<"split" | "map" | "list">("split");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const itemByKey = useMemo(() => {
    const map = new Map<string, NearbyItem>();
    for (const item of items) {
      map.set(getItemKey(item), item);
    }
    return map;
  }, [items]);

  const pins = useMemo<MapPinItem[]>(
    () =>
      items.map((item) => ({
        id: getItemKey(item),
        kind: getPinKind(item),
        name: getItemTitle(item),
        lat: item.lat,
        lng: item.lng,
      })),
    [items]
  );

  const activeId = hoveredId ?? selectedId;

  const handleSelectKey = (key: string) => {
    const item = itemByKey.get(key);
    if (!item) return;
    setSelectedId(key);
    onSelectItem?.(item);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-[#DCEAF5]">
          Showing {items.length} nearby Delhi {items.length === 1 ? "match" : "matches"}
        </p>
        <div className="inline-flex rounded-xl border border-[#D8E3EC] bg-white p-0.5">
          {(["split", "map", "list"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={[
                "rounded-lg px-3 py-1 text-xs font-medium capitalize cursor-pointer transition-colors",
                viewMode === mode
                  ? "bg-[#102D49] text-white"
                  : "text-[#52677C] hover:bg-[#EDF4FA] hover:text-[#102D49]",
              ].join(" ")}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/50 bg-white/88 backdrop-blur-md p-8 text-center text-sm text-[#52677C]">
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
            <LocationMap
              center={center}
              pins={pins}
              activeId={activeId}
              showCenterMarker
              heightClassName={viewMode === "map" ? "h-96 sm:h-[28rem]" : "h-72 sm:h-80"}
              onSelectPin={(pin) => handleSelectKey(pin.id)}
              onHoverPin={setHoveredId}
            />
          )}

          {viewMode !== "map" && (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {items.map((item) => {
                const key = getItemKey(item);
                const active = activeId === key;
                const isRaisedPickup =
                  item.entityType === "PickupRequest" &&
                  item.isActivate === true &&
                  (!item.slotEndAt || Date.parse(item.slotEndAt) > Date.now());

                return (
                  <div
                    key={key}
                    onMouseEnter={() => setHoveredId(key)}
                    onMouseLeave={() => setHoveredId((prev) => (prev === key ? null : prev))}
                    className={[
                      "flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors",
                      active
                        ? "border-[#102D49] bg-[#EDF4FA]"
                        : "border-[#D8E3EC] bg-white hover:bg-[#F8FBFF]",
                    ].join(" ")}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${getBadgeDotColor(item)}`}
                          aria-hidden="true"
                        />
                        <p className="text-sm font-semibold text-[#102D49] truncate">
                          {getItemTitle(item)}
                        </p>
                        {item.entityType === "CollectionPoint" && (
                          <span className="rounded-full border border-[#C6DAEB] bg-[#EDF4FA] px-2 py-0.5 text-[10px] font-medium text-[#102D49]">
                            Hub
                          </span>
                        )}
                        {isRaisedPickup && (
                          <span className="rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-extrabold text-[#B91C1C]">
                            Active · {(item as { searchRadiusKm?: number }).searchRadiusKm ?? 5} km
                          </span>
                        )}
                        {item.entityType === "PickupRequest" && (
                          <StatusBadge kind="pickup" value={item.status} />
                        )}
                        {item.entityType === "ShelterRequest" && (
                          <StatusBadge kind="urgency" value={item.urgency} />
                        )}
                      </div>

                      <p className="text-xs text-[#52677C]">
                        {item.entityType === "CollectionPoint" && item.address}
                        {item.entityType === "PickupRequest" &&
                          `Items: ${formatItemsSummary(item.items)}`}
                        {item.entityType === "ShelterRequest" && (() => {
                          const need = item.need ?? {
                            jackets: item.lines?.JACKET?.remaining ?? 0,
                            sweaters: item.lines?.SWEATER?.remaining ?? 0,
                            blanket: item.lines?.BLANKET?.remaining ?? 0,
                            "socks(pairs)": item.lines?.SOCKS?.remaining ?? 0,
                          };
                          const parts = Object.entries(need)
                            .filter(([, count]) => count > 0)
                            .map(([label, count]) => `${label}: ${count}`);
                          return parts.length > 0
                            ? `Need: ${parts.join(" · ")}`
                            : `${item.remainingTotal} units still needed`;
                        })()}
                      </p>

                      {item.entityType === "PickupRequest" &&
                        item.availabilitySlot && (
                          <p className="text-[11px] font-semibold text-[#C2410C]">
                            Donor available: {item.availabilitySlot}
                          </p>
                        )}

                      <p className="text-[11px] font-medium text-[#102D49] tabular-nums">
                        {formatDistanceKm(item.distanceKm)} away
                      </p>
                    </div>

                    {onSelectItem && (
                      <Button
                        type="button"
                        size="sm"
                        variant={active ? "secondary" : "outline"}
                        onClick={() => handleSelectKey(key)}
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
