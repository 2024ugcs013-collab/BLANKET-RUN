"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/amplify-client";
import {
  DEFAULT_VEHICLE_CAPACITY,
  DELHI_CENTER,
  ROLE_LABELS,
} from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { formatIstDateTime } from "@/lib/format";
import { RoleGuard } from "@/components/auth/RoleGuard";
import {
  LocationPicker,
  type LocationValue,
} from "@/components/forms/LocationPicker";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { CardSkeleton } from "@/components/ui/Skeleton";
import type { ManagedUserRecord, ManagedUserRole } from "@/types/api";

type RoleFilter = "All" | ManagedUserRole;

function AdminUsersContent() {
  const [role, setRole] = useState<ManagedUserRole>("Volunteer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicleCapacityUnits, setVehicleCapacityUnits] = useState(
    DEFAULT_VEHICLE_CAPACITY
  );
  const [location, setLocation] = useState<LocationValue>({
    address: DELHI_CENTER.address,
    lat: DELHI_CENTER.lat,
    lng: DELHI_CENTER.lng,
  });
  const [requirePasswordChange, setRequirePasswordChange] = useState(false);
  const [sendInviteEmail, setSendInviteEmail] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [filter, setFilter] = useState<RoleFilter>("All");
  const [users, setUsers] = useState<ManagedUserRecord[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const items = await apiClient.listManagedUsers(
        filter === "All" ? undefined : { role: filter }
      );
      setUsers(items);
    } catch (err) {
      setListError(parseDomainError(err).message);
    } finally {
      setListLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setFormError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setFormError(
        "Password must be at least 8 characters (Cognito requires uppercase, lowercase, number, and symbol)."
      );
      return;
    }
    if (!trimmedName) {
      setFormError(
        role === "Shelter"
          ? "Please enter the Night Shelter name."
          : "Please enter the Volunteer's full name."
      );
      return;
    }
    if (role === "Shelter" && !location.address.trim()) {
      setFormError("Please provide the Night Shelter address and coordinates.");
      return;
    }
    if (phone && !/^\d{10}$/.test(phone)) {
      setFormError(
        "Please enter a valid 10-digit phone number (no country code)."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.adminRegisterUser({
        role,
        email: trimmedEmail,
        password,
        name: trimmedName,
        phone: phone.trim() || undefined,
        address: role === "Shelter" ? location.address.trim() : undefined,
        lat: role === "Shelter" ? location.lat : undefined,
        lng: role === "Shelter" ? location.lng : undefined,
        vehicleCapacityUnits:
          role === "Volunteer" ? vehicleCapacityUnits : undefined,
        requirePasswordChange,
        sendInviteEmail,
      });

      const statusNote =
        res.user.userStatus === "FORCE_CHANGE_PASSWORD"
          ? "Temporary password set — user will choose a new password on first sign-in at /login."
          : "Account confirmed — ready to sign in at /login with the issued email & password.";

      setSuccessMsg(
        `Registered ${ROLE_LABELS[res.user.role].label} "${res.user.name}" (${res.user.email}). ${statusNote}`
      );
      setEmail("");
      setPassword("");
      setName("");
      setPhone("");
      setVehicleCapacityUnits(DEFAULT_VEHICLE_CAPACITY);
      await loadUsers();
    } catch (err) {
      setFormError(parseDomainError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/20 pb-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#DCEAF5]">
            Admin User Provisioning
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(5,16,28,0.4)]">
            Volunteers &amp; Night Shelters
          </h1>
          <p className="mt-1 text-sm text-[#DCEAF5]/85">
            Register Volunteer Runner and Night Shelter Home accounts. Only
            Donors self-register publicly; Admin, Volunteer, and Shelter accounts
            are sign-in only.
          </p>
        </div>

        <Link href="/admin">
          <Button size="sm" variant="outline">
            Back to Overview
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Registration Form */}
        <Card elevated className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Register Volunteer or Shelter</CardTitle>
              <CardDescription>
                Issues Cognito login credentials and saves the operational
                profile together.
              </CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && <Alert tone="error">{formError}</Alert>}
            {successMsg && <Alert tone="success">{successMsg}</Alert>}

            <Select
              label="Account Role"
              value={role}
              onChange={(e) => setRole(e.target.value as ManagedUserRole)}
              options={[
                {
                  value: "Volunteer",
                  label: `${ROLE_LABELS.Volunteer.label} — Pickup & delivery runner`,
                },
                {
                  value: "Shelter",
                  label: `${ROLE_LABELS.Shelter.label} — Requests & receives winter aid`,
                },
              ]}
            />

            <Input
              label="Sign-In Email"
              type="email"
              placeholder={
                role === "Shelter"
                  ? "shelter.yamuna@example.org"
                  : "volunteer.runner@example.org"
              }
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="Initial Password"
              type="password"
              autoComplete="new-password"
              placeholder="Min 8 chars (Aa1!)"
              hint="Include uppercase, lowercase, number, and special character."
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Input
              label={role === "Shelter" ? "Night Shelter Name" : "Full Name"}
              placeholder={
                role === "Shelter"
                  ? "e.g. Yamuna Pushta Night Shelter"
                  : "e.g. Kabir Verma"
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <Input
              label="Contact Phone"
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
            />

            {role === "Volunteer" ? (
              <Input
                label="Vehicle Capacity (total units)"
                type="number"
                min={1}
                max={200}
                value={vehicleCapacityUnits}
                onChange={(e) =>
                  setVehicleCapacityUnits(
                    Math.max(1, Number.parseInt(e.target.value || "40", 10))
                  )
                }
              />
            ) : (
              <LocationPicker
                value={location}
                onChange={setLocation}
                addressLabel="Night Shelter Address"
              />
            )}

            <div className="space-y-2 rounded-xl border border-[#D8E3EC] bg-[#EDF4FA]/65 p-3 text-xs text-[#52677C]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requirePasswordChange}
                  onChange={(e) => setRequirePasswordChange(e.target.checked)}
                  className="h-4 w-4 rounded border-[#A9BDCF] accent-[#102D49]"
                />
                <span>Require password change on first sign-in</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendInviteEmail}
                  onChange={(e) => setSendInviteEmail(e.target.checked)}
                  className="h-4 w-4 rounded border-[#A9BDCF] accent-[#102D49]"
                />
                <span>Send Cognito invite email (AWS email quota applies)</span>
              </label>
            </div>

            <Button type="submit" fullWidth loading={submitting} variant="primary">
              Create {ROLE_LABELS[role].shortLabel} Account
            </Button>
          </form>
        </Card>

        {/* Registered Directory */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex-wrap gap-3">
            <div>
              <CardTitle>Registered Accounts</CardTitle>
              <CardDescription>
                Active Volunteers and Night Shelters provisioned in Cognito &amp;
                DynamoDB.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["All", "Volunteer", "Shelter"] as RoleFilter[]).map((tab) => (
                <Button
                  key={tab}
                  size="sm"
                  variant={filter === tab ? "secondary" : "outline"}
                  onClick={() => setFilter(tab)}
                >
                  {tab === "All" ? "All" : `${tab}s`}
                </Button>
              ))}
              <Button
                size="sm"
                variant="outline"
                loading={listLoading}
                onClick={() => void loadUsers()}
              >
                Refresh
              </Button>
            </div>
          </CardHeader>

          {listError && (
            <Alert tone="error" className="mb-4">
              {listError}
            </Alert>
          )}

          {listLoading ? (
            <div className="space-y-3">
              <CardSkeleton lines={2} />
              <CardSkeleton lines={2} />
              <CardSkeleton lines={2} />
            </div>
          ) : users.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#A9BDCF] bg-[#EDF4FA]/40 p-8 text-center">
              <p className="text-sm font-semibold text-[#102D49]">
                No accounts found for this filter yet
              </p>
              <p className="mt-1 text-xs text-[#52677C]">
                Use the registration form to issue Volunteer or Shelter Home
                credentials.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {users.map((u) => {
                const isVolunteer = u.role === "Volunteer";
                const isConfirmed = u.userStatus === "CONFIRMED";
                return (
                  <div
                    key={`${u.role}-${u.sub}`}
                    className="rounded-xl border border-[#D8E3EC] bg-[#F8FBFF] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#102D49]">
                          {u.name}
                        </span>
                        <span
                          className={[
                            "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            isVolunteer
                              ? "border-[#C6DAEB] bg-[#EDF4FA] text-[#102D49]"
                              : "border-[#D8E3EC] bg-white text-[#52677C]",
                          ].join(" ")}
                        >
                          {ROLE_LABELS[u.role].shortLabel}
                        </span>
                      </div>

                      <span
                        className={[
                          "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                          isConfirmed
                            ? "border-[#BBF7D0] bg-[#F2FBF5] text-[#165532]"
                            : "border-[#E6D4A7] bg-[#FBF7EC] text-[#7A5616]",
                        ].join(" ")}
                      >
                        {isConfirmed ? "Sign-In Ready" : u.userStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-1 text-xs text-[#52677C] sm:grid-cols-2">
                      <p>
                        <span className="font-semibold text-[#102D49]">Email:</span>{" "}
                        {u.email}
                      </p>
                      <p>
                        <span className="font-semibold text-[#102D49]">Phone:</span>{" "}
                        {u.phone || "—"}
                      </p>
                      {isVolunteer ? (
                        <p>
                          <span className="font-semibold text-[#102D49]">
                            Capacity:
                          </span>{" "}
                          {u.remainingCapacity ?? u.vehicleCapacityUnits ?? 40} /{" "}
                          {u.vehicleCapacityUnits ?? 40} units available
                        </p>
                      ) : (
                        <p className="sm:col-span-2">
                          <span className="font-semibold text-[#102D49]">
                            Address:
                          </span>{" "}
                          {u.address || "—"}
                        </p>
                      )}
                      {u.createdAt && (
                        <p className="text-[11px] text-[#52677C] sm:col-span-2">
                          Provisioned {formatIstDateTime(u.createdAt)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <RoleGuard allowedRoles={["Admin"]}>
      <AdminUsersContent />
    </RoleGuard>
  );
}
