"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ulid } from "ulid";
import { apiClient } from "@/lib/amplify-client";
import { DELHI_CENTER } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { RoleGuard } from "@/components/auth/RoleGuard";
import {
  LocationPicker,
  type LocationValue,
} from "@/components/forms/LocationPicker";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { NearbyCollectionPoint } from "@/types/api";

function AdminHubsContent() {
  const [collectionPointId, setCollectionPointId] = useState("");
  const [name, setName] = useState("");
  const [location, setLocation] = useState<LocationValue>({
    address: "",
    lat: DELHI_CENTER.lat,
    lng: DELHI_CENTER.lng,
  });

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [hubs, setHubs] = useState<NearbyCollectionPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const loadHubs = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      const items = await apiClient.listNearby({
        lat: DELHI_CENTER.lat,
        lng: DELHI_CENTER.lng,
        prefix: "CP#",
        radiusKm: 50,
      });
      const cps = items.filter(
        (i): i is NearbyCollectionPoint => i.entityType === "CollectionPoint"
      );
      setHubs(cps);
    } catch (err) {
      setListError(parseDomainError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHubs();
  }, [loadHubs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    const trimmedName = name.trim();
    const trimmedAddress = location.address.trim();
    if (!trimmedName) {
      setFormError("Please enter a collection point name.");
      return;
    }
    if (!trimmedAddress) {
      setFormError("Please enter the collection point address.");
      return;
    }
    if (
      !Number.isFinite(location.lat) ||
      !Number.isFinite(location.lng)
    ) {
      setFormError("Please provide valid latitude and longitude coordinates.");
      return;
    }

    const cpId =
      collectionPointId.trim().replace(/\s+/g, "_") || `cp_${ulid()}`;

    setSubmitting(true);
    try {
      await apiClient.upsertProfile({
        role: "Admin",
        collectionPointId: cpId,
        name: trimmedName,
        address: trimmedAddress,
        lat: location.lat,
        lng: location.lng,
      });

      setSuccessMsg(
        `Saved Collection Point "${trimmedName}" (${cpId}). Donor pickup requests will now auto-assign to it when it is the nearest hub.`
      );
      setCollectionPointId("");
      setName("");
      setLocation({
        address: "",
        lat: DELHI_CENTER.lat,
        lng: DELHI_CENTER.lng,
      });
      await loadHubs();
    } catch (err) {
      setFormError(parseDomainError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#D9531E]">
            Hub Management
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2C2E]">
            Collection Points
          </h1>
          <p className="text-sm text-[#5B6472]">
            Add and manage active collection hubs. Donor pickups automatically
            route to the nearest hub using geo-coordinates.
          </p>
        </div>

        <Link href="/admin">
          <Button size="sm" variant="outline">
            Back to Overview
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <Card elevated className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Add Collection Point</CardTitle>
              <CardDescription>
                Creates a CollectionPoint item in DynamoDB indexed for nearest-hub
                lookup.
              </CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && <Alert tone="error">{formError}</Alert>}
            {successMsg && <Alert tone="success">{successMsg}</Alert>}

            <Input
              label="Collection Point Name"
              placeholder="e.g. South Delhi Relief Hub"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <Input
              label="Collection Point ID (optional)"
              placeholder="Auto-generated if left blank (cp_...)"
              hint="Reuse an existing ID to update that hub."
              value={collectionPointId}
              onChange={(e) => setCollectionPointId(e.target.value)}
            />

            <LocationPicker
              value={location}
              onChange={setLocation}
              addressLabel="Collection Point Address"
            />

            <Button type="submit" fullWidth loading={submitting} variant="primary">
              Save Collection Point
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex-wrap gap-3">
            <div>
              <CardTitle>Active Collection Points</CardTitle>
              <CardDescription>
                Live hubs loaded directly from DynamoDB.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              loading={loading}
              onClick={() => void loadHubs()}
            >
              Refresh
            </Button>
          </CardHeader>

          {listError && (
            <Alert tone="error" className="mb-4">
              {listError}
            </Alert>
          )}

          {loading ? (
            <div className="space-y-3">
              <CardSkeleton lines={2} />
              <CardSkeleton lines={2} />
            </div>
          ) : hubs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6CFC4] bg-[#FAF7F2] p-8 text-center">
              <p className="text-sm font-bold text-[#0F2C2E]">
                No collection points added yet
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Add your first hub using the form on the left so Donors and
                Volunteers can route pickups and claims.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {hubs.map((hub) => (
                <div
                  key={hub.collectionPointId}
                  className="rounded-xl border border-[#E6DED3] bg-[#FAF7F2] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[#0F2C2E]">
                        {hub.name}
                      </p>
                      <p className="text-xs font-mono text-[#64748B]">
                        {hub.collectionPointId}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Link href={`/admin?cp=${encodeURIComponent(hub.collectionPointId)}`}>
                        <Button size="sm" variant="outline">
                          Overview
                        </Button>
                      </Link>
                      <Link href={`/admin/queue?cp=${encodeURIComponent(hub.collectionPointId)}`}>
                        <Button size="sm" variant="outline">
                          Queue
                        </Button>
                      </Link>
                      <Link href={`/admin/stock?cp=${encodeURIComponent(hub.collectionPointId)}`}>
                        <Button size="sm" variant="secondary">
                          Stock
                        </Button>
                      </Link>
                    </div>
                  </div>
                  <p className="text-xs text-[#475569]">{hub.address}</p>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    Coordinates: {hub.lat.toFixed(4)}, {hub.lng.toFixed(4)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function AdminHubsPage() {
  return (
    <RoleGuard allowedRoles={["Admin"]}>
      <AdminHubsContent />
    </RoleGuard>
  );
}
