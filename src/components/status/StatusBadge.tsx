import React from "react";
import {
  CLAIM_STATUS_META,
  PICKUP_STATUS_META,
  SHELTER_REQUEST_STATUS_META,
  URGENCY_META,
} from "@/lib/constants";
import type {
  ClaimStatus,
  PickupStatus,
  ShelterRequestStatus,
  Urgency,
} from "@/types/api";

type BadgeVariant =
  | "pickup"
  | "request"
  | "claim"
  | "urgency";

export interface StatusBadgeProps {
  kind: BadgeVariant;
  value: PickupStatus | ShelterRequestStatus | ClaimStatus | Urgency;
  className?: string;
}

const COLOR_MAP: Record<string, string> = {
  // Pickup & Request & Claim shared states
  OPEN: "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]",
  ACCEPTED: "bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]",
  AWAITING_OTP: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
  CONFIRMED: "bg-[#F0FDFA] text-[#115E59] border-[#99F6E4]",
  DROPPED_OFF: "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]",
  PARTIALLY_CLAIMED: "bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]",
  FULLY_CLAIMED: "bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]",
  REDUCED_OVERCLAIMED: "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]",
  FULFILLED: "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]",
  CLAIMED: "bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]",
  PICKED_UP: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
  DELIVERED: "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]",
  CANCELLED: "bg-[#F8FAFC] text-[#64748B] border-[#CBD5E1]",
  // Urgencies
  "1_CRITICAL": "bg-[#FEF2F2] text-[#B91C1C] border-[#FCA5A5]",
  "2_HIGH": "bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74]",
  "3_NORMAL": "bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]",
};

function resolveLabel(kind: BadgeVariant, value: string): string {
  if (kind === "pickup") {
    return PICKUP_STATUS_META[value as PickupStatus]?.label ?? value;
  }
  if (kind === "request") {
    return (
      SHELTER_REQUEST_STATUS_META[value as ShelterRequestStatus]?.label ?? value
    );
  }
  if (kind === "claim") {
    return CLAIM_STATUS_META[value as ClaimStatus]?.label ?? value;
  }
  return URGENCY_META[value as Urgency]?.shortLabel ?? value;
}

export function StatusBadge({
  kind,
  value,
  className = "",
}: StatusBadgeProps) {
  const tone =
    COLOR_MAP[value] || "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]";
  const label = resolveLabel(kind, value);

  return (
    <span
      className={[
        "status-badge inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tone,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {kind === "urgency" && value === "1_CRITICAL" && (
        <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
      )}
      {label}
    </span>
  );
}
