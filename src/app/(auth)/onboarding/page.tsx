"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_VEHICLE_CAPACITY,
  DELHI_CENTER,
  ROLE_LABELS,
  USE_MOCKS,
} from "@/lib/constants";
import { apiClient } from "@/lib/amplify-client";
import { getRoleHomeRoute, parseDomainError } from "@/lib/auth-helpers";
import { useAuthRole } from "@/hooks/useAuthRole";
import {
  LocationPicker,
  type LocationValue,
} from "@/components/forms/LocationPicker";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import type { UserRole } from "@/types/api";

export default function OnboardingPage() {
  const router = useRouter();
  const { role: existingRole, user, switchMockRole, refresh } = useAuthRole();

  const [role, setRole] = useState<UserRole>(existingRole || "Donor");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+91-98100-");
  const [email, setEmail] = useState(user?.email || "");
  const [vehicleCapacityUnits, setVehicleCapacityUnits] = useState(
    DEFAULT_VEHICLE_CAPACITY
  );
  const [collectionPointId, setCollectionPointId] = useState("cp_01J9A");
  const [location, setLocation] = useState<LocationValue>({
    address: DELHI_CENTER.address,
    lat: DELHI_CENTER.lat,
    lng: DELHI_CENTER.lng,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsLocation = role === "Donor" || role === "Shelter" || role === "Admin";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Please enter your full name or shelter/hub name.");
      return;
    }

    setLoading(true);
    try {
      if (USE_MOCKS) {
        switchMockRole(role);
      }

      await apiClient.upsertProfile({
        role,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        address: needsLocation ? location.address.trim() : undefined,
        lat: needsLocation ? location.lat : undefined,
        lng: needsLocation ? location.lng : undefined,
        vehicleCapacityUnits:
          role === "Volunteer" ? vehicleCapacityUnits : undefined,
        collectionPointId:
          role === "Admin" ? collectionPointId.trim() : undefined,
      });

      await refresh();
      router.push(getRoleHomeRoute(role));
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card elevated>
      <CardHeader>
        <div>
          <CardTitle>Complete Your Profile</CardTitle>
          <CardDescription>
            Tell ShelterSync how you participate in Delhi NCR winter relief.
          </CardDescription>
        </div>
      </CardHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}

        <Select
          label="Your Role"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole)}
          options={(["Donor", "Volunteer", "Shelter", "Admin"] as UserRole[]).map(
            (r) => ({
              value: r,
              label: `${ROLE_LABELS[r].label} — ${ROLE_LABELS[r].description}`,
            })
          )}
        />

        <Input
          label={
            role === "Shelter"
              ? "Night Shelter Name"
              : role === "Admin"
                ? "Collection Hub Name"
                : "Full Name"
          }
          placeholder={
            role === "Shelter"
              ? "e.g. Yamuna Pushta Night Shelter"
              : role === "Admin"
                ? "e.g. Connaught Place Collection Hub"
                : "e.g. Aarav Sharma"
          }
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Phone (+91)"
            type="tel"
            placeholder="+91-98100-00199"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          <Input
            label="Contact Email"
            type="email"
            placeholder="name@example.org"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        {role === "Volunteer" && (
          <Input
            label="Vehicle Capacity (total units)"
            type="number"
            min={5}
            max={200}
            value={vehicleCapacityUnits}
            hint="Used to guard against over-claiming beyond your vehicle space."
            onChange={(e) =>
              setVehicleCapacityUnits(
                Math.max(1, Number.parseInt(e.target.value || "40", 10))
              )
            }
          />
        )}

        {role === "Admin" && (
          <Input
            label="Collection Point ID"
            placeholder="cp_01J9A"
            value={collectionPointId}
            hint="Hub identifier assigned to your admin account."
            onChange={(e) => setCollectionPointId(e.target.value)}
            required
          />
        )}

        {needsLocation && (
          <LocationPicker
            value={location}
            onChange={setLocation}
            addressLabel={
              role === "Shelter"
                ? "Shelter Address"
                : role === "Admin"
                  ? "Collection Hub Address"
                  : "Default Pickup Address"
            }
          />
        )}

        <Button type="submit" fullWidth loading={loading} variant="primary">
          Save Profile & Continue
        </Button>
      </form>
    </Card>
  );
}
