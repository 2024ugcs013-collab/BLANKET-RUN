"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { DELHI_CENTER } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { formatDistanceKm, sumItems } from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { ItemLineEditor } from "@/components/forms/ItemLineEditor";
import {
  LocationPicker,
  type LocationValue,
} from "@/components/forms/LocationPicker";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import type { NearbyCollectionPoint } from "@/types/api";

function DonorNewPickupContent() {
  const router = useRouter();
  const { user } = useAuthRole();

  const [estimatedItems, setEstimatedItems] = useState<Record<string, number>>({
    BLANKET: 4,
  });
  const [location, setLocation] = useState<LocationValue>({
    address: "B-14, Saket, New Delhi 110017",
    lat: 28.5245,
    lng: 77.2066,
  });
  const [hubs, setHubs] = useState<NearbyCollectionPoint[]>([]);
  const [collectionPointId, setCollectionPointId] = useState("cp_01J9A");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadDefaults() {
      try {
        const dash = await apiClient.getDonorDashboard({ donorId: user?.sub });
        if (active && dash.donor) {
          setLocation({
            address: dash.donor.address,
            lat: dash.donor.lat,
            lng: dash.donor.lng,
          });
        }
      } catch {
        // fallback to default Delhi coordinates
      }
    }
    if (user?.sub) void loadDefaults();
    return () => {
      active = false;
    };
  }, [user?.sub]);

  useEffect(() => {
    let active = true;
    async function loadHubs() {
      try {
        const nearby = await apiClient.listNearby({
          lat: location.lat || DELHI_CENTER.lat,
          lng: location.lng || DELHI_CENTER.lng,
          prefix: "CP#",
          radiusKm: 35,
        });
        if (!active) return;
        const cps = nearby.filter(
          (i): i is NearbyCollectionPoint => i.entityType === "CollectionPoint"
        );
        setHubs(cps);
        if (cps.length > 0 && !cps.some((c) => c.collectionPointId === collectionPointId)) {
          setCollectionPointId(cps[0].collectionPointId);
        }
      } catch {
        // keep default cp_01J9A
      }
    }
    void loadHubs();
    return () => {
      active = false;
    };
  }, [location.lat, location.lng]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (sumItems(estimatedItems) <= 0) {
      setError("Please add at least 1 winter item to schedule a pickup.");
      return;
    }
    if (!location.address.trim()) {
      setError("Please enter a pickup address.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiClient.createPickupRequest({
        estimatedItems,
        pickupAddress: location.address.trim(),
        lat: location.lat,
        lng: location.lng,
        collectionPointId,
      });
      router.push(`/donor/pickups/${created.pickupId}`);
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <Link
            href="/donor"
            className="text-xs font-bold text-[#0F3D3E] hover:underline"
          >
            ← Back to My Pickups
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-[#0F2C2E]">
            Schedule a Donation Pickup
          </h1>
        </div>
      </div>

      <Card elevated>
        <CardHeader>
          <div>
            <CardTitle>Estimated Items & Pickup Point</CardTitle>
            <CardDescription>
              Volunteers verify final item counts on arrival before generating
              your handover OTP.
            </CardDescription>
          </div>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <Alert tone="error">{error}</Alert>}

          <ItemLineEditor
            value={estimatedItems}
            onChange={setEstimatedItems}
            helperLabel="Estimated Donation Quantities"
          />

          <LocationPicker
            value={location}
            onChange={setLocation}
            addressLabel="Pickup Address (Delhi NCR)"
          />

          <Select
            label="Destination Collection Hub"
            value={collectionPointId}
            onChange={(e) => setCollectionPointId(e.target.value)}
            hint="Nearest active ShelterSync hub where your volunteer will check in items."
            options={
              hubs.length > 0
                ? hubs.map((h) => ({
                    value: h.collectionPointId,
                    label: `${h.name} (${formatDistanceKm(h.distanceKm)})`,
                  }))
                : [{ value: "cp_01J9A", label: "Connaught Place Collection Hub" }]
            }
          />

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Button type="submit" loading={submitting} fullWidth>
              Create Pickup Request
            </Button>
            <Link href="/donor" className="sm:w-36">
              <Button type="button" variant="outline" fullWidth>
                Cancel
              </Button>
            </Link>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default function DonorNewPickupPage() {
  return (
    <RoleGuard allowedRoles={["Donor"]}>
      <DonorNewPickupContent />
    </RoleGuard>
  );
}
