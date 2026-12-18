"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { DEFAULT_RADIUS_KM, DELHI_CENTER } from "@/lib/constants";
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
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { NearbyItem, NearbyPrefix } from "@/types/api";

function resolveTabPrefix(tabParam: string | null): NearbyPrefix {
  if (tabParam === "PICKUP") return "PICKUP#";
  if (tabParam === "CP") return "CP#";
  return "REQ#";
}

function VolunteerDiscoverContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const [prefix, setPrefix] = useState<NearbyPrefix>(() =>
    resolveTabPrefix(tabParam)
  );
  const [radiusKm, setRadiusKm] = useState<number>(DEFAULT_RADIUS_KM);
  const [location, setLocation] = useState<LocationValue>({
    address: DELHI_CENTER.address,
    lat: DELHI_CENTER.lat,
    lng: DELHI_CENTER.lng,
  });
  const [showLocationEditor, setShowLocationEditor] = useState(false);

  useEffect(() => {
    if (tabParam) {
      setPrefix(resolveTabPrefix(tabParam));
    }
  }, [tabParam]);

  const fetcher = useCallback(async () => {
    return apiClient.listNearby({
      lat: location.lat,
      lng: location.lng,
      prefix,
      radiusKm,
    });
  }, [location.lat, location.lng, prefix, radiusKm]);

  const { data: items = [], loading, refreshing, error, refresh } =
    useRealtimeChannel<NearbyItem[]>(
      `geo:${prefix.replace("#", "")}-${radiusKm}:open`,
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
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9531E]">
            Delhi NCR Geo Discovery
          </p>
          <h1 className="text-2xl font-extrabold text-[#0F2C2E]">
            Discover Nearby Runs
          </h1>
          <p className="text-sm text-[#5B6472]">
            Filter open shelter requests, donor pickups, and collection hubs.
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
                { prefix: "REQ#", label: "Shelter Requests" },
                { prefix: "PICKUP#", label: "Open Donor Pickups" },
                { prefix: "CP#", label: "Collection Hubs" },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.prefix}
                size="sm"
                variant={prefix === tab.prefix ? "secondary" : "outline"}
                onClick={() => setPrefix(tab.prefix)}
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
