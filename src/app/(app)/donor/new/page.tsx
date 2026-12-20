"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { parseDomainError } from "@/lib/auth-helpers";
import { sumItems, toIstDateInput } from "@/lib/format";
import { useAuthRole } from "@/hooks/useAuthRole";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { ItemLineEditor } from "@/components/forms/ItemLineEditor";
import {
  LocationPicker,
  type LocationValue,
} from "@/components/forms/LocationPicker";
import {
  getDefaultPickupSlotValue,
  PickupSlotPicker,
  resolvePickupSlotValue,
  type PickupSlotValue,
} from "@/components/forms/PickupSlotPicker";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

function DonorNewPickupContent() {
  const router = useRouter();
  const { user } = useAuthRole();

  const todayIst = toIstDateInput();

  const [items, setItems] = useState<Record<string, number>>({
    BLANKET: 4,
  });
  const [slotValue, setSlotValue] = useState<PickupSlotValue>(() =>
    getDefaultPickupSlotValue()
  );
  const [location, setLocation] = useState<LocationValue>({
    address: "B-14, Saket, New Delhi 110017",
    lat: 28.5245,
    lng: 77.2066,
  });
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (sumItems(items) <= 0) {
      setError("Please add at least 1 winter item to schedule a pickup.");
      return;
    }
    if (!slotValue.pickupDate || slotValue.pickupDate < todayIst) {
      setError("Please choose a pickup date from today onward.");
      return;
    }
    const resolvedSlot = resolvePickupSlotValue(slotValue);
    if (!resolvedSlot || !resolvedSlot.isValid) {
      setError("Please select an upcoming 2-hour availability slot.");
      return;
    }
    if (!location.address.trim()) {
      setError("Please enter a pickup address.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiClient.createPickupRequest({
        items,
        pickupAddress: location.address.trim(),
        availabilitySlot: resolvedSlot.availabilitySlot,
        slotStartAt: resolvedSlot.slotStartAt,
        slotEndAt: resolvedSlot.slotEndAt,
        lat: location.lat,
        lng: location.lng,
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
            className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
          >
            ← Back to My Pickups
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Schedule a Donation Pickup
          </h1>
        </div>
      </div>

      <Card elevated>
        <CardHeader>
          <div>
            <CardTitle>Donation Items &amp; Pickup Point</CardTitle>
            <CardDescription>
              We automatically assign the nearest collection hub and generate a
              6-digit handover OTP for your pickup.
            </CardDescription>
          </div>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <Alert tone="error">{error}</Alert>}

          <ItemLineEditor
            value={items}
            onChange={setItems}
            helperLabel="Donation Quantities"
          />

          <PickupSlotPicker value={slotValue} onChange={setSlotValue} />

          <LocationPicker
            value={location}
            onChange={setLocation}
            addressLabel="Pickup Address (Delhi NCR)"
          />

          <Alert tone="info">
            The nearest active collection hub is assigned automatically using
            your pickup coordinates.
          </Alert>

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
