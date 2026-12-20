"use client";

import React, { useState } from "react";
import { DELHI_PRESET_LOCATIONS } from "@/lib/constants";
import { formatCoordinates } from "@/lib/format";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

export interface LocationValue {
  address: string;
  lat: number;
  lng: number;
}

export interface LocationPickerProps {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  addressLabel?: string;
  error?: string;
  disabled?: boolean;
}

export function LocationPicker({
  value,
  onChange,
  addressLabel = "Delhi Pickup / Hub Address",
  error,
  disabled = false,
}: LocationPickerProps) {
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus("Geolocation is unavailable in this browser. Choose a Delhi preset below.");
      return;
    }
    setLocating(true);
    setGeoStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          ...value,
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLocating(false);
        setGeoStatus("GPS coordinates captured.");
      },
      () => {
        setLocating(false);
        setGeoStatus("Could not access GPS permission. Use a Delhi landmark preset or enter coordinates.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#D8E3EC] bg-[#EDF4FA]/65 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[#102D49]">Location & Coordinates</p>
          <p className="text-xs text-[#52677C] tabular-nums">
            Selected: {formatCoordinates(value.lat, value.lng)}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={locating}
          disabled={disabled}
          onClick={handleUseGps}
        >
          Use My GPS
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {DELHI_PRESET_LOCATIONS.map((preset) => {
          const isSelected =
            Math.abs(value.lat - preset.lat) < 0.001 &&
            Math.abs(value.lng - preset.lng) < 0.001;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() =>
                onChange({
                  address: preset.address,
                  lat: preset.lat,
                  lng: preset.lng,
                })
              }
              className={[
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                isSelected
                  ? "border-[#102D49] bg-[#102D49] text-white"
                  : "border-[#D8E3EC] bg-white text-[#52677C] hover:border-[#A9BDCF] hover:text-[#102D49]",
              ].join(" ")}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <Input
        label={addressLabel}
        value={value.address}
        disabled={disabled}
        placeholder="House / street / Delhi landmark"
        onChange={(e) => onChange({ ...value, address: e.target.value })}
        error={error}
      />

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Latitude"
          type="number"
          step="0.0001"
          disabled={disabled}
          value={value.lat}
          onChange={(e) =>
            onChange({
              ...value,
              lat: Number.parseFloat(e.target.value) || 0,
            })
          }
        />
        <Input
          label="Longitude"
          type="number"
          step="0.0001"
          disabled={disabled}
          value={value.lng}
          onChange={(e) =>
            onChange({
              ...value,
              lng: Number.parseFloat(e.target.value) || 0,
            })
          }
        />
      </div>

      {geoStatus && <p className="text-xs text-[#102D49] font-medium">{geoStatus}</p>}
    </div>
  );
}
