"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/amplify-client";
import { PICKUP_TIME_SLOTS } from "@/lib/constants";
import { parseDomainError } from "@/lib/auth-helpers";
import { formatIstDate, sumItems, toIstDateInput } from "@/lib/format";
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

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const ESCALATION_WINDOW_MS = 2 * 60 * 60 * 1000;

function getCurrentIstHour(): number {
  return new Date(Date.now() + IST_OFFSET_MS).getUTCHours();
}

function toIstSlotIso(dateStr: string, hour: number): string {
  return new Date(
    `${dateStr}T${String(hour).padStart(2, "0")}:00:00+05:30`
  ).toISOString();
}

function DonorNewPickupContent() {
  const router = useRouter();
  const { user } = useAuthRole();

  const todayIst = toIstDateInput();
  const tomorrowIst = toIstDateInput(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const currentIstHour = getCurrentIstHour();
  const firstTodaySlot = PICKUP_TIME_SLOTS.find((s) => s.endHour > currentIstHour);

  const [items, setItems] = useState<Record<string, number>>({
    BLANKET: 4,
  });
  const [pickupDate, setPickupDate] = useState<string>(() =>
    firstTodaySlot ? todayIst : tomorrowIst
  );
  const [selectedSlotId, setSelectedSlotId] = useState<string>(() =>
    firstTodaySlot ? firstTodaySlot.id : PICKUP_TIME_SLOTS[1].id
  );
  const [location, setLocation] = useState<LocationValue>({
    address: "B-14, Saket, New Delhi 110017",
    lat: 28.5245,
    lng: 77.2066,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSlotAvailable = (dateStr: string, endHour: number) =>
    dateStr > todayIst || (dateStr === todayIst && endHour > currentIstHour);

  const handleDateChange = (nextDate: string) => {
    setPickupDate(nextDate);
    if (!nextDate) return;
    const currentStillValid = PICKUP_TIME_SLOTS.some(
      (s) => s.id === selectedSlotId && isSlotAvailable(nextDate, s.endHour)
    );
    if (!currentStillValid) {
      const nextValid = PICKUP_TIME_SLOTS.find((s) =>
        isSlotAvailable(nextDate, s.endHour)
      );
      setSelectedSlotId(nextValid ? nextValid.id : "");
    }
  };

  const selectedSlot = PICKUP_TIME_SLOTS.find((s) => s.id === selectedSlotId);
  const slotStartAt =
    pickupDate && selectedSlot
      ? toIstSlotIso(pickupDate, selectedSlot.startHour)
      : undefined;
  const slotEndAt =
    pickupDate && selectedSlot
      ? toIstSlotIso(pickupDate, selectedSlot.endHour)
      : undefined;
  const isImmediateEscalation = Boolean(
    slotStartAt && Date.parse(slotStartAt) <= Date.now() + ESCALATION_WINDOW_MS
  );
  const formattedPreview =
    pickupDate && selectedSlot
      ? `${formatIstDate(`${pickupDate}T12:00:00+05:30`)} · ${selectedSlot.label} IST`
      : null;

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
    if (!pickupDate || pickupDate < todayIst) {
      setError("Please choose a pickup date from today onward.");
      return;
    }
    if (!selectedSlot || !isSlotAvailable(pickupDate, selectedSlot.endHour)) {
      setError("Please select an upcoming 2-hour availability slot.");
      return;
    }
    if (!location.address.trim()) {
      setError("Please enter a pickup address.");
      return;
    }

    const availabilitySlot = `${formatIstDate(`${pickupDate}T12:00:00+05:30`)} · ${selectedSlot.label} IST`;

    setSubmitting(true);
    try {
      const created = await apiClient.createPickupRequest({
        items,
        pickupAddress: location.address.trim(),
        availabilitySlot,
        slotStartAt,
        slotEndAt,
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

          <div className="space-y-3 rounded-2xl border border-[#E6DED3] bg-[#FAF7F2]/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-[#0F2C2E]">
                  Availability to Meet Volunteer
                </p>
                <p className="text-xs text-[#64748B]">
                  Pick a date and a 2-hour handover window (IST).
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {firstTodaySlot && (
                  <button
                    type="button"
                    onClick={() => handleDateChange(todayIst)}
                    className={[
                      "rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                      pickupDate === todayIst
                        ? "border-[#0F3D3E] bg-[#0F3D3E] text-white"
                        : "border-[#D6CCC0] bg-white text-[#334155] hover:bg-[#F5EFE6]",
                    ].join(" ")}
                  >
                    Today
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDateChange(tomorrowIst)}
                  className={[
                    "rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                    pickupDate === tomorrowIst
                      ? "border-[#0F3D3E] bg-[#0F3D3E] text-white"
                      : "border-[#D6CCC0] bg-white text-[#334155] hover:bg-[#F5EFE6]",
                  ].join(" ")}
                >
                  Tomorrow
                </button>
              </div>
            </div>

            <Input
              label="Preferred Pickup Date"
              type="date"
              min={todayIst}
              value={pickupDate}
              onChange={(e) => handleDateChange(e.target.value)}
              required
            />

            <div className="space-y-1.5">
              <span className="block text-sm font-semibold text-[#1E293B]">
                2-Hour Time Slot (IST)
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PICKUP_TIME_SLOTS.map((slot) => {
                  const available = isSlotAvailable(pickupDate, slot.endHour);
                  const active = selectedSlotId === slot.id && available;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={!available}
                      onClick={() => setSelectedSlotId(slot.id)}
                      className={[
                        "rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors text-center",
                        active
                          ? "border-[#0F3D3E] bg-[#0F3D3E] text-white shadow-xs cursor-pointer"
                          : available
                            ? "border-[#D6CCC0] bg-white text-[#1E293B] hover:bg-[#F5EFE6] cursor-pointer"
                            : "border-[#E6DED3] bg-[#F5EFE6]/60 text-[#94A3B8] cursor-not-allowed line-through",
                      ].join(" ")}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {formattedPreview && (
              <p className="text-xs font-semibold text-[#0F3D3E]">
                Selected meetup window: {formattedPreview}
                {isImmediateEscalation ? (
                  <span className="ml-1.5 text-[#C2410C]">
                    (Within 2h — activates immediately for nearest volunteers at 5 km)
                  </span>
                ) : (
                  <span className="ml-1.5 text-[#64748B]">
                    (Activates 2h before slot, expanding radius every 5 min if unclaimed)
                  </span>
                )}
              </p>
            )}
          </div>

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
