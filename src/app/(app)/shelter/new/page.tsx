"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { URGENCY_META, URGENCY_ORDER } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { sumItems } from "@/lib/format";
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
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import type { Urgency } from "@/types/api";

function ShelterNewRequestContent() {
  const router = useRouter();
  const { user } = useAuthRole();

  const [shelterName, setShelterName] = useState("Yamuna Pushta Night Shelter");
  const [urgency, setUrgency] = useState<Urgency>("1_CRITICAL");
  const [requestedItems, setRequestedItems] = useState<Record<string, number>>({
    BLANKET: 10,
  });
  const [location, setLocation] = useState<LocationValue>({
    address: "Near Yamuna Pushta, Delhi 110006",
    lat: 28.6675,
    lng: 77.2285,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const s = await apiClient.getShelterProfile({ shelterId: user?.sub });
        if (active && s) {
          setShelterName(s.name);
          setLocation({
            address: s.address,
            lat: s.lat,
            lng: s.lng,
          });
        }
      } catch {
        // ignore
      }
    }
    if (user?.sub) void loadProfile();
    return () => {
      active = false;
    };
  }, [user?.sub]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!shelterName.trim()) {
      setError("Shelter name is required.");
      return;
    }
    if (sumItems(requestedItems) <= 0) {
      setError("Add at least 1 winter item to request.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiClient.createShelterRequest({
        shelterName: shelterName.trim(),
        urgency,
        requestedItems,
        lat: location.lat,
        lng: location.lng,
      });
      router.push(`/shelter/requests/${created.requestId}`);
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <Link
          href="/shelter"
          className="text-xs font-medium text-[#DCEAF5] hover:text-white hover:underline"
        >
          ← Back to Shelter Requests
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
          Create Shelter Supply Request
        </h1>
      </div>

      <Card elevated>
        <CardHeader>
          <div>
            <CardTitle>Urgency & Required Quantities</CardTitle>
            <CardDescription>
              Nearby volunteers will be able to claim full or partial quantities
              from active collection hubs.
            </CardDescription>
          </div>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <Alert tone="error">{error}</Alert>}

          <Input
            label="Shelter Name"
            value={shelterName}
            onChange={(e) => setShelterName(e.target.value)}
            required
          />

          <Select
            label="Urgency Level"
            value={urgency}
            onChange={(e) => setUrgency(e.target.value as Urgency)}
            hint={URGENCY_META[urgency].description}
            options={URGENCY_ORDER.map((u) => ({
              value: u,
              label: URGENCY_META[u].label,
            }))}
          />

          <ItemLineEditor
            value={requestedItems}
            onChange={setRequestedItems}
            helperLabel="Requested Winter Essentials"
          />

          <LocationPicker
            value={location}
            onChange={setLocation}
            addressLabel="Shelter Delivery Address"
          />

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Button type="submit" loading={submitting} fullWidth>
              Publish Request
            </Button>
            <Link href="/shelter" className="sm:w-36">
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

export default function ShelterNewRequestPage() {
  return (
    <RoleGuard allowedRoles={["Shelter"]}>
      <ShelterNewRequestContent />
    </RoleGuard>
  );
}
