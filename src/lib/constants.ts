import type {
  CancelReason,
  ClaimStatus,
  DomainErrorCode,
  ItemType,
  PickupStatus,
  ShelterRequestStatus,
  Urgency,
  UserRole,
} from "@/types/api";

export const APP_NAME = "ShelterSync";
export const APP_TAGLINE =
  "Real-time winter relief coordination across donors, volunteers, hubs, and shelters.";

export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export const ITEM_TYPES: readonly ItemType[] = [
  "BLANKET",
  "JACKET",
  "SWEATER",
  "SOCKS",
] as const;

export const ITEM_META: Record<
  ItemType,
  {
    label: string;
    pluralLabel: string;
    unitLabel: string;
    description: string;
  }
> = {
  BLANKET: {
    label: "Blanket",
    pluralLabel: "Blankets",
    unitLabel: "blankets",
    description: "Heavy woollen or thermal winter blankets",
  },
  JACKET: {
    label: "Jacket",
    pluralLabel: "Jackets",
    unitLabel: "jackets",
    description: "Insulated coats and windproof outer jackets",
  },
  SWEATER: {
    label: "Sweater",
    pluralLabel: "Sweaters",
    unitLabel: "sweaters",
    description: "Warm woollen pullovers and cardigans",
  },
  SOCKS: {
    label: "Socks",
    pluralLabel: "Socks (Pairs)",
    unitLabel: "pairs",
    description: "Thick thermal or woollen sock pairs",
  },
};

export const URGENCY_ORDER: readonly Urgency[] = [
  "1_CRITICAL",
  "2_HIGH",
  "3_NORMAL",
] as const;

export const URGENCY_META: Record<
  Urgency,
  {
    label: string;
    shortLabel: string;
    priorityRank: number;
    description: string;
  }
> = {
  "1_CRITICAL": {
    label: "Critical — Immediate Need",
    shortLabel: "Critical",
    priorityRank: 1,
    description: "Exposed sleepers or severe cold wave shortage tonight",
  },
  "2_HIGH": {
    label: "High — Within 24 Hours",
    shortLabel: "High",
    priorityRank: 2,
    description: "Shelter reserve running low for incoming residents",
  },
  "3_NORMAL": {
    label: "Normal — Replenishment",
    shortLabel: "Normal",
    priorityRank: 3,
    description: "Scheduled winter stock replenishment",
  },
};

export const PICKUP_STATUS_META: Record<
  PickupStatus,
  { label: string; description: string }
> = {
  OPEN: {
    label: "Open for Pickup",
    description: "Waiting for a nearby volunteer to accept this pickup",
  },
  ACCEPTED: {
    label: "Volunteer Assigned",
    description: "A volunteer is en route to collect the donated items",
  },
  AWAITING_OTP: {
    label: "Awaiting OTP",
    description: "Share your 6-digit verification code with the volunteer",
  },
  CONFIRMED: {
    label: "Confirmed — In Transit",
    description: "Handover verified; volunteer is bringing items to the hub",
  },
  DROPPED_OFF: {
    label: "Dropped Off at Hub",
    description: "Items checked in at the collection hub",
  },
  CANCELLED: {
    label: "Cancelled",
    description: "This pickup request was cancelled",
  },
};

export const SHELTER_REQUEST_STATUS_META: Record<
  ShelterRequestStatus,
  { label: string; description: string }
> = {
  OPEN: {
    label: "Open",
    description: "Awaiting volunteer delivery claims",
  },
  PARTIALLY_CLAIMED: {
    label: "Partially Claimed",
    description: "Some items are claimed; remaining items still need delivery",
  },
  FULLY_CLAIMED: {
    label: "Fully Claimed",
    description: "All remaining items are reserved by volunteers",
  },
  REDUCED_OVERCLAIMED: {
    label: "Reduced (Overclaimed)",
    description:
      "Requested count was reduced below active claimed/delivered units",
  },
  FULFILLED: {
    label: "Fulfilled",
    description: "All requested winter items have been delivered",
  },
  CANCELLED: {
    label: "Cancelled",
    description: "This shelter request was cancelled",
  },
};

export const CLAIM_STATUS_META: Record<
  ClaimStatus,
  { label: string; description: string }
> = {
  CLAIMED: {
    label: "Reserved at Hub",
    description: "Collect reserved items from the collection point before expiry",
  },
  PICKED_UP: {
    label: "Out for Delivery",
    description: "Items picked up from hub; deliver to shelter & verify OTP",
  },
  DELIVERED: {
    label: "Delivered",
    description: "Handover verified via shelter OTP and logged",
  },
  CANCELLED: {
    label: "Released / Cancelled",
    description: "Claim released back to hub stock and shelter request",
  },
};

export const CANCEL_REASON_LABELS: Record<CancelReason, string> = {
  VOLUNTEER_CANCEL: "Cancelled by volunteer",
  TIMEOUT: "Reservation window expired",
  SHELTER_REDUCED: "Released after shelter updated request",
};

export const CANCELLABLE_PICKUP_STATUSES: readonly PickupStatus[] = [
  "OPEN",
  "ACCEPTED",
  "AWAITING_OTP",
] as const;

export const ROLE_HOME_ROUTE: Record<UserRole, string> = {
  Donor: "/donor",
  Volunteer: "/volunteer",
  Shelter: "/shelter",
  Admin: "/admin",
};

export const ROLE_LABELS: Record<
  UserRole,
  { label: string; shortLabel: string; description: string }
> = {
  Donor: {
    label: "Donor",
    shortLabel: "Donor",
    description: "Schedule winter clothing pickups from your home or office",
  },
  Volunteer: {
    label: "Volunteer Runner",
    shortLabel: "Volunteer",
    description: "Collect donations and deliver reserved stock to night shelters",
  },
  Shelter: {
    label: "Night Shelter",
    shortLabel: "Shelter",
    description: "Request winter essentials and confirm incoming deliveries",
  },
  Admin: {
    label: "Hub Admin",
    shortLabel: "Admin",
    description: "Manage collection hub queue, inventory levels, and dispatch logs",
  },
};

export const DOMAIN_ERROR_MESSAGES: Record<DomainErrorCode, string> = {
  ALREADY_ACCEPTED:
    "Another volunteer has already accepted this pickup request.",
  PICKUP_NOT_ACTIVATED:
    "This pickup is not active yet. It becomes available 2 hours before the donor's scheduled slot.",
  PICKUP_TIMED_OUT:
    "This pickup request has timed out because its meetup window ended. Please wait for the donor to reschedule.",
  TOO_MANY_ACTIVE_PICKUPS:
    "You have reached your maximum active pickup limit. Complete or release one first.",
  REQUEST_NOT_OPEN:
    "This shelter request is no longer open for new claims.",
  NOTHING_TO_CLAIM:
    "Select at least 1 item to claim before submitting.",
  EXCEEDS_REMAINING:
    "Requested quantities exceed what the shelter still needs. Refresh and try again.",
  INSUFFICIENT_STOCK:
    "The selected collection hub does not have enough available stock for these items.",
  OTP_RESEND_LIMIT:
    "Maximum OTP resend limit (3) reached for this handover.",
  OTP_EXPIRED_USED_OR_LOCKED:
    "This OTP has expired, was already used, or is locked after 5 failed attempts. Request a new OTP.",
  OTP_MISMATCH:
    "Incorrect 6-digit OTP. Check with the recipient and try again.",
  OTP_ALREADY_USED:
    "This verification code has already been used.",
  INVALID_STATE:
    "This record is no longer in a valid state for that action. Refresh to view the latest status.",
  REQUEST_CHANGED:
    "The shelter updated this request while you were submitting. Review the updated counts.",
  REQUEST_CLOSED:
    "This shelter request has already been fulfilled or cancelled.",
  CANNOT_INCREASE_AFTER_PICKUP:
    "A volunteer has already picked up items from the hub. You can only decrease or cancel this request—raise a new request for additional items.",
  CLAIM_STATE_CHANGED:
    "This claim's status changed before your action completed. Refresh to continue.",
  RESERVATION_MISSING:
    "This reservation could not be found or has already been released.",
  INCONSISTENT_REQUEST:
    "Requested item counts are inconsistent with active claims or deliveries.",
  CANNOT_INCREASE_AFTER_PICKUP:
    "A volunteer has already departed from the collection point with items for this request. You can only decrease quantities now — increasing or adding items is no longer allowed.",
  NOT_EXPIRED:
    "This reservation window has not expired yet.",
  FORBIDDEN:
    "You do not have permission to perform this action.",
  CONFLICT:
    "A concurrent update occurred. Please review the latest data and retry.",
  FORBIDDEN_OWNER:
    "Only the assigned owner can perform this action.",
  UNAUTHORIZED:
    "Please sign in again to continue.",
  PICKUP_NOT_FOUND:
    "Pickup request could not be found.",
  CLAIM_NOT_FOUND:
    "Delivery claim could not be found.",
  REQUEST_NOT_FOUND:
    "Shelter request could not be found.",
  VOLUNTEER_NOT_FOUND:
    "Volunteer profile not found. Complete onboarding first.",
  STOCK_NOT_FOUND:
    "Stock record not found for that collection hub and item.",
  ADMIN_REGISTRATION_REQUIRED:
    "Volunteer, Night Shelter, and Admin accounts cannot self-register. Contact an Admin or sign in with your issued credentials.",
  INVALID_PROFILE_INPUT:
    "Please provide valid profile details.",
  USER_ALREADY_EXISTS:
    "An account with this email address already exists.",
  INVALID_PASSWORD:
    "Password must be at least 8 characters and include uppercase, lowercase, number, and symbol.",
  INVALID_JSON:
    "Invalid item payload format. Please check your quantities and try again.",
  PICKUP_ALREADY_CONFIRMED:
    "This pickup has already been confirmed by OTP.",
  CLAIM_ALREADY_COMPLETED:
    "This delivery claim has already been completed.",
  CANNOT_CANCEL_AFTER_CONFIRM:
    "Pickups cannot be cancelled after OTP confirmation.",
  PICKUP_NOT_CONFIRMED:
    "Pickup must be OTP-confirmed before confirming hub drop-off.",
  PICKUP_NOT_RELEASABLE:
    "This pickup can no longer be released.",
  MISSING_PICKUP_FIELDS:
    "Pickup OTP verification requires verified item quantities.",
  REQUEST_VERSION_CONFLICT:
    "The shelter request changed concurrently. Refresh and try again.",
  CLAIM_NOT_RELEASABLE:
    "This claim is no longer in a cancellable state.",
  EMPTY_ITEMS:
    "Please include at least 1 valid winter item.",
  INVALID_ITEM_TYPE:
    "Unsupported item type provided. Choose Blankets, Jackets, Sweaters, or Socks.",
  INVALID_QUANTITY:
    "Item quantities must be positive whole numbers.",
  CONCURRENCY_RETRY_EXHAUSTED:
    "Too many concurrent updates occurred. Please retry in a moment.",
};

export const OTP_CONFIG = {
  length: 6,
  ttlMs: 10 * 60 * 1000, // 10 minutes
  maxAttempts: 5,
  maxResends: 3,
} as const;

export const CLAIM_WINDOW_SECONDS = 2 * 60 * 60; // 2 hours
export const POLL_INTERVAL_MS = 70000;
export const DEFAULT_RADIUS_KM = 15;
export const DEFAULT_MAX_ACTIVE_PICKUPS = 3;

export interface PickupTimeSlot {
  id: string;
  label: string;
  startHour: number;
  endHour: number;
}

export const PICKUP_TIME_SLOTS: readonly PickupTimeSlot[] = [
  { id: "08_10", label: "8:00 AM – 10:00 AM", startHour: 8, endHour: 10 },
  { id: "10_12", label: "10:00 AM – 12:00 PM", startHour: 10, endHour: 12 },
  { id: "12_14", label: "12:00 PM – 2:00 PM", startHour: 12, endHour: 14 },
  { id: "14_16", label: "2:00 PM – 4:00 PM", startHour: 14, endHour: 16 },
  { id: "16_18", label: "4:00 PM – 6:00 PM", startHour: 16, endHour: 18 },
  { id: "18_20", label: "6:00 PM – 8:00 PM", startHour: 18, endHour: 20 },
  { id: "20_22", label: "8:00 PM – 10:00 PM", startHour: 20, endHour: 22 },
  { id: "22_24", label: "10:00 PM – 12:00 AM", startHour: 22, endHour: 24 },
] as const;

export interface DelhiLocationPreset {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
}

export const DELHI_CENTER: DelhiLocationPreset = {
  id: "cp",
  label: "Connaught Place Hub",
  address: "Block F, Connaught Place, New Delhi 110001",
  lat: 28.6315,
  lng: 77.2167,
};

export const DELHI_PRESET_LOCATIONS: readonly DelhiLocationPreset[] = [
  DELHI_CENTER,
  {
    id: "yamuna_pushta",
    label: "Yamuna Pushta",
    address: "Near Yamuna Pushta Night Shelter, Delhi 110006",
    lat: 28.6675,
    lng: 77.2285,
  },
  {
    id: "saket",
    label: "Saket",
    address: "B-14, Saket, New Delhi 110017",
    lat: 28.5245,
    lng: 77.2066,
  },
  {
    id: "kashmere_gate",
    label: "Kashmere Gate ISBT",
    address: "Ring Road, Kashmere Gate, Delhi 110006",
    lat: 28.6679,
    lng: 77.2291,
  },
  {
    id: "nizamuddin",
    label: "Hazrat Nizamuddin",
    address: "Nizamuddin West, New Delhi 110013",
    lat: 28.5916,
    lng: 77.2507,
  },
  {
    id: "aiims",
    label: "AIIMS / Safdarjung",
    address: "Sri Aurobindo Marg, Ansari Nagar, New Delhi 110029",
    lat: 28.5672,
    lng: 77.21,
  },
] as const;
