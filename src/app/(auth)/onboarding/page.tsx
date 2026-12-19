"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_VEHICLE_CAPACITY,
  DELHI_CENTER,
  ROLE_LABELS,
  USE_MOCKS,
} from "@/lib/constants";
import { apiClient } from "@/lib/amplify-client";
import { getRoleHomeRoute, parseDomainError } from "@/lib/auth-helpers";
import { notifyAuthChanged, useAuthRole } from "@/hooks/useAuthRole";
import {
  LocationPicker,
  type LocationValue,
} from "@/components/forms/LocationPicker";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import type { UserRole } from "@/types/api";

export default function OnboardingPage() {
  const router = useRouter();
  const {
    role: existingRole,
    user,
    loading: authLoading,
    switchMockRole,
    refresh,
  } = useAuthRole();

  // Only Donor self-registration is open; existing Volunteer/Shelter/Admin users
  // stay locked to their provisioned role when updating profile details.
  const role: UserRole = existingRole ?? "Donor";
  const isDonorRegistration = !existingRole || existingRole === "Donor";

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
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
  const hasSyncedAuthRef = useRef(false);

  useEffect(() => {
    if (authLoading) return;
    if (!USE_MOCKS && !user) {
      router.replace("/login");
      return;
    }
    if (!hasSyncedAuthRef.current && user) {
      hasSyncedAuthRef.current = true;
      if (user.email) {
        setEmail((prev) => prev || user.email || "");
      }
    }
  }, [authLoading, user, router]);

  const needsLocation = role === "Donor" || role === "Shelter" || role === "Admin";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Please enter your full name or shelter/hub name.");
      return;
    }

    if (!/^\d{10}$/.test(phone)) {
      setError("Please enter a valid 10-digit phone number (no country code).");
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

      await refresh({ forceRefresh: true });
      notifyAuthChanged();
      router.push(getRoleHomeRoute(role));
    } catch (err) {
      setError(parseDomainError(err).message);
    } finally {
      setLoading(false);
    }
  };

  if (!USE_MOCKS && (authLoading || !user)) {
    return (
      <Card elevated>
        <CardHeader>
          <div>
            <CardTitle>Complete Your Profile</CardTitle>
            <CardDescription>
              {authLoading ? "Checking your session..." : "Redirecting to sign in..."}
            </CardDescription>
          </div>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card elevated>
      <CardHeader>
        <div>
          <CardTitle>
            {existingRole ? "Update Your Profile" : "Complete Donor Registration"}
          </CardTitle>
          <CardDescription>
            {isDonorRegistration
              ? "Set up your Donor profile to schedule winter relief pickups in Delhi NCR."
              : `Update your ${ROLE_LABELS[role].label} profile details.`}
          </CardDescription>
        </div>
      </CardHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <div className="rounded-xl border border-[#E6DED3] bg-[#FAF7F2] px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Account Role
            </span>
            <span className="rounded-full bg-[#0F3D3E] px-2.5 py-0.5 text-xs font-bold text-white">
              {ROLE_LABELS[role].label}
            </span>
          </div>
        </div>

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
            label="Phone Number"
            type="tel"
            inputMode="numeric"
            pattern="[0-9]{10}"
            maxLength={10}
            placeholder="9810099999"
            hint="10 digits only, no country code"
            value={phone}
            onChange={(e) =>
              setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
            }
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
