"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ulid } from "ulid";
import { apiClient } from "@/lib/amplify-client";
import { DELHI_CENTER } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { formatCoordinates, formatIstDateTime } from "@/lib/format";
import { RoleGuard } from "@/components/auth/RoleGuard";
import {
  LocationPicker,
  type LocationValue,
} from "@/components/forms/LocationPicker";
import {
  LocationMap,
  type MapPinItem,
} from "@/components/maps/LocationMap";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { ManagedUserRecord, NearbyCollectionPoint } from "@/types/api";

function AdminHubsContent() {
  const router = useRouter();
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
  const [shelters, setShelters] = useState<ManagedUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [selectedShelter, setSelectedShelter] =
    useState<ManagedUserRecord | null>(null);
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);

  const loadLocations = useCallback(async () => {
    setLoading(true);
    setListError(null);
    const [hubsResult, sheltersResult] = await Promise.allSettled([
      apiClient.listNearby({
        lat: DELHI_CENTER.lat,
        lng: DELHI_CENTER.lng,
        prefix: "CP#",
        radiusKm: 50,
      }),
      apiClient.listManagedUsers({ role: "Shelter" }),
    ]);

    if (hubsResult.status === "fulfilled") {
      const cps = hubsResult.value.filter(
        (i): i is NearbyCollectionPoint => i.entityType === "CollectionPoint"
      );
      setHubs(cps);
    } else {
      setListError(parseDomainError(hubsResult.reason).message);
    }

    if (sheltersResult.status === "fulfilled") {
      setShelters(sheltersResult.value);
    } else {
      setShelters([]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  const mapPins = useMemo<MapPinItem[]>(() => {
    const cpPins: MapPinItem[] = hubs
      .filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng))
      .map((h) => ({
        id: `cp:${h.collectionPointId}`,
        kind: "collectionPoint",
        name: h.name,
        lat: h.lat,
        lng: h.lng,
      }));

    const shelterPins: MapPinItem[] = shelters
      .filter(
        (s): s is ManagedUserRecord & { lat: number; lng: number } =>
          typeof s.lat === "number" &&
          Number.isFinite(s.lat) &&
          typeof s.lng === "number" &&
          Number.isFinite(s.lng)
      )
      .map((s) => ({
        id: `shelter:${s.sub}`,
        kind: "shelter",
        name: s.name,
        lat: s.lat,
        lng: s.lng,
      }));

    return [...shelterPins, ...cpPins];
  }, [hubs, shelters]);

  const handleSelectPin = (pin: MapPinItem) => {
    if (pin.kind === "collectionPoint") {
      const cpId = pin.id.replace(/^cp:/, "");
      router.push(`/admin?cp=${encodeURIComponent(cpId)}`);
      return;
    }
    const sub = pin.id.replace(/^shelter:/, "");
    const match = shelters.find((s) => s.sub === sub) ?? null;
    setSelectedShelter(match);
  };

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
      await loadLocations();
    } catch (err) {
      setFormError(parseDomainError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const sheltersWithCoordsCount = shelters.filter(
    (s) =>
      typeof s.lat === "number" &&
      Number.isFinite(s.lat) &&
      typeof s.lng === "number" &&
      Number.isFinite(s.lng)
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/20 pb-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#DCEAF5]">
            Hub Management
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Collection Points &amp; Shelter Map
          </h1>
          <p className="mt-1 text-sm text-[#DCEAF5]/85">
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

      <Card>
        <CardHeader className="flex-wrap gap-3">
          <div>
            <CardTitle>Network Location Map</CardTitle>
            <CardDescription>
              {sheltersWithCoordsCount} shelter
              {sheltersWithCoordsCount === 1 ? "" : "s"} in purple ·{" "}
              {hubs.length} collection point{hubs.length === 1 ? "" : "s"} in
              red. Hover a pin for its name; click to open its profile.
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            loading={loading}
            onClick={() => void loadLocations()}
          >
            Refresh Map
          </Button>
        </CardHeader>

        <LocationMap
          center={{ lat: DELHI_CENTER.lat, lng: DELHI_CENTER.lng }}
          pins={mapPins}
          activeId={hoveredPinId}
          onHoverPin={setHoveredPinId}
          onSelectPin={handleSelectPin}
          heightClassName="h-80 sm:h-96"
          emptyOverlayText="No collection points or shelters with coordinates yet."
        />
      </Card>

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
              onClick={() => void loadLocations()}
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
            <div className="rounded-xl border border-dashed border-[#A9BDCF] bg-[#EDF4FA]/40 p-8 text-center">
              <p className="text-sm font-semibold text-[#102D49]">
                No collection points added yet
              </p>
              <p className="mt-1 text-xs text-[#52677C]">
                Add your first hub using the form on the left so Donors and
                Volunteers can route pickups and claims.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {hubs.map((hub) => {
                const pinId = `cp:${hub.collectionPointId}`;
                const active = hoveredPinId === pinId;
                return (
                  <div
                    key={hub.collectionPointId}
                    onMouseEnter={() => setHoveredPinId(pinId)}
                    onMouseLeave={() =>
                      setHoveredPinId((prev) => (prev === pinId ? null : prev))
                    }
                    className={[
                      "rounded-xl border p-4 space-y-2 transition-colors",
                      active
                        ? "border-[#102D49] bg-[#EDF4FA]"
                        : "border-[#D8E3EC] bg-[#F8FBFF]",
                    ].join(" ")}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#DC2626]"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-semibold text-[#102D49]">
                            {hub.name}
                          </p>
                          <p className="text-xs font-mono text-[#52677C]">
                            {hub.collectionPointId}
                          </p>
                        </div>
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
                    <p className="text-xs text-[#52677C]">{hub.address}</p>
                    <p className="text-[11px] text-[#52677C] tabular-nums">
                      Coordinates: {hub.lat.toFixed(4)}, {hub.lng.toFixed(4)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={Boolean(selectedShelter)}
        onClose={() => setSelectedShelter(null)}
        title={selectedShelter?.name || "Night Shelter"}
        description="Night Shelter Profile"
        footer={
          <>
            <Link href="/admin/users">
              <Button size="sm" variant="secondary">
                Open Users Directory
              </Button>
            </Link>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSelectedShelter(null)}
            >
              Close
            </Button>
          </>
        }
      >
        {selectedShelter && (
          <div className="space-y-2.5 text-sm text-[#52677C]">
            <p>
              <span className="font-semibold text-[#102D49]">Email:</span>{" "}
              {selectedShelter.email}
            </p>
            <p>
              <span className="font-semibold text-[#102D49]">Phone:</span>{" "}
              {selectedShelter.phone || "—"}
            </p>
            <p>
              <span className="font-semibold text-[#102D49]">Address:</span>{" "}
              {selectedShelter.address || "—"}
            </p>
            {typeof selectedShelter.lat === "number" &&
              typeof selectedShelter.lng === "number" && (
                <p className="tabular-nums text-xs text-[#52677C]">
                  Coordinates:{" "}
                  {formatCoordinates(selectedShelter.lat, selectedShelter.lng)}
                </p>
              )}
            <p className="text-xs text-[#52677C]">
              Status:{" "}
              <span className="font-semibold text-[#102D49]">
                {selectedShelter.userStatus === "CONFIRMED"
                  ? "Sign-In Ready"
                  : selectedShelter.userStatus}
              </span>
              {selectedShelter.createdAt
                ? ` · Provisioned ${formatIstDateTime(selectedShelter.createdAt)}`
                : ""}
            </p>
          </div>
        )}
      </Modal>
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
