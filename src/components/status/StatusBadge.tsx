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
  // Pickup & Request & Claim shared states (cool winter palette + semantic clarity)
  OPEN: "bg-[#EDF4FA] text-[#102D49] border-[#C6DAEB]",
  ACCEPTED: "bg-[#E8F1FA] text-[#1E4068] border-[#BFD4EA]",
  AWAITING_OTP: "bg-[#FBF7EC] text-[#7A5616] border-[#E6D4A7]",
  CONFIRMED: "bg-[#E5F0F7] text-[#102D49] border-[#B4CEE3]",
  DROPPED_OFF: "bg-[#F2F6FA] text-[#52677C] border-[#D8E3EC]",
  PARTIALLY_CLAIMED: "bg-[#FBF7EC] text-[#7A5616] border-[#E6D4A7]",
  FULLY_CLAIMED: "bg-[#E8F1FA] text-[#1E4068] border-[#BFD4EA]",
  REDUCED_OVERCLAIMED: "bg-[#FDF3F3] text-[#8A1F1F] border-[#F1C5C5]",
  FULFILLED: "bg-[#F2FBF5] text-[#165532] border-[#BBF7D0]",
  CLAIMED: "bg-[#E8F1FA] text-[#102D49] border-[#C6DAEB]",
  PICKED_UP: "bg-[#FBF7EC] text-[#7A5616] border-[#E6D4A7]",
  DELIVERED: "bg-[#F2FBF5] text-[#165532] border-[#BBF7D0]",
  CANCELLED: "bg-[#F4F7FA] text-[#52677C] border-[#D8E3EC]",
  // Urgencies (high-contrast semantic indicators)
  "1_CRITICAL": "bg-[#FDF3F3] text-[#991B1B] border-[#EEBABA]",
  "2_HIGH": "bg-[#FBF7EC] text-[#7A5616] border-[#E6D4A7]",
  "3_NORMAL": "bg-[#EDF4FA] text-[#102D49] border-[#C6DAEB]",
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
    COLOR_MAP[value] || "bg-[#EDF4FA] text-[#52677C] border-[#D8E3EC]";
  const label = resolveLabel(kind, value);

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tone,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {kind === "urgency" && value === "1_CRITICAL" && (
        <span className="h-1.5 w-1.5 rounded-full bg-[#B91C1C]" />
      )}
      {label}
    </span>
  );
}
