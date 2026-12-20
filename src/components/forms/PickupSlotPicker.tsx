"use client";

import React from "react";
import { PICKUP_TIME_SLOTS } from "@/lib/constants";
import { formatIstDate, toIstDateInput } from "@/lib/format";
import { Input } from "@/components/ui/Input";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const ESCALATION_WINDOW_MS = 2 * 60 * 60 * 1000;

export interface PickupSlotValue {
  pickupDate: string;
  selectedSlotId: string;
}

export interface ResolvedPickupSlot {
  availabilitySlot: string;
  slotStartAt: string;
  slotEndAt: string;
  isValid: boolean;
  isImmediateEscalation: boolean;
}

function getCurrentIstHour(): number {
  return new Date(Date.now() + IST_OFFSET_MS).getUTCHours();
}

function toIstSlotIso(dateStr: string, hour: number): string {
  const dayOffset = Math.floor(hour / 24);
  const normalizedHour = hour % 24;
  const baseMs = Date.parse(
    `${dateStr}T${String(normalizedHour).padStart(2, "0")}:00:00+05:30`
  );
  return new Date(baseMs + dayOffset * 24 * 60 * 60 * 1000).toISOString();
}

export function isPickupSlotAvailable(
  dateStr: string,
  endHour: number
): boolean {
  if (!dateStr) return false;
  const todayIst = toIstDateInput();
  const currentIstHour = getCurrentIstHour();
  return (
    dateStr > todayIst || (dateStr === todayIst && endHour > currentIstHour)
  );
}

export function getDefaultPickupSlotValue(): PickupSlotValue {
  const todayIst = toIstDateInput();
  const tomorrowIst = toIstDateInput(
    new Date(Date.now() + 24 * 60 * 60 * 1000)
  );
  const currentIstHour = getCurrentIstHour();
  const firstTodaySlot = PICKUP_TIME_SLOTS.find(
    (s) => s.endHour > currentIstHour
  );

  return {
    pickupDate: firstTodaySlot ? todayIst : tomorrowIst,
    selectedSlotId: firstTodaySlot
      ? firstTodaySlot.id
      : PICKUP_TIME_SLOTS[1].id,
  };
}

export function resolvePickupSlotValue(
  value: PickupSlotValue
): ResolvedPickupSlot | null {
  const todayIst = toIstDateInput();
  const selectedSlot = PICKUP_TIME_SLOTS.find(
    (s) => s.id === value.selectedSlotId
  );
  if (!value.pickupDate || !selectedSlot) return null;

  const slotStartAt = toIstSlotIso(value.pickupDate, selectedSlot.startHour);
  const slotEndAt = toIstSlotIso(value.pickupDate, selectedSlot.endHour);
  const isValid =
    value.pickupDate >= todayIst &&
    isPickupSlotAvailable(value.pickupDate, selectedSlot.endHour);
  const isImmediateEscalation =
    Date.parse(slotStartAt) <= Date.now() + ESCALATION_WINDOW_MS;
  const availabilitySlot = `${formatIstDate(`${value.pickupDate}T12:00:00+05:30`)} · ${selectedSlot.label} IST`;

  return {
    availabilitySlot,
    slotStartAt,
    slotEndAt,
    isValid,
    isImmediateEscalation,
  };
}

export interface PickupSlotPickerProps {
  value: PickupSlotValue;
  onChange: (next: PickupSlotValue) => void;
  title?: string;
  subtitle?: string;
  dateLabel?: string;
  className?: string;
}

export function PickupSlotPicker({
  value,
  onChange,
  title = "Availability to Meet Volunteer",
  subtitle = "Pick a date and a 2-hour handover window (IST).",
  dateLabel = "Preferred Pickup Date",
  className = "",
}: PickupSlotPickerProps) {
  const todayIst = toIstDateInput();
  const tomorrowIst = toIstDateInput(
    new Date(Date.now() + 24 * 60 * 60 * 1000)
  );
  const currentIstHour = getCurrentIstHour();
  const firstTodaySlot = PICKUP_TIME_SLOTS.find(
    (s) => s.endHour > currentIstHour
  );

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) {
      onChange({ ...value, pickupDate: nextDate });
      return;
    }
    const currentStillValid = PICKUP_TIME_SLOTS.some(
      (s) =>
        s.id === value.selectedSlotId &&
        isPickupSlotAvailable(nextDate, s.endHour)
    );
    if (currentStillValid) {
      onChange({ ...value, pickupDate: nextDate });
      return;
    }
    const nextValid = PICKUP_TIME_SLOTS.find((s) =>
      isPickupSlotAvailable(nextDate, s.endHour)
    );
    onChange({
      pickupDate: nextDate,
      selectedSlotId: nextValid ? nextValid.id : "",
    });
  };

  const resolved = resolvePickupSlotValue(value);

  return (
    <div
      className={[
        "space-y-3 rounded-2xl border border-[#E6DED3] bg-[#FAF7F2]/60 p-4",
        className,
      ].join(" ")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-[#0F2C2E]">{title}</p>
          <p className="text-xs text-[#64748B]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {firstTodaySlot && (
            <button
              type="button"
              onClick={() => handleDateChange(todayIst)}
              className={[
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                value.pickupDate === todayIst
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
              value.pickupDate === tomorrowIst
                ? "border-[#0F3D3E] bg-[#0F3D3E] text-white"
                : "border-[#D6CCC0] bg-white text-[#334155] hover:bg-[#F5EFE6]",
            ].join(" ")}
          >
            Tomorrow
          </button>
        </div>
      </div>

      <Input
        label={dateLabel}
        type="date"
        min={todayIst}
        value={value.pickupDate}
        onChange={(e) => handleDateChange(e.target.value)}
        required
      />

      <div className="space-y-1.5">
        <span className="block text-sm font-semibold text-[#1E293B]">
          2-Hour Time Slot (IST)
        </span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PICKUP_TIME_SLOTS.map((slot) => {
            const available = isPickupSlotAvailable(
              value.pickupDate,
              slot.endHour
            );
            const active = value.selectedSlotId === slot.id && available;
            return (
              <button
                key={slot.id}
                type="button"
                disabled={!available}
                onClick={() =>
                  onChange({ ...value, selectedSlotId: slot.id })
                }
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

      {resolved && resolved.isValid && (
        <p className="text-xs font-semibold text-[#0F3D3E]">
          Selected meetup window: {resolved.availabilitySlot}
          {resolved.isImmediateEscalation ? (
            <span className="ml-1.5 text-[#C2410C]">
              (Within 2h — activates immediately for nearest volunteers at 5 km)
            </span>
          ) : (
            <span className="ml-1.5 text-[#64748B]">
              (Activates 2h before slot, expanding radius every 5 min if
              unclaimed)
            </span>
          )}
        </p>
      )}
    </div>
  );
}
