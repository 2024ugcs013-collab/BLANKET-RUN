"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { DEFAULT_RADIUS_KM, DELHI_CENTER } from "@/lib/constants";
import { formatCoordinates, formatDistanceKm } from "@/lib/format";
import { useRealtimeChannel } from "@/hooks/useRealtimeChannel";
import { RoleGuard } from "@/components/auth/RoleGuard";
import {
  LocationPicker,
  type LocationValue,
} from "@/components/forms/LocationPicker";
import { NearbyMap } from "@/components/maps/NearbyMap";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type {
  NearbyCollectionPoint,
  NearbyItem,
  NearbyPrefix,
} from "@/types/api";

type DiscoverFilter = "ALL" | NearbyPrefix;

function resolveTabFilter(tabParam: string | null): DiscoverFilter {
  if (tabParam === "PICKUP") return "PICKUP#";
  if (tabParam === "CP") return "CP#";
  if (tabParam === "REQ") return "REQ#";
  return "ALL";
}

function VolunteerDiscoverContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const [filter, setFilter] = useState<DiscoverFilter>(() =>
    resolveTabFilter(tabParam)
  );
  const [radiusKm, setRadiusKm] = useState<number>(DEFAULT_RADIUS_KM);
  const [location, setLocation] = useState<LocationValue>({
    address: DELHI_CENTER.address,
    lat: DELHI_CENTER.lat,
    lng: DELHI_CENTER.lng,
  });
  const [showLocationEditor, setShowLocationEditor] = useState(false);
  const [selectedHub, setSelectedHub] = useState<NearbyCollectionPoint | null>(
    null
  );

  useEffect(() => {
    if (tabParam) {
      setFilter(resolveTabFilter(tabParam));
    }
  }, [tabParam]);

  const fetcher = useCallback(async () => {
    if (filter === "ALL") {
      const [reqs, cps] = await Promise.all([
        apiClient.listNearby({
          lat: location.lat,
          lng: location.lng,
          prefix: "REQ#",
          radiusKm,
        }),
        apiClient.listNearby({
          lat: location.lat,
          lng: location.lng,
          prefix: "CP#",
          radiusKm,
        }),
      ]);
      return [...reqs, ...cps].sort((a, b) => a.distanceKm - b.distanceKm);
    }

    return apiClient.listNearby({
      lat: location.lat,
      lng: location.lng,
      prefix: filter,
      radiusKm,
    });
  }, [location.lat, location.lng, filter, radiusKm]);

  const channelPrefix = filter === "ALL" ? "ALL" : filter.replace("#", "");
  const { data: items = [], loading, refreshing, error, refresh } =
    useRealtimeChannel<NearbyItem[]>(
      `geo:${channelPrefix}-${radiusKm}:open`,
      fetcher,
      { initialData: [] }
    );

  const handleSelectItem = (item: NearbyItem) => {
    if (item.entityType === "PickupRequest") {
      router.push(
        `/volunteer/pickups/${item.pickupId}?donorId=${encodeURIComponent(item.donorId)}`
      );
    } else if (item.entityType === "ShelterRequest") {
      router.push(
        `/volunteer/requests/${item.requestId}?shelterId=${encodeURIComponent(item.shelterId)}`
      );
    } else {
      setSelectedHub(item);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#DCEAF5]">
            Delhi NCR Geo Discovery
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Discover Nearby Runs
          </h1>
          <p className="mt-1 text-sm text-[#DCEAF5]/85">
            View night shelters in purple and collection hubs in red. Hover any
            pin for its name and click to open its profile.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowLocationEditor((v) => !v)}
          >
            {showLocationEditor ? "Hide Reference Point" : "Change Location"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            loading={refreshing}
            onClick={() => void refresh()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {showLocationEditor && (
        <LocationPicker
          value={location}
          onChange={setLocation}
          addressLabel="Reference Point"
        />
      )}

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { value: "ALL", label: "Shelters & Hubs" },
                { value: "REQ#", label: "Shelter Requests" },
                { value: "PICKUP#", label: "Open Donor Pickups" },
                { value: "CP#", label: "Collection Hubs" },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.value}
                size="sm"
                variant={filter === tab.value ? "secondary" : "outline"}
                onClick={() => setFilter(tab.value)}
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="w-36">
            <Select
              aria-label="Search radius"
              value={String(radiusKm)}
              onChange={(e) => setRadiusKm(Number.parseInt(e.target.value, 10))}
              options={[
                { value: "5", label: "Within 5 km" },
                { value: "15", label: "Within 15 km" },
                { value: "25", label: "Within 25 km" },
                { value: "40", label: "Within 40 km" },
              ]}
            />
          </div>
        </div>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <CardSkeleton lines={5} />
      ) : (
        <NearbyMap
          center={{ lat: location.lat, lng: location.lng }}
          items={items}
          onSelectItem={handleSelectItem}
          emptyText="No open matches in this radius. Try expanding the search radius."
        />
      )}

      <Modal
        open={Boolean(selectedHub)}
        onClose={() => setSelectedHub(null)}
        title={selectedHub?.name || "Collection Point"}
        description="Collection Hub Profile"
        footer={
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSelectedHub(null)}
          >
            Close
          </Button>
        }
      >
        {selectedHub && (
          <div className="space-y-2.5 text-sm text-[#52677C]">
            <p>
              <span className="font-semibold text-[#102D49]">Hub ID:</span>{" "}
              <span className="font-mono text-xs">{selectedHub.collectionPointId}</span>
            </p>
            <p>
              <span className="font-semibold text-[#102D49]">Address:</span>{" "}
              {selectedHub.address}
            </p>
            <p className="tabular-nums">
              <span className="font-semibold text-[#102D49]">Distance:</span>{" "}
              {formatDistanceKm(selectedHub.distanceKm)} away
            </p>
            <p className="tabular-nums text-xs text-[#52677C]">
              Coordinates: {formatCoordinates(selectedHub.lat, selectedHub.lng)}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function VolunteerDiscoverPage() {
  return (
    <RoleGuard allowedRoles={["Volunteer"]}>
      <Suspense fallback={<CardSkeleton lines={5} />}>
        <VolunteerDiscoverContent />
      </Suspense>
    </RoleGuard>
  );
}
