import { ulid } from "ulid";
import { encode as encodeGeohash } from "ngeohash";
import {
  CLAIM_WINDOW_SECONDS,
  DEFAULT_MAX_ACTIVE_PICKUPS,
  DEFAULT_RADIUS_KM,
  ITEM_TYPES,
  OTP_CONFIG,
} from "@/lib/constants";
import { DomainClientError } from "@/lib/auth-helpers";
import { formatIstDate, sanitizeItemMap, sumItems, toIstDateInput } from "@/lib/format";
import type {
  AcceptDeliveryRequestInput,
  AcceptPickupRequestInput,
  AdjustStockInput,
  AdminLog,
  AdminQueueData,
  AdminRegisterUserInput,
  AdminRegisterUserResult,
  AuthSessionUser,
  CancelClaimInput,
  CancelPickupRequestInput,
  Claim,
  CollectionPoint,
  ConfirmDropOffInput,
  CreatePickupRequestInput,
  CreateShelterRequestInput,
  DemoOtpNotification,
  Donor,
  DonorDashboardData,
  GetAdminLogsByDayInput,
  GetAdminLogsRangeInput,
  GetAdminQueueInput,
  GetClaimByIdInput,
  GetCollectionPointStockInput,
  GetDonorDashboardInput,
  GetMyDemoOtpInput,
  GetPickupByIdInput,
  GetRequestWithClaimsInput,
  GetShelterProfileInput,
  GetVolunteerProfileInput,
  ItemType,
  ListManagedUsersInput,
  ListNearbyInput,
  ListShelterItemsInput,
  ListVolunteerTasksInput,
  ManagedUserRecord,
  MarkPickedUpInput,
  NearbyItem,
  PickupRequest,
  ReleasePickupInput,
  RequestLine,
  RequestWithClaimsData,
  ReschedulePickupRequestInput,
  SendOtpInput,
  SendOtpResult,
  Shelter,
  ShelterNeedMap,
  ShelterRequest,
  ShelterRequestStatus,
  Stock,
  UpdateShelterRequestInput,
  UpdateVolunteerLocationInput,
  UpsertProfileInput,
  UserRole,
  VerifyDeliveryOtpInput,
  VerifyDeliveryOtpResult,
  VerifyPickupOtpInput,
  VerifyPickupOtpResult,
  Volunteer,
  VolunteerTasksData,
} from "@/types/api";

const STORAGE_KEY = "sheltersync_mock_db_v1";
const MOCK_ROLE_KEY = "sheltersync_mock_role_v1";
const ACTIVATION_WINDOW_MS = 2 * 60 * 60 * 1000;
const INITIAL_PICKUP_RADIUS_KM = 5;
const PICKUP_RADIUS_STEPS_KM = [5, 10, 15, 25, 35] as const;
const RADIUS_EXPANSION_INTERVAL_MS = 5 * 60 * 1000;

function isPickupWindowExpired(
  slotStartAt?: string,
  slotEndAt?: string,
  nowMs: number = Date.now()
): boolean {
  const endMs = slotEndAt
    ? Date.parse(slotEndAt)
    : slotStartAt
      ? Date.parse(slotStartAt)
      : NaN;
  return Number.isFinite(endMs) && endMs <= nowMs;
}

function buildPickupTimeoutMessage(availabilitySlot?: string): string {
  const slotPart = availabilitySlot ? ` for ${availabilitySlot}` : "";
  return (
    `We're truly sorry — no volunteer was able to pick up your donation${slotPart} before the meetup window closed. ` +
    "Thank you so much for your kindness and willingness to help. Please pick a new convenient time slot below so we can immediately notify nearby volunteers!"
  );
}

function isWithinActivationWindow(
  slotStartAt?: string,
  slotEndAt?: string,
  nowMs: number = Date.now()
): boolean {
  if (!slotStartAt) return false;
  const startMs = Date.parse(slotStartAt);
  const endMs = slotEndAt ? Date.parse(slotEndAt) : startMs + 2 * 60 * 60 * 1000;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  return startMs <= nowMs + ACTIVATION_WINDOW_MS && endMs > nowMs;
}

function syncMockPickupActivationAndRadius(
  db: MockDb,
  nowMs: number = Date.now()
): void {
  const nowIso = new Date(nowMs).toISOString();
  let changed = false;
  for (const p of Object.values(db.pickups)) {
    if (p.status !== "OPEN") continue;
    if (
      !p.isTimedOut &&
      isPickupWindowExpired(p.slotStartAt, p.slotEndAt, nowMs)
    ) {
      p.isActivate = false;
      p.isTimedOut = true;
      p.timedOutAt = nowIso;
      p.timeoutMessage = buildPickupTimeoutMessage(p.availabilitySlot);
      p.updatedAt = nowIso;
      changed = true;
      continue;
    }
    if (p.isTimedOut) continue;
    if (
      p.isActivate !== true &&
      isWithinActivationWindow(p.slotStartAt, p.slotEndAt, nowMs)
    ) {
      p.isActivate = true;
      p.activatedAt = nowIso;
      p.searchRadiusKm = INITIAL_PICKUP_RADIUS_KM;
      p.lastExpandedAt = nowIso;
      p.expansionCount = 0;
      p.updatedAt = nowIso;
      changed = true;
      continue;
    }

    if (
      p.isActivate === true &&
      (!p.slotEndAt || Date.parse(p.slotEndAt) > nowMs) &&
      p.lastExpandedAt
    ) {
      const elapsed = nowMs - Date.parse(p.lastExpandedAt);
      const stepsDue = Math.floor(elapsed / RADIUS_EXPANSION_INTERVAL_MS);
      if (stepsDue > 0) {
        const curRadius = p.searchRadiusKm ?? INITIAL_PICKUP_RADIUS_KM;
        const curIdx = PICKUP_RADIUS_STEPS_KM.findIndex((r) => r >= curRadius);
        const startIdx = curIdx === -1 ? 0 : curIdx;
        const nextIdx = Math.min(
          PICKUP_RADIUS_STEPS_KM.length - 1,
          startIdx + stepsDue
        );
        if (nextIdx > startIdx) {
          p.searchRadiusKm = PICKUP_RADIUS_STEPS_KM[nextIdx];
          p.expansionCount = (p.expansionCount ?? 0) + (nextIdx - startIdx);
          p.lastExpandedAt = nowIso;
          p.updatedAt = nowIso;
          changed = true;
        }
      }
    }
  }
  if (changed) saveDb(db);
}

interface InternalOtpRecord {
  otp: string;
  payloadHash: string;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
  resendCount: number;
}

interface MockDb {
  collectionPoints: Record<string, CollectionPoint>;
  stocks: Record<string, Stock>; // `${cpId}#${itemType}`
  shelters: Record<string, Shelter>;
  volunteers: Record<string, Volunteer>;
  donors: Record<string, Donor>;
  pickups: Record<string, PickupRequest>;
  requests: Record<string, ShelterRequest>;
  claims: Record<string, Claim>;
  logs: AdminLog[];
  demoOtps: Record<string, DemoOtpNotification>; // `${purpose}#${refId}`
  internalOtps: Record<string, InternalOtpRecord>; // `${purpose}#${refId}`
  idempotency: Record<string, { result: unknown; expiresAt: number }>;
}

export const MOCK_ROLE_ACTORS: Record<
  UserRole,
  { sub: string; email: string; name: string; collectionPointId?: string }
> = {
  Donor: {
    sub: "don_01J9G",
    email: "priya.verma@sheltersync.in",
    name: "Priya Verma",
  },
  Volunteer: {
    sub: "vol_01J9E",
    email: "aarav.sharma@sheltersync.in",
    name: "Aarav Sharma",
  },
  Shelter: {
    sub: "sh_01J9C",
    email: "yamuna.shelter@sheltersync.in",
    name: "Yamuna Pushta Night Shelter",
  },
  Admin: {
    sub: "adm_01J9A",
    email: "cp.admin@sheltersync.in",
    name: "Connaught Place Hub Admin",
    collectionPointId: "cp_01J9A",
  },
};

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function stablePayloadHash(items: Record<string, number>): string {
  const sorted = Object.keys(items)
    .sort()
    .map((k) => `${k}:${items[k]}`)
    .join("|");
  return sorted;
}

function recalcLine(line: RequestLine): RequestLine {
  line.remaining = Math.max(0, line.requested - line.claimed - line.delivered);
  return line;
}

function buildNeedMap(
  lines: Record<string, RequestLine>,
  cancelled = false
): ShelterNeedMap {
  if (cancelled) {
    return { jackets: 0, sweaters: 0, blanket: 0, "socks(pairs)": 0 };
  }
  return {
    jackets: lines.JACKET?.remaining ?? 0,
    sweaters: lines.SWEATER?.remaining ?? 0,
    blanket: lines.BLANKET?.remaining ?? 0,
    "socks(pairs)": lines.SOCKS?.remaining ?? 0,
  };
}

function deriveRequestStatus(
  lines: Record<string, RequestLine>,
  cancelled = false
): { status: ShelterRequestStatus; remainingTotal: number; need: ShelterNeedMap } {
  let rem = 0;
  let claimed = 0;
  let delivered = 0;
  let over = false;

  for (const l of Object.values(lines)) {
    rem += l.remaining;
    claimed += l.claimed;
    delivered += l.delivered;
    if (l.claimed + l.delivered > l.requested) over = true;
  }

  let status: ShelterRequestStatus;
  if (cancelled) {
    status = "CANCELLED";
  } else if (rem === 0) {
    status =
      claimed === 0
        ? "FULFILLED"
        : over
          ? "REDUCED_OVERCLAIMED"
          : "FULLY_CLAIMED";
  } else {
    status = claimed > 0 || delivered > 0 ? "PARTIALLY_CLAIMED" : "OPEN";
  }
  return {
    status,
    remainingTotal: cancelled ? 0 : rem,
    need: buildNeedMap(lines, cancelled),
  };
}

function createSeedDb(): MockDb {
  const nowMs = Date.now();
  const isoAgo = (mins: number) =>
    new Date(nowMs - mins * 60_000).toISOString();
  const todayDay = toIstDateInput(new Date(nowMs));
  const todayLabel = formatIstDate(new Date(nowMs));
  const yesterdayIso = new Date(nowMs - 24 * 60 * 60_000).toISOString();
  const yesterdayLabel = formatIstDate(yesterdayIso);

  const cp1: CollectionPoint = {
    collectionPointId: "cp_01J9A",
    name: "Connaught Place Collection Hub",
    address: "Block F, Connaught Place, New Delhi 110001",
    lat: 28.6315,
    lng: 77.2167,
    geohash5: encodeGeohash(28.6315, 77.2167, 5),
    isActive: true,
    adminSub: "adm_01J9A",
    createdAt: isoAgo(1440),
    updatedAt: isoAgo(15),
  };

  const cp2: CollectionPoint = {
    collectionPointId: "cp_01J9B",
    name: "Kashmere Gate Relief Hub",
    address: "Ring Road, Kashmere Gate, Delhi 110006",
    lat: 28.6679,
    lng: 77.2291,
    geohash5: encodeGeohash(28.6679, 77.2291, 5),
    isActive: true,
    createdAt: isoAgo(1440),
    updatedAt: isoAgo(40),
  };

  const makeStock = (
    cpId: string,
    itemType: ItemType,
    avail: number,
    res: number,
    disp: number
  ): Stock => ({
    collectionPointId: cpId,
    itemType,
    availableQuantity: avail,
    reservedQuantity: res,
    dispatchedQuantity: disp,
    totalReceived: avail + res + disp,
    updatedAt: isoAgo(12),
  });

  const stocks: Record<string, Stock> = {
    "cp_01J9A#BLANKET": makeStock("cp_01J9A", "BLANKET", 48, 12, 34),
    "cp_01J9A#JACKET": makeStock("cp_01J9A", "JACKET", 26, 4, 18),
    "cp_01J9A#SWEATER": makeStock("cp_01J9A", "SWEATER", 32, 0, 14),
    "cp_01J9A#SOCKS": makeStock("cp_01J9A", "SOCKS", 60, 0, 40),
    "cp_01J9B#BLANKET": makeStock("cp_01J9B", "BLANKET", 24, 0, 16),
    "cp_01J9B#JACKET": makeStock("cp_01J9B", "JACKET", 15, 0, 9),
    "cp_01J9B#SWEATER": makeStock("cp_01J9B", "SWEATER", 18, 0, 12),
    "cp_01J9B#SOCKS": makeStock("cp_01J9B", "SOCKS", 30, 0, 20),
  };

  const sh1: Shelter = {
    shelterId: "sh_01J9C",
    name: "Yamuna Pushta Night Shelter",
    address: "Near Yamuna Pushta, Delhi 110006",
    contactPhone: "+91-98100-00144",
    contactEmail: "yamuna.shelter@sheltersync.in",
    lat: 28.6675,
    lng: 77.2285,
    geohash5: encodeGeohash(28.6675, 77.2285, 5),
    isActive: true,
    createdAt: isoAgo(2880),
    updatedAt: isoAgo(30),
  };

  const sh2: Shelter = {
    shelterId: "sh_01J9D",
    name: "Nizamuddin Winter Camp",
    address: "Nizamuddin West, New Delhi 110013",
    contactPhone: "+91-98100-00155",
    contactEmail: "nizamuddin@sheltersync.in",
    lat: 28.5916,
    lng: 77.2507,
    geohash5: encodeGeohash(28.5916, 77.2507, 5),
    isActive: true,
    createdAt: isoAgo(2880),
    updatedAt: isoAgo(50),
  };

  const vol1: Volunteer = {
    volunteerId: "vol_01J9E",
    name: "Aarav Sharma",
    phone: "+91-98100-00199",
    activeClaims: 2,
    activePickups: 2,
    maxActivePickups: DEFAULT_MAX_ACTIVE_PICKUPS,
    createdAt: isoAgo(2880),
    updatedAt: isoAgo(10),
  };

  const don1: Donor = {
    donorId: "don_01J9G",
    name: "Priya Verma",
    phone: "+91-98100-00231",
    email: "priya.verma@sheltersync.in",
    address: "B-14, Saket, New Delhi 110017",
    lat: 28.5245,
    lng: 77.2066,
    geohash5: encodeGeohash(28.5245, 77.2066, 5),
    createdAt: isoAgo(2880),
    updatedAt: isoAgo(15),
  };

  const pck1: PickupRequest = {
    pickupId: "pck_01J9P1",
    donorId: "don_01J9G",
    status: "AWAITING_OTP",
    items: { BLANKET: 6, JACKET: 4 },
    totalItems: 10,
    itemsHash: stablePayloadHash({ BLANKET: 6, JACKET: 4 }),
    pickupAddress: "B-14, Saket, New Delhi 110017",
    availabilitySlot: `${todayLabel} · 4:00 PM – 6:00 PM IST`,
    isActivate: true,
    lat: 28.5245,
    lng: 77.2066,
    geohash5: encodeGeohash(28.5245, 77.2066, 5),
    collectionPointId: "cp_01J9A",
    volunteerId: "vol_01J9E",
    acceptedAt: isoAgo(18),
    createdAt: isoAgo(45),
    updatedAt: isoAgo(5),
  };

  const pck2: PickupRequest = {
    pickupId: "pck_01J9P2",
    donorId: "don_01J9G",
    status: "OPEN",
    items: { SWEATER: 8, SOCKS: 12 },
    totalItems: 20,
    pickupAddress: "C-22, Hauz Khas Enclave, New Delhi 110016",
    availabilitySlot: `${todayLabel} · 6:00 PM – 8:00 PM IST`,
    slotStartAt: new Date(nowMs + 1 * 60 * 60_000).toISOString(),
    slotEndAt: new Date(nowMs + 3 * 60 * 60_000).toISOString(),
    isActivate: true,
    activatedAt: isoAgo(25),
    searchRadiusKm: 10,
    lastExpandedAt: isoAgo(2),
    expansionCount: 1,
    lat: 28.5494,
    lng: 77.2001,
    geohash5: encodeGeohash(28.5494, 77.2001, 5),
    collectionPointId: "cp_01J9A",
    volunteerId: null,
    createdAt: isoAgo(25),
    updatedAt: isoAgo(25),
  };

  const pck3: PickupRequest = {
    pickupId: "pck_01J9P3",
    donorId: "don_01J9H",
    status: "CONFIRMED",
    items: { BLANKET: 10 },
    totalItems: 10,
    itemsHash: stablePayloadHash({ BLANKET: 10 }),
    pickupAddress: "Block A, Lajpat Nagar II, New Delhi 110024",
    availabilitySlot: `${todayLabel} · 2:00 PM – 4:00 PM IST`,
    isActivate: true,
    lat: 28.5677,
    lng: 77.2433,
    geohash5: encodeGeohash(28.5677, 77.2433, 5),
    collectionPointId: "cp_01J9A",
    volunteerId: "vol_01J9E",
    acceptedAt: isoAgo(65),
    confirmedAt: isoAgo(20),
    createdAt: isoAgo(95),
    updatedAt: isoAgo(20),
  };

  const pck4: PickupRequest = {
    pickupId: "pck_01J9P4",
    donorId: "don_01J9G",
    status: "DROPPED_OFF",
    items: { BLANKET: 5, SWEATER: 5 },
    totalItems: 10,
    pickupAddress: "B-14, Saket, New Delhi 110017",
    availabilitySlot: `${yesterdayLabel} · 10:00 AM – 12:00 PM IST`,
    isActivate: true,
    lat: 28.5245,
    lng: 77.2066,
    geohash5: encodeGeohash(28.5245, 77.2066, 5),
    collectionPointId: "cp_01J9A",
    volunteerId: "vol_01J9E",
    confirmedAt: yesterdayIso,
    droppedOffAt: yesterdayIso,
    createdAt: yesterdayIso,
    updatedAt: yesterdayIso,
  };

  const pck5Slot = `${yesterdayLabel} · 6:00 PM – 8:00 PM IST`;
  const pck5: PickupRequest = {
    pickupId: "pck_01J9P5",
    donorId: "don_01J9G",
    status: "OPEN",
    items: { BLANKET: 4, JACKET: 2 },
    totalItems: 6,
    itemsHash: stablePayloadHash({ BLANKET: 4, JACKET: 2 }),
    pickupAddress: "B-14, Saket, New Delhi 110017",
    availabilitySlot: pck5Slot,
    slotStartAt: new Date(nowMs - 14 * 60 * 60_000).toISOString(),
    slotEndAt: new Date(nowMs - 12 * 60 * 60_000).toISOString(),
    isActivate: false,
    activatedAt: isoAgo(16 * 60),
    searchRadiusKm: 35,
    lastExpandedAt: isoAgo(12 * 60 + 5),
    expansionCount: 4,
    isTimedOut: true,
    timedOutAt: isoAgo(12 * 60),
    timeoutMessage: buildPickupTimeoutMessage(pck5Slot),
    lat: 28.5245,
    lng: 77.2066,
    geohash5: encodeGeohash(28.5245, 77.2066, 5),
    collectionPointId: "cp_01J9A",
    volunteerId: null,
    createdAt: yesterdayIso,
    updatedAt: isoAgo(12 * 60),
  };

  const req1: ShelterRequest = {
    requestId: "req_01J9R1",
    shelterId: "sh_01J9C",
    shelterName: "Yamuna Pushta Night Shelter",
    urgency: "1_CRITICAL",
    lines: {
      BLANKET: { requested: 25, claimed: 12, delivered: 5, remaining: 8 },
      JACKET: { requested: 10, claimed: 4, delivered: 0, remaining: 6 },
      SWEATER: { requested: 0, claimed: 0, delivered: 0, remaining: 0 },
      SOCKS: { requested: 0, claimed: 0, delivered: 0, remaining: 0 },
    },
    need: { jackets: 6, sweaters: 0, blanket: 8, "socks(pairs)": 0 },
    remainingTotal: 14,
    status: "PARTIALLY_CLAIMED",
    lat: 28.6675,
    lng: 77.2285,
    geohash5: encodeGeohash(28.6675, 77.2285, 5),
    version: 3,
    createdAt: isoAgo(180),
    updatedAt: isoAgo(20),
  };

  const req2: ShelterRequest = {
    requestId: "req_01J9R2",
    shelterId: "sh_01J9D",
    shelterName: "Nizamuddin Winter Camp",
    urgency: "2_HIGH",
    lines: {
      BLANKET: { requested: 0, claimed: 0, delivered: 0, remaining: 0 },
      JACKET: { requested: 0, claimed: 0, delivered: 0, remaining: 0 },
      SWEATER: { requested: 16, claimed: 0, delivered: 0, remaining: 16 },
      SOCKS: { requested: 30, claimed: 0, delivered: 0, remaining: 30 },
    },
    need: { jackets: 0, sweaters: 16, blanket: 0, "socks(pairs)": 30 },
    remainingTotal: 46,
    status: "OPEN",
    lat: 28.5916,
    lng: 77.2507,
    geohash5: encodeGeohash(28.5916, 77.2507, 5),
    version: 1,
    createdAt: isoAgo(90),
    updatedAt: isoAgo(90),
  };

  const req3: ShelterRequest = {
    requestId: "req_01J9R3",
    shelterId: "sh_01J9C",
    shelterName: "Yamuna Pushta Night Shelter",
    urgency: "3_NORMAL",
    lines: {
      BLANKET: { requested: 0, claimed: 0, delivered: 0, remaining: 0 },
      JACKET: { requested: 0, claimed: 0, delivered: 0, remaining: 0 },
      SWEATER: { requested: 0, claimed: 0, delivered: 0, remaining: 0 },
      SOCKS: { requested: 20, claimed: 0, delivered: 20, remaining: 0 },
    },
    need: { jackets: 0, sweaters: 0, blanket: 0, "socks(pairs)": 0 },
    remainingTotal: 0,
    status: "FULFILLED",
    lat: 28.6675,
    lng: 77.2285,
    geohash5: encodeGeohash(28.6675, 77.2285, 5),
    version: 2,
    createdAt: yesterdayIso,
    updatedAt: yesterdayIso,
  };

  const clm1: Claim = {
    claimId: "clm_01J9C1",
    volunteerId: "vol_01J9E",
    collectionPointId: "cp_01J9A",
    shelterId: "sh_01J9C",
    requestId: "req_01J9R1",
    items: { BLANKET: 8 },
    totalUnits: 8,
    snapshot: {
      shelterName: "Yamuna Pushta Night Shelter",
      collectionPointName: "Connaught Place Collection Hub",
      urgency: "1_CRITICAL",
    },
    status: "CLAIMED",
    claimExpiresAt: Math.floor(nowMs / 1000) + 5400,
    createdAt: isoAgo(30),
    updatedAt: isoAgo(30),
  };

  const clm2: Claim = {
    claimId: "clm_01J9C2",
    volunteerId: "vol_01J9E",
    collectionPointId: "cp_01J9A",
    shelterId: "sh_01J9C",
    requestId: "req_01J9R1",
    items: { BLANKET: 4, JACKET: 4 },
    totalUnits: 8,
    snapshot: {
      shelterName: "Yamuna Pushta Night Shelter",
      collectionPointName: "Connaught Place Collection Hub",
      urgency: "1_CRITICAL",
    },
    status: "PICKED_UP",
    claimExpiresAt: Math.floor(nowMs / 1000) + 6000,
    pickedUpAt: isoAgo(15),
    createdAt: isoAgo(40),
    updatedAt: isoAgo(15),
  };

  const logs: AdminLog[] = [
    {
      claimId: "clm_01J9C0",
      requestId: "req_01J9R1",
      shelterId: "sh_01J9C",
      shelterName: "Yamuna Pushta Night Shelter",
      volunteerId: "vol_01J9E",
      collectionPointId: "cp_01J9A",
      items: { BLANKET: 5 },
      totalUnits: 5,
      deliveredAt: `${todayDay}T08:30:00.000Z`,
    },
    {
      claimId: "clm_01J9C_OLD",
      requestId: "req_01J9R3",
      shelterId: "sh_01J9C",
      shelterName: "Yamuna Pushta Night Shelter",
      volunteerId: "vol_01J9F",
      collectionPointId: "cp_01J9A",
      items: { SOCKS: 20 },
      totalUnits: 20,
      deliveredAt: yesterdayIso,
    },
  ];

  const pickupOtpExpires = nowMs + OTP_CONFIG.ttlMs;
  const deliveryOtpExpires = nowMs + OTP_CONFIG.ttlMs;

  return {
    collectionPoints: { cp_01J9A: cp1, cp_01J9B: cp2 },
    stocks,
    shelters: { sh_01J9C: sh1, sh_01J9D: sh2 },
    volunteers: { vol_01J9E: vol1 },
    donors: { don_01J9G: don1 },
    pickups: {
      pck_01J9P1: pck1,
      pck_01J9P2: pck2,
      pck_01J9P3: pck3,
      pck_01J9P4: pck4,
      pck_01J9P5: pck5,
    },
    requests: {
      req_01J9R1: req1,
      req_01J9R2: req2,
      req_01J9R3: req3,
    },
    claims: {
      clm_01J9C1: clm1,
      clm_01J9C2: clm2,
    },
    logs,
    demoOtps: {
      "PICKUP#pck_01J9P1": {
        purpose: "PICKUP",
        refId: "pck_01J9P1",
        otp: "482913",
        expiresAt: pickupOtpExpires,
      },
      "PICKUP#pck_01J9P5": {
        purpose: "PICKUP",
        refId: "pck_01J9P5",
        otp: "615204",
        expiresAt: pickupOtpExpires,
      },
      "DELIVERY#clm_01J9C2": {
        purpose: "DELIVERY",
        refId: "clm_01J9C2",
        otp: "739204",
        expiresAt: deliveryOtpExpires,
      },
    },
    internalOtps: {
      "PICKUP#pck_01J9P1": {
        otp: "482913",
        payloadHash: stablePayloadHash({ BLANKET: 6, JACKET: 4 }),
        expiresAt: pickupOtpExpires,
        attempts: 0,
        maxAttempts: OTP_CONFIG.maxAttempts,
        resendCount: 1,
      },
      "PICKUP#pck_01J9P5": {
        otp: "615204",
        payloadHash: stablePayloadHash({ BLANKET: 4, JACKET: 2 }),
        expiresAt: pickupOtpExpires,
        attempts: 0,
        maxAttempts: OTP_CONFIG.maxAttempts,
        resendCount: 1,
      },
      "DELIVERY#clm_01J9C2": {
        otp: "739204",
        payloadHash: stablePayloadHash({ BLANKET: 4, JACKET: 4 }),
        expiresAt: deliveryOtpExpires,
        attempts: 0,
        maxAttempts: OTP_CONFIG.maxAttempts,
        resendCount: 1,
      },
    },
    idempotency: {},
  };
}

let serverMemoryDb: MockDb | null = null;

function loadDb(): MockDb {
  if (typeof window === "undefined") {
    if (!serverMemoryDb) serverMemoryDb = createSeedDb();
    return serverMemoryDb;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as MockDb;
    }
  } catch {
    // ignore storage errors
  }
  const seeded = createSeedDb();
  saveDb(seeded);
  return seeded;
}

function saveDb(db: MockDb): void {
  if (typeof window === "undefined") {
    serverMemoryDb = db;
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

export function resetMockDb(): void {
  const seeded = createSeedDb();
  saveDb(seeded);
}

export function getMockSessionUser(): AuthSessionUser | null {
  if (typeof window === "undefined") {
    const actor = MOCK_ROLE_ACTORS.Volunteer;
    return {
      sub: actor.sub,
      email: actor.email,
      role: "Volunteer",
      groups: ["Volunteer"],
      hasProfile: true,
    };
  }
  const stored = window.localStorage.getItem(MOCK_ROLE_KEY) as UserRole | null;
  if (!stored || !MOCK_ROLE_ACTORS[stored]) return null;
  const actor = MOCK_ROLE_ACTORS[stored];
  return {
    sub: actor.sub,
    email: actor.email,
    role: stored,
    groups: [stored],
    hasProfile: true,
  };
}

export function setMockRole(role: UserRole | null): AuthSessionUser | null {
  if (typeof window !== "undefined") {
    if (role) {
      window.localStorage.setItem(MOCK_ROLE_KEY, role);
    } else {
      window.localStorage.removeItem(MOCK_ROLE_KEY);
    }
  }
  return getMockSessionUser();
}

function activeActor(): AuthSessionUser {
  return (
    getMockSessionUser() || {
      sub: MOCK_ROLE_ACTORS.Volunteer.sub,
      email: MOCK_ROLE_ACTORS.Volunteer.email,
      role: "Volunteer",
      groups: ["Volunteer"],
      hasProfile: true,
    }
  );
}

function readIdem<T>(db: MockDb, op: string, key?: string): T | undefined {
  if (!key) return undefined;
  const rec = db.idempotency[`${op}#${key}`];
  if (rec && rec.expiresAt > Date.now()) {
    return rec.result as T;
  }
  return undefined;
}

function writeIdem(db: MockDb, op: string, key: string, result: unknown): void {
  db.idempotency[`${op}#${key}`] = {
    result,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  };
}

export const mockApi = {
  // --------------------------------------------------------------------------
  // Queries
  // --------------------------------------------------------------------------
  async getCollectionPointStock(
    input: GetCollectionPointStockInput
  ): Promise<Stock[]> {
    const db = loadDb();
    return Object.values(db.stocks).filter(
      (s) => s.collectionPointId === input.collectionPointId
    );
  },

  async getDonorDashboard(
    input?: GetDonorDashboardInput
  ): Promise<DonorDashboardData> {
    const db = loadDb();
    syncMockPickupActivationAndRadius(db);
    const donorId = input?.donorId || activeActor().sub;
    const donor = db.donors[donorId] ?? null;
    const pickups = Object.values(db.pickups)
      .filter((p) => p.donorId === donorId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { donor, pickups };
  },

  async getVolunteerProfile(
    input?: GetVolunteerProfileInput
  ): Promise<Volunteer | null> {
    const db = loadDb();
    const volunteerId = input?.volunteerId || activeActor().sub;
    return db.volunteers[volunteerId] ?? null;
  },

  async getShelterProfile(
    input?: GetShelterProfileInput
  ): Promise<Shelter | null> {
    const db = loadDb();
    const shelterId = input?.shelterId || activeActor().sub;
    return db.shelters[shelterId] ?? null;
  },

  async getClaimById(input: GetClaimByIdInput): Promise<Claim | null> {
    const db = loadDb();
    return db.claims[input.claimId] ?? null;
  },

  async listVolunteerTasks(
    input?: ListVolunteerTasksInput
  ): Promise<VolunteerTasksData> {
    const db = loadDb();
    syncMockPickupActivationAndRadius(db);
    const volunteerId = input?.volunteerId || activeActor().sub;
    const volunteer = db.volunteers[volunteerId] ?? null;
    const pickups = Object.values(db.pickups)
      .filter((p) => p.volunteerId === volunteerId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const claims = Object.values(db.claims)
      .filter((c) => c.volunteerId === volunteerId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { volunteer, pickups, claims };
  },

  async listShelterItems(
    input?: ListShelterItemsInput
  ): Promise<{ requests: ShelterRequest[]; claims: Claim[] }> {
    const db = loadDb();
    const shelterId = input?.shelterId || activeActor().sub;
    const requests = Object.values(db.requests)
      .filter((r) => r.shelterId === shelterId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const claims = Object.values(db.claims)
      .filter((c) => c.shelterId === shelterId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { requests, claims };
  },

  async getRequestWithClaims(
    input: GetRequestWithClaimsInput
  ): Promise<RequestWithClaimsData> {
    const db = loadDb();
    const req = db.requests[input.requestId];
    if (!req) throw new DomainClientError("REQUEST_NOT_FOUND");
    const claims = Object.values(db.claims)
      .filter((c) => c.requestId === input.requestId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { request: req, claims };
  },

  async getPickupById(input: GetPickupByIdInput): Promise<PickupRequest | null> {
    const db = loadDb();
    syncMockPickupActivationAndRadius(db);
    return db.pickups[input.pickupId] ?? null;
  },

  async reschedulePickupRequest(
    input: ReschedulePickupRequestInput
  ): Promise<PickupRequest> {
    const db = loadDb();
    const donorId = activeActor().sub;
    const pickup = db.pickups[input.pickupId];
    if (!pickup || pickup.donorId !== donorId) {
      throw new DomainClientError("PICKUP_NOT_FOUND", "Pickup request not found.");
    }
    if (pickup.status !== "OPEN") {
      throw new DomainClientError(
        "INVALID_STATE",
        "Only open pickup requests can be rescheduled."
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const slotStartMs = Date.parse(input.slotStartAt);
    const slotEndMs = Date.parse(input.slotEndAt);
    if (
      !input.availabilitySlot.trim() ||
      !Number.isFinite(slotStartMs) ||
      !Number.isFinite(slotEndMs) ||
      slotEndMs <= slotStartMs ||
      slotEndMs <= nowMs
    ) {
      throw new DomainClientError(
        "INVALID_INPUT",
        "Please select a valid upcoming date and 2-hour meetup slot."
      );
    }

    const activateNow = isWithinActivationWindow(
      input.slotStartAt,
      input.slotEndAt,
      nowMs
    );

    pickup.availabilitySlot = input.availabilitySlot.trim();
    pickup.slotStartAt = input.slotStartAt;
    pickup.slotEndAt = input.slotEndAt;
    pickup.updatedAt = nowIso;
    delete pickup.isTimedOut;
    delete pickup.timedOutAt;
    delete pickup.timeoutMessage;

    if (activateNow) {
      pickup.isActivate = true;
      pickup.activatedAt = nowIso;
      pickup.searchRadiusKm = INITIAL_PICKUP_RADIUS_KM;
      pickup.lastExpandedAt = nowIso;
      pickup.expansionCount = 0;
    } else {
      pickup.isActivate = false;
      delete pickup.activatedAt;
      delete pickup.searchRadiusKm;
      delete pickup.lastExpandedAt;
      delete pickup.expansionCount;
    }

    const otpExpiresAt =
      nowMs +
      Math.max(OTP_CONFIG.ttlMs, slotEndMs - nowMs + 2 * 60 * 60 * 1000);
    const otpKey = `PICKUP#${pickup.pickupId}`;
    const existingOtp =
      db.internalOtps[otpKey]?.otp || db.demoOtps[otpKey]?.otp;
    const otpCode =
      existingOtp || String(Math.floor(100000 + Math.random() * 900000));

    db.demoOtps[otpKey] = {
      purpose: "PICKUP",
      refId: pickup.pickupId,
      otp: otpCode,
      expiresAt: otpExpiresAt,
    };
    db.internalOtps[otpKey] = {
      otp: otpCode,
      payloadHash:
        db.internalOtps[otpKey]?.payloadHash ||
        pickup.itemsHash ||
        stablePayloadHash(pickup.items),
      expiresAt: otpExpiresAt,
      attempts: 0,
      maxAttempts: OTP_CONFIG.maxAttempts,
      resendCount: db.internalOtps[otpKey]?.resendCount ?? 1,
    };

    saveDb(db);
    return pickup;
  },

  async getAdminQueue(input: GetAdminQueueInput): Promise<AdminQueueData> {
    const db = loadDb();
    const cpId = input.collectionPointId;
    const pickups = Object.values(db.pickups)
      .filter((p) => p.collectionPointId === cpId && p.status === "CONFIRMED")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const claims = Object.values(db.claims)
      .filter((c) => c.collectionPointId === cpId && c.status === "CLAIMED")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { collectionPointId: cpId, pickups, claims };
  },

  async getAdminLogsByDay(input: GetAdminLogsByDayInput): Promise<AdminLog[]> {
    const db = loadDb();
    return db.logs
      .filter((log) => toIstDateInput(new Date(log.verifiedAt || log.deliveredAt)) === input.date)
      .sort((a, b) => (b.verifiedAt || b.deliveredAt).localeCompare(a.verifiedAt || a.deliveredAt));
  },

  async getAdminLogsRange(input: GetAdminLogsRangeInput): Promise<AdminLog[]> {
    const db = loadDb();
    return db.logs
      .filter((log) => {
        const day = toIstDateInput(new Date(log.verifiedAt || log.deliveredAt));
        return day >= input.startDate && day <= input.endDate;
      })
      .sort((a, b) => (b.verifiedAt || b.deliveredAt).localeCompare(a.verifiedAt || a.deliveredAt));
  },

  async listNearby(input: ListNearbyInput): Promise<NearbyItem[]> {
    const db = loadDb();
    const radiusKm = input.radiusKm ?? DEFAULT_RADIUS_KM;

    if (input.prefix === "CP#") {
      return Object.values(db.collectionPoints)
        .filter((cp) => cp.isActive)
        .map((cp) => ({
          ...cp,
          entityType: "CollectionPoint" as const,
          distanceKm: haversineKm(input.lat, input.lng, cp.lat, cp.lng),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm);
    }

    if (input.prefix === "PICKUP#") {
      const nowMs = Date.now();
      syncMockPickupActivationAndRadius(db, nowMs);
      return Object.values(db.pickups)
        .filter(
          (p) =>
            p.status === "OPEN" &&
            p.isActivate === true &&
            (!p.slotEndAt || Date.parse(p.slotEndAt) > nowMs)
        )
        .map((p) => ({
          ...p,
          entityType: "PickupRequest" as const,
          distanceKm: haversineKm(input.lat, input.lng, p.lat, p.lng),
        }))
        .filter((item) => {
          const maxRadius =
            typeof item.searchRadiusKm === "number"
              ? Math.min(radiusKm, item.searchRadiusKm)
              : radiusKm;
          return item.distanceKm <= maxRadius;
        })
        .sort((a, b) => a.distanceKm - b.distanceKm);
    }

    return Object.values(db.requests)
      .filter(
        (r) =>
          r.remainingTotal > 0 &&
          (r.status === "OPEN" || r.status === "PARTIALLY_CLAIMED")
      )
      .map((r) => ({
        ...r,
        entityType: "ShelterRequest" as const,
        distanceKm: haversineKm(input.lat, input.lng, r.lat, r.lng),
      }))
      .filter((item) => item.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  },

  async getMyDemoOtp(
    input: GetMyDemoOtpInput
  ): Promise<DemoOtpNotification | null> {
    const db = loadDb();
    const key = input.purpose
      ? `${input.purpose}#${input.refId}`
      : Object.keys(db.demoOtps).find((k) => k.endsWith(`#${input.refId}`));
    if (!key) return null;
    const notif = db.demoOtps[key];
    if (!notif || notif.expiresAt <= Date.now()) return null;
    return notif;
  },

  // --------------------------------------------------------------------------
  // Mutations
  // --------------------------------------------------------------------------
  async upsertProfile(input: UpsertProfileInput) {
    const db = loadDb();
    const sub = activeActor().sub;
    const now = new Date().toISOString();
    const geohash5 =
      input.lat != null && input.lng != null
        ? encodeGeohash(input.lat, input.lng, 5)
        : undefined;

    if (input.role === "Volunteer") {
      const existing = db.volunteers[sub];
      const item: Volunteer = {
        volunteerId: sub,
        name: input.name,
        phone: input.phone || "+91-98100-00199",
        activeClaims: existing?.activeClaims ?? 0,
        activePickups: existing?.activePickups ?? 0,
        maxActivePickups: existing?.maxActivePickups ?? DEFAULT_MAX_ACTIVE_PICKUPS,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      db.volunteers[sub] = item;
      saveDb(db);
      return item;
    }

    if (input.role === "Shelter") {
      const item: Shelter = {
        shelterId: sub,
        name: input.name,
        address: input.address || "New Delhi",
        contactPhone: input.phone || "+91-98100-00144",
        contactEmail: input.email || "shelter@sheltersync.in",
        lat: input.lat ?? 28.6675,
        lng: input.lng ?? 77.2285,
        geohash5: geohash5 ?? encodeGeohash(28.6675, 77.2285, 5),
        isActive: true,
        createdAt: db.shelters[sub]?.createdAt ?? now,
        updatedAt: now,
      };
      db.shelters[sub] = item;
      saveDb(db);
      return item;
    }

    if (input.role === "Admin") {
      const cpId = input.collectionPointId || "cp_01J9A";
      const item: CollectionPoint = {
        collectionPointId: cpId,
        adminSub: sub,
        name: input.name,
        address: input.address || "Connaught Place, New Delhi",
        lat: input.lat ?? 28.6315,
        lng: input.lng ?? 77.2167,
        geohash5: geohash5 ?? encodeGeohash(28.6315, 77.2167, 5),
        isActive: true,
        createdAt: db.collectionPoints[cpId]?.createdAt ?? now,
        updatedAt: now,
      };
      db.collectionPoints[cpId] = item;
      for (const itemType of ITEM_TYPES) {
        const stockKey = `${cpId}#${itemType}`;
        if (!db.stocks[stockKey]) {
          db.stocks[stockKey] = {
            collectionPointId: cpId,
            itemType,
            totalReceived: 0,
            availableQuantity: 0,
            reservedQuantity: 0,
            dispatchedQuantity: 0,
            updatedAt: now,
          };
        }
      }
      saveDb(db);
      return item;
    }

    const item: Donor = {
      donorId: sub,
      name: input.name,
      phone: input.phone || "+91-98100-00231",
      email: input.email,
      address: input.address || "Saket, New Delhi",
      lat: input.lat ?? 28.5245,
      lng: input.lng ?? 77.2066,
      geohash5,
      createdAt: db.donors[sub]?.createdAt ?? now,
      updatedAt: now,
    };
    db.donors[sub] = item;
    saveDb(db);
    return item;
  },

  async createPickupRequest(
    input: CreatePickupRequestInput
  ): Promise<PickupRequest> {
    const db = loadDb();
    const donorId = activeActor().sub;
    const cleaned = sanitizeItemMap(input.items);
    if (sumItems(cleaned) <= 0) {
      throw new DomainClientError("NOTHING_TO_CLAIM", "Add at least 1 item to donate.");
    }
    const activeCps = Object.values(db.collectionPoints).filter(
      (cp) => cp.isActive !== false
    );
    if (activeCps.length === 0) {
      throw new DomainClientError("INVALID_STATE", "No active collection point found.");
    }
    activeCps.sort(
      (a, b) =>
        haversineKm(input.lat, input.lng, a.lat, a.lng) -
        haversineKm(input.lat, input.lng, b.lat, b.lng)
    );
    const nearestCpId = activeCps[0].collectionPointId;
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const pickupId = `pck_${ulid()}`;
    const totalItems = sumItems(cleaned);
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = nowMs + 24 * 60 * 60 * 1000;
    const payloadHash = stablePayloadHash(cleaned);
    const availabilitySlot = input.availabilitySlot?.trim() || undefined;
    const slotStartAt = input.slotStartAt?.trim() || undefined;
    const slotEndAt = input.slotEndAt?.trim() || undefined;
    const isActivate = slotStartAt
      ? isWithinActivationWindow(slotStartAt, slotEndAt, nowMs)
      : true;
    const item: PickupRequest = {
      pickupId,
      donorId,
      status: "OPEN",
      items: cleaned,
      totalItems,
      pickupAddress: input.pickupAddress,
      ...(availabilitySlot ? { availabilitySlot } : {}),
      ...(slotStartAt ? { slotStartAt } : {}),
      ...(slotEndAt ? { slotEndAt } : {}),
      isActivate,
      ...(isActivate
        ? {
            activatedAt: now,
            searchRadiusKm: INITIAL_PICKUP_RADIUS_KM,
            lastExpandedAt: now,
            expansionCount: 0,
          }
        : {}),
      lat: input.lat,
      lng: input.lng,
      geohash5: encodeGeohash(input.lat, input.lng, 5),
      collectionPointId: nearestCpId,
      volunteerId: null,
      createdAt: now,
      updatedAt: now,
    };
    db.pickups[pickupId] = item;
    db.internalOtps[`PICKUP#${pickupId}`] = {
      otp,
      payloadHash,
      expiresAt,
      attempts: 0,
      maxAttempts: OTP_CONFIG.maxAttempts,
      resendCount: 0,
    };
    db.demoOtps[`PICKUP#${pickupId}`] = {
      purpose: "PICKUP",
      refId: pickupId,
      otp,
      expiresAt,
    };
    saveDb(db);
    return item;
  },

  async createShelterRequest(
    input: CreateShelterRequestInput
  ): Promise<ShelterRequest> {
    const db = loadDb();
    const shelterId = activeActor().sub;
    const cleaned = sanitizeItemMap(input.requestedItems);
    if (sumItems(cleaned) <= 0) {
      throw new DomainClientError("NOTHING_TO_CLAIM", "Add at least 1 item to request.");
    }
    const now = new Date().toISOString();
    const requestId = `req_${ulid()}`;
    const lines: Record<string, RequestLine> = {};
    for (const itemType of ITEM_TYPES) {
      const q = cleaned[itemType] ?? 0;
      lines[itemType] = { requested: q, claimed: 0, delivered: 0, remaining: q };
    }
    const item: ShelterRequest = {
      requestId,
      shelterId,
      shelterName: input.shelterName,
      urgency: input.urgency,
      lines,
      need: buildNeedMap(lines),
      remainingTotal: sumItems(cleaned),
      status: "OPEN",
      lat: input.lat,
      lng: input.lng,
      geohash5: encodeGeohash(input.lat, input.lng, 5),
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.requests[requestId] = item;
    saveDb(db);
    return item;
  },

  async acceptPickupRequest(
    input: AcceptPickupRequestInput
  ): Promise<PickupRequest> {
    const db = loadDb();
    const cached = readIdem<PickupRequest>(db, "ACCEPT_PICKUP", input.idempotencyKey);
    if (cached) return db.pickups[cached.pickupId] ?? cached;

    const volId = activeActor().sub;
    const vol = db.volunteers[volId];
    if (!vol) throw new DomainClientError("VOLUNTEER_NOT_FOUND");
    if (vol.activePickups >= vol.maxActivePickups) {
      throw new DomainClientError("TOO_MANY_ACTIVE_PICKUPS");
    }

    const pickup = db.pickups[input.pickupId];
    if (!pickup) throw new DomainClientError("PICKUP_NOT_FOUND");
    if (pickup.status !== "OPEN") {
      throw new DomainClientError("ALREADY_ACCEPTED");
    }
    if (
      pickup.isTimedOut === true ||
      isPickupWindowExpired(pickup.slotStartAt, pickup.slotEndAt)
    ) {
      throw new DomainClientError("PICKUP_TIMED_OUT");
    }
    if (pickup.isActivate === false) {
      throw new DomainClientError("PICKUP_NOT_ACTIVATED");
    }

    const now = new Date().toISOString();
    pickup.status = "ACCEPTED";
    pickup.volunteerId = volId;
    pickup.acceptedAt = now;
    pickup.updatedAt = now;
    vol.activePickups += 1;
    vol.updatedAt = now;

    writeIdem(db, "ACCEPT_PICKUP", input.idempotencyKey, pickup);
    saveDb(db);
    return pickup;
  },

  async releasePickup(input: ReleasePickupInput) {
    const db = loadDb();
    const volId = activeActor().sub;
    const pickup = db.pickups[input.pickupId];
    if (!pickup) throw new DomainClientError("PICKUP_NOT_FOUND");
    if (
      pickup.volunteerId !== volId ||
      (pickup.status !== "ACCEPTED" && pickup.status !== "AWAITING_OTP")
    ) {
      throw new DomainClientError("INVALID_STATE");
    }

    const now = new Date().toISOString();
    pickup.status = "OPEN";
    pickup.volunteerId = null;
    pickup.updatedAt = now;
    delete db.internalOtps[`PICKUP#${pickup.pickupId}`];
    delete db.demoOtps[`PICKUP#${pickup.pickupId}`];

    const vol = db.volunteers[volId];
    if (vol && vol.activePickups > 0) {
      vol.activePickups -= 1;
      vol.updatedAt = now;
    }

    saveDb(db);
    return { pickupId: pickup.pickupId, status: "OPEN" };
  },

  async cancelPickupRequest(input: CancelPickupRequestInput) {
    const db = loadDb();
    const pickup = db.pickups[input.pickupId];
    if (!pickup) throw new DomainClientError("PICKUP_NOT_FOUND");
    if (
      pickup.status !== "OPEN" &&
      pickup.status !== "ACCEPTED" &&
      pickup.status !== "AWAITING_OTP"
    ) {
      throw new DomainClientError("INVALID_STATE");
    }

    const now = new Date().toISOString();
    if (pickup.volunteerId) {
      const vol = db.volunteers[pickup.volunteerId];
      if (vol && vol.activePickups > 0) {
        vol.activePickups -= 1;
        vol.updatedAt = now;
      }
    }
    pickup.status = "CANCELLED";
    pickup.updatedAt = now;
    delete db.internalOtps[`PICKUP#${pickup.pickupId}`];
    delete db.demoOtps[`PICKUP#${pickup.pickupId}`];

    saveDb(db);
    return { pickupId: pickup.pickupId, status: "CANCELLED" };
  },

  async sendOtp(input: SendOtpInput): Promise<SendOtpResult> {
    const db = loadDb();
    const volId = activeActor().sub;
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = nowMs + OTP_CONFIG.ttlMs;
    const otpKey = `${input.purpose}#${input.refId}`;
    const prevResends = db.internalOtps[otpKey]?.resendCount ?? 0;

    if (prevResends >= OTP_CONFIG.maxResends) {
      throw new DomainClientError("OTP_RESEND_LIMIT");
    }

    if (input.purpose === "PICKUP") {
      const pickup = db.pickups[input.refId];
      if (!pickup) throw new DomainClientError("PICKUP_NOT_FOUND");
      if (
        pickup.volunteerId !== volId ||
        (pickup.status !== "ACCEPTED" && pickup.status !== "AWAITING_OTP")
      ) {
        throw new DomainClientError("INVALID_STATE");
      }
      const cleaned = sanitizeItemMap(input.items || pickup.items);
      if (sumItems(cleaned) <= 0) {
        throw new DomainClientError("NOTHING_TO_CLAIM", "Enter at least 1 verified item.");
      }
      const payloadHash = stablePayloadHash(cleaned);
      pickup.items = cleaned;
      pickup.totalItems = sumItems(cleaned);
      pickup.itemsHash = payloadHash;
      pickup.status = "AWAITING_OTP";
      pickup.updatedAt = now;

      db.internalOtps[otpKey] = {
        otp,
        payloadHash,
        expiresAt,
        attempts: 0,
        maxAttempts: OTP_CONFIG.maxAttempts,
        resendCount: prevResends + 1,
      };
    } else {
      const claim = db.claims[input.refId];
      if (!claim) throw new DomainClientError("CLAIM_NOT_FOUND");
      if (claim.volunteerId !== volId || claim.status !== "PICKED_UP") {
        throw new DomainClientError("INVALID_STATE");
      }
      const payloadHash = stablePayloadHash(claim.items);
      claim.updatedAt = now;
      db.internalOtps[otpKey] = {
        otp,
        payloadHash,
        expiresAt,
        attempts: 0,
        maxAttempts: OTP_CONFIG.maxAttempts,
        resendCount: prevResends + 1,
      };
    }

    db.demoOtps[otpKey] = {
      purpose: input.purpose,
      refId: input.refId,
      otp,
      expiresAt,
    };

    saveDb(db);
    return {
      sent: true,
      purpose: input.purpose,
      refId: input.refId,
      expiresAt,
    };
  },

  async verifyPickupOtp(input: VerifyPickupOtpInput): Promise<VerifyPickupOtpResult> {
    const db = loadDb();
    const cached = readIdem<VerifyPickupOtpResult>(db, "VERIFY_PICKUP", input.idempotencyKey);
    if (cached) return { ...cached, replayed: true };

    const volId = activeActor().sub;
    const pickup = db.pickups[input.pickupId];
    if (!pickup) throw new DomainClientError("PICKUP_NOT_FOUND");
    if (
      pickup.volunteerId !== volId ||
      (pickup.status !== "ACCEPTED" && pickup.status !== "AWAITING_OTP")
    ) {
      throw new DomainClientError("OTP_EXPIRED_USED_OR_LOCKED");
    }

    const otpKey = `PICKUP#${input.pickupId}`;
    const otpRec = db.internalOtps[otpKey];
    if (
      !otpRec ||
      otpRec.expiresAt <= Date.now() ||
      otpRec.attempts >= otpRec.maxAttempts
    ) {
      throw new DomainClientError("OTP_EXPIRED_USED_OR_LOCKED");
    }

    otpRec.attempts += 1;
    if (otpRec.otp !== input.otp.trim()) {
      saveDb(db);
      throw new DomainClientError(
        "OTP_MISMATCH",
        `Incorrect 6-digit OTP (${otpRec.maxAttempts - otpRec.attempts} attempts left).`
      );
    }

    const now = new Date().toISOString();
    const items = { ...pickup.items };
    const totalUnits = sumItems(items);
    for (const [itemType, qty] of Object.entries(items)) {
      const stockKey = `${pickup.collectionPointId}#${itemType}`;
      const existing = db.stocks[stockKey] || {
        collectionPointId: pickup.collectionPointId,
        itemType: itemType as ItemType,
        totalReceived: 0,
        availableQuantity: 0,
        reservedQuantity: 0,
        dispatchedQuantity: 0,
        updatedAt: now,
      };
      existing.availableQuantity += qty;
      existing.totalReceived += qty;
      existing.updatedAt = now;
      db.stocks[stockKey] = existing;
    }

    const vol = db.volunteers[volId];
    if (vol && vol.activePickups > 0) {
      vol.activePickups -= 1;
      vol.updatedAt = now;
    }

    const cp = db.collectionPoints[pickup.collectionPointId];
    const adminLog: AdminLog = {
      logType: "PICKUP_VERIFIED",
      status: "VERIFIED",
      refId: pickup.pickupId,
      pickupId: pickup.pickupId,
      donorId: pickup.donorId,
      pickupAddress: pickup.pickupAddress,
      ...(pickup.availabilitySlot ? { availabilitySlot: pickup.availabilitySlot } : {}),
      lat: pickup.lat,
      lng: pickup.lng,
      volunteerId: volId,
      collectionPointId: pickup.collectionPointId,
      collectionPointName: cp?.name ?? pickup.collectionPointId,
      items,
      totalUnits,
      otpVerified: true,
      requestCreatedAt: pickup.createdAt,
      ...(pickup.acceptedAt ? { acceptedAt: pickup.acceptedAt } : {}),
      verifiedAt: now,
      deliveredAt: now,
    };
    db.logs.unshift(adminLog);

    delete db.pickups[input.pickupId];
    delete db.internalOtps[otpKey];
    delete db.demoOtps[otpKey];

    const res: VerifyPickupOtpResult = {
      pickupId: pickup.pickupId,
      status: "VERIFIED",
      deleted: true,
      items,
      adminLog,
    };
    writeIdem(db, "VERIFY_PICKUP", input.idempotencyKey, res);
    saveDb(db);
    return res;
  },

  async confirmDropOff(input: ConfirmDropOffInput) {
    const db = loadDb();
    const pickup = db.pickups[input.pickupId];
    if (!pickup) throw new DomainClientError("PICKUP_NOT_FOUND");
    if (pickup.status !== "CONFIRMED") {
      throw new DomainClientError("INVALID_STATE");
    }

    const now = new Date().toISOString();
    pickup.status = "DROPPED_OFF";
    pickup.droppedOffAt = now;
    pickup.updatedAt = now;

    if (pickup.volunteerId) {
      const vol = db.volunteers[pickup.volunteerId];
      if (vol && vol.activePickups > 0) {
        vol.activePickups -= 1;
        vol.updatedAt = now;
      }
    }

    saveDb(db);
    return { pickupId: pickup.pickupId, status: "DROPPED_OFF" };
  },

  async acceptDeliveryRequest(
    input: AcceptDeliveryRequestInput
  ): Promise<Claim> {
    const db = loadDb();
    const cached = readIdem<Claim>(db, "ACCEPT_DELIVERY", input.idempotencyKey);
    if (cached) return db.claims[cached.claimId] ?? cached;

    const volId = activeActor().sub;
    const vol = db.volunteers[volId];
    if (!vol) throw new DomainClientError("VOLUNTEER_NOT_FOUND");

    const cleaned = sanitizeItemMap(input.items);
    const totalUnits = sumItems(cleaned);
    if (totalUnits <= 0) throw new DomainClientError("NOTHING_TO_CLAIM");

    const req = db.requests[input.requestId];
    if (!req) throw new DomainClientError("REQUEST_NOT_FOUND");
    if (req.status !== "OPEN" && req.status !== "PARTIALLY_CLAIMED") {
      throw new DomainClientError("REQUEST_NOT_OPEN");
    }

    for (const [k, q] of Object.entries(cleaned)) {
      if (!req.lines[k] || req.lines[k].remaining < q) {
        throw new DomainClientError("EXCEEDS_REMAINING");
      }
      const stock = db.stocks[`${input.collectionPointId}#${k}`];
      if (!stock || stock.availableQuantity < q) {
        throw new DomainClientError("INSUFFICIENT_STOCK");
      }
    }

    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    for (const [k, q] of Object.entries(cleaned)) {
      req.lines[k].claimed += q;
      recalcLine(req.lines[k]);
      const stock = db.stocks[`${input.collectionPointId}#${k}`];
      stock.availableQuantity -= q;
      stock.reservedQuantity += q;
      stock.updatedAt = now;
    }

    const derived = deriveRequestStatus(req.lines, false);
    req.status = derived.status;
    req.need = derived.need;
    req.remainingTotal = derived.remainingTotal;
    req.version += 1;
    req.updatedAt = now;

    vol.activeClaims += 1;
    vol.updatedAt = now;

    const cp = db.collectionPoints[input.collectionPointId];
    const claimId = `clm_${ulid()}`;
    const claim: Claim = {
      claimId,
      volunteerId: volId,
      collectionPointId: input.collectionPointId,
      shelterId: req.shelterId,
      requestId: req.requestId,
      items: cleaned,
      totalUnits,
      snapshot: {
        shelterName: req.shelterName,
        collectionPointName: cp?.name ?? input.collectionPointId,
        urgency: req.urgency,
      },
      status: "CLAIMED",
      claimExpiresAt: Math.floor(nowMs / 1000) + CLAIM_WINDOW_SECONDS,
      createdAt: now,
      updatedAt: now,
    };

    db.claims[claimId] = claim;
    writeIdem(db, "ACCEPT_DELIVERY", input.idempotencyKey, claim);
    saveDb(db);
    return claim;
  },

  async markPickedUp(input: MarkPickedUpInput) {
    const db = loadDb();
    const claim = db.claims[input.claimId];
    if (!claim) throw new DomainClientError("CLAIM_NOT_FOUND");
    if (claim.status !== "CLAIMED") {
      throw new DomainClientError("CLAIM_STATE_CHANGED");
    }

    const now = new Date().toISOString();
    claim.status = "PICKED_UP";
    claim.pickedUpAt = now;
    claim.updatedAt = now;
    saveDb(db);
    return { claimId: claim.claimId, status: "PICKED_UP" };
  },

  async verifyDeliveryOtp(input: VerifyDeliveryOtpInput): Promise<VerifyDeliveryOtpResult> {
    const db = loadDb();
    const cached = readIdem<VerifyDeliveryOtpResult>(
      db,
      "VERIFY_DELIVERY",
      input.idempotencyKey
    );
    if (cached) return { ...cached, replayed: true };

    const volId = activeActor().sub;
    const claim = db.claims[input.claimId];
    if (!claim) throw new DomainClientError("CLAIM_NOT_FOUND");
    if (claim.volunteerId !== volId || claim.status !== "PICKED_UP") {
      throw new DomainClientError("OTP_EXPIRED_USED_OR_LOCKED");
    }

    const otpKey = `DELIVERY#${input.claimId}`;
    const otpRec = db.internalOtps[otpKey];
    if (
      !otpRec ||
      otpRec.expiresAt <= Date.now() ||
      otpRec.attempts >= otpRec.maxAttempts
    ) {
      throw new DomainClientError("OTP_EXPIRED_USED_OR_LOCKED");
    }

    otpRec.attempts += 1;
    if (otpRec.otp !== input.otp.trim()) {
      saveDb(db);
      throw new DomainClientError(
        "OTP_MISMATCH",
        `Incorrect 6-digit OTP (${otpRec.maxAttempts - otpRec.attempts} attempts left).`
      );
    }

    const req = db.requests[claim.requestId];
    if (!req) throw new DomainClientError("REQUEST_NOT_FOUND");

    const nowIso = new Date().toISOString();
    for (const [k, q] of Object.entries(claim.items)) {
      req.lines[k].claimed -= q;
      req.lines[k].delivered += q;
      recalcLine(req.lines[k]);

      const stock = db.stocks[`${claim.collectionPointId}#${k}`];
      if (stock) {
        stock.reservedQuantity = Math.max(0, stock.reservedQuantity - q);
        stock.dispatchedQuantity += q;
        stock.updatedAt = nowIso;
      }
    }

    const derived = deriveRequestStatus(req.lines, req.status === "CANCELLED");
    req.status = derived.status;
    req.need = derived.need;
    req.remainingTotal = derived.remainingTotal;
    req.version += 1;
    req.updatedAt = nowIso;

    const vol = db.volunteers[volId];
    if (vol) {
      vol.activeClaims = Math.max(0, vol.activeClaims - 1);
      vol.updatedAt = nowIso;
    }

    const adminLog: AdminLog = {
      logType: "DELIVERY_VERIFIED",
      status: "VERIFIED",
      refId: claim.claimId,
      claimId: claim.claimId,
      requestId: claim.requestId,
      shelterId: claim.shelterId,
      shelterName: claim.snapshot.shelterName,
      volunteerId: volId,
      collectionPointId: claim.collectionPointId,
      collectionPointName: claim.snapshot.collectionPointName,
      urgency: claim.snapshot.urgency,
      items: { ...claim.items },
      totalUnits: claim.totalUnits,
      otpVerified: true,
      requestCreatedAt: claim.createdAt,
      ...(claim.pickedUpAt ? { pickedUpAt: claim.pickedUpAt } : {}),
      verifiedAt: nowIso,
      deliveredAt: nowIso,
    };
    db.logs.unshift(adminLog);

    delete db.claims[input.claimId];
    delete db.internalOtps[otpKey];
    delete db.demoOtps[otpKey];
    const res: VerifyDeliveryOtpResult = {
      claimId: claim.claimId,
      status: "VERIFIED",
      deleted: true,
      items: { ...claim.items },
      adminLog,
    };
    writeIdem(db, "VERIFY_DELIVERY", input.idempotencyKey, res);
    saveDb(db);
    return res;
  },

  async cancelClaim(input: CancelClaimInput) {
    const db = loadDb();
    if (input.idempotencyKey) {
      const cached = readIdem(db, "CANCEL_CLAIM", input.idempotencyKey);
      if (cached) return cached;
    }

    const claim = db.claims[input.claimId];
    if (!claim) throw new DomainClientError("CLAIM_NOT_FOUND");
    if (claim.status !== "CLAIMED" && claim.status !== "PICKED_UP") {
      throw new DomainClientError("CLAIM_STATE_CHANGED");
    }

    const req = db.requests[claim.requestId];
    const nowIso = new Date().toISOString();
    if (req) {
      for (const [k, q] of Object.entries(claim.items)) {
        if (req.lines[k]) {
          req.lines[k].claimed = Math.max(0, req.lines[k].claimed - q);
          recalcLine(req.lines[k]);
        }
      }
      const derived = deriveRequestStatus(req.lines, req.status === "CANCELLED");
      req.status = derived.status;
      req.need = derived.need;
      req.remainingTotal = derived.remainingTotal;
      req.version += 1;
      req.updatedAt = nowIso;
    }

    for (const [k, q] of Object.entries(claim.items)) {
      const stock = db.stocks[`${claim.collectionPointId}#${k}`];
      if (stock) {
        stock.reservedQuantity = Math.max(0, stock.reservedQuantity - q);
        stock.availableQuantity += q;
        stock.updatedAt = nowIso;
      }
    }

    const vol = db.volunteers[claim.volunteerId];
    if (vol) {
      vol.activeClaims = Math.max(0, vol.activeClaims - 1);
      vol.updatedAt = nowIso;
    }

    claim.status = "CANCELLED";
    claim.cancelReason = "VOLUNTEER_CANCEL";
    claim.updatedAt = nowIso;
    delete db.internalOtps[`DELIVERY#${claim.claimId}`];
    delete db.demoOtps[`DELIVERY#${claim.claimId}`];

    const res = {
      claimId: claim.claimId,
      status: "CANCELLED",
      cancelReason: "VOLUNTEER_CANCEL",
    };
    if (input.idempotencyKey) {
      writeIdem(db, "CANCEL_CLAIM", input.idempotencyKey, res);
    }
    saveDb(db);
    return res;
  },

  async updateShelterRequest(input: UpdateShelterRequestInput) {
    const db = loadDb();
    if (input.idempotencyKey) {
      const cached = readIdem(db, "UPDATE_REQUEST", input.idempotencyKey);
      if (cached) return cached;
    }

    const req = db.requests[input.requestId];
    if (!req) throw new DomainClientError("REQUEST_NOT_FOUND");
    if (req.status === "CANCELLED" || req.status === "FULFILLED") {
      throw new DomainClientError("REQUEST_NOT_OPEN");
    }

    const cancel = Boolean(input.cancel);
    const targets = cancel ? {} : sanitizeItemMap(input.requestedItems || {});
    const nowIso = new Date().toISOString();

    const activeClaims = Object.values(db.claims)
      .filter(
        (c) =>
          c.requestId === req.requestId &&
          (c.status === "CLAIMED" || c.status === "PICKED_UP")
      )
      .sort((a, b) => {
        const rank = (s: string) => (s === "CLAIMED" ? 0 : 1);
        return rank(a.status) - rank(b.status);
      });

    const hasPickedUp = activeClaims.some((c) => c.status === "PICKED_UP");
    const allKeys = Array.from(
      new Set([
        ...ITEM_TYPES,
        ...Object.keys(req.lines),
        ...Object.keys(targets),
      ])
    if (!cancel) {
      const hasPickedUp =
        req.status === "REDUCED_OVERCLAIMED" ||
        Object.values(db.claims).some(
          (c) => c.requestId === req.requestId && c.status === "PICKED_UP"
        );
      if (hasPickedUp) {
        const allKeys = new Set([
          ...ITEM_TYPES,
          ...Object.keys(req.lines),
          ...Object.keys(targets),
        ]);
        for (const k of allKeys) {
          if ((targets[k] ?? 0) > (req.lines[k]?.requested ?? 0)) {
            throw new DomainClientError("CANNOT_INCREASE_AFTER_PICKUP");
          }
        }
      }
    }

    const claimedForReq = Object.values(db.claims).filter(
      (c) => c.requestId === req.requestId && c.status === "CLAIMED"
    );

    if (!cancel && hasPickedUp) {
      for (const k of allKeys) {
        const prevReq = req.lines[k]?.requested ?? 0;
        const nextReq = targets[k] ?? 0;
        if (nextReq > prevReq) {
          throw new DomainClientError("CANNOT_INCREASE_AFTER_PICKUP");
        }
      }
    }

    const needToReturn: Record<string, number> = {};
    const remainingReturn: Record<string, number> = {};
    for (const k of allKeys) {
      const cur = req.lines[k] || {
        requested: 0,
        claimed: 0,
        delivered: 0,
        remaining: 0,
      };
      const nextTarget = cancel ? 0 : (targets[k] ?? 0);
      const excess = cancel
        ? cur.claimed
        : Math.max(0, cur.claimed + cur.delivered - nextTarget);
      const capped = Math.min(cur.claimed, excess);
      needToReturn[k] = capped;
      remainingReturn[k] = capped;
    }

    for (const c of activeClaims) {
      const returnedForClaim: Record<string, number> = {};
      for (const [k, q] of Object.entries(c.items)) {
        const rem = remainingReturn[k] ?? 0;
        if (rem > 0 && q > 0) {
          const take = Math.min(q, rem);
          returnedForClaim[k] = take;
          remainingReturn[k] = rem - take;
        }
      }
      if (Object.keys(returnedForClaim).length === 0) continue;

      const nextItems: Record<string, number> = {};
      for (const [k, q] of Object.entries(c.items)) {
        const remQty = q - (returnedForClaim[k] ?? 0);
        if (remQty > 0) nextItems[k] = remQty;
      }
      const returnedTotal = sumItems(returnedForClaim);
      const nextTotal = Math.max(0, c.totalUnits - returnedTotal);
      const claimCancelled =
        nextTotal === 0 || Object.keys(nextItems).length === 0;

      for (const [k, q] of Object.entries(returnedForClaim)) {
        const stock = db.stocks[`${c.collectionPointId}#${k}`];
        if (stock) {
          stock.reservedQuantity = Math.max(0, stock.reservedQuantity - q);
          stock.availableQuantity += q;
          stock.updatedAt = nowIso;
        }
      }

      const vol = db.volunteers[c.volunteerId];
      if (vol) {
        vol.remainingCapacity = Math.min(
          vol.vehicleCapacityUnits,
          vol.remainingCapacity + returnedTotal
        );
        if (claimCancelled) {
          vol.activeClaims = Math.max(0, vol.activeClaims - 1);
        }
        vol.updatedAt = nowIso;
      }

      if (claimCancelled) {
        c.status = "CANCELLED";
        c.cancelReason = "SHELTER_REDUCED";
        delete db.internalOtps[`DELIVERY#${c.claimId}`];
        delete db.demoOtps[`DELIVERY#${c.claimId}`];
      } else {
        c.items = nextItems;
        c.totalUnits = nextTotal;
      }
      c.updatedAt = nowIso;
    }

    for (const k of allKeys) {
      const prev = req.lines[k] || {
        requested: 0,
        claimed: 0,
        delivered: 0,
        remaining: 0,
      };
      const returnedForItem = needToReturn[k] - (remainingReturn[k] ?? 0);
      const nextClaimed = Math.max(0, prev.claimed - returnedForItem);
      const cur: RequestLine = {
        requested: cancel ? prev.requested : (targets[k] ?? 0),
        claimed: nextClaimed,
        delivered: prev.delivered,
        remaining: 0,
      };
      if (!cancel) recalcLine(cur);
      req.lines[k] = cur;
    }

    const derived = deriveRequestStatus(req.lines, cancel);
    req.status = derived.status;
    req.need = derived.need;
    req.remainingTotal = derived.remainingTotal;
    req.version += 1;
    req.updatedAt = nowIso;

    const res = {
      requestId: req.requestId,
      lines: req.lines,
      cancelled: cancel,
    };
    if (input.idempotencyKey) {
      writeIdem(db, "UPDATE_REQUEST", input.idempotencyKey, res);
    }
    saveDb(db);
    return res;
  },

  async adjustStock(input: AdjustStockInput): Promise<Stock> {
    const db = loadDb();
    const now = new Date().toISOString();
    const key = `${input.collectionPointId}#${input.itemType}`;
    const existing = db.stocks[key] || {
      collectionPointId: input.collectionPointId,
      itemType: input.itemType,
      totalReceived: 0,
      availableQuantity: 0,
      reservedQuantity: 0,
      dispatchedQuantity: 0,
      updatedAt: now,
    };
    if (existing.availableQuantity + input.delta < 0) {
      throw new DomainClientError("INSUFFICIENT_STOCK");
    }
    existing.availableQuantity += input.delta;
    existing.totalReceived += input.delta;
    existing.updatedAt = now;
    db.stocks[key] = existing;
    saveDb(db);
    return existing;
  },

  async listManagedUsers(
    input?: ListManagedUsersInput
  ): Promise<ManagedUserRecord[]> {
    const db = loadDb();
    const roleFilter = input?.role;
    const rows: ManagedUserRecord[] = [];

    if (!roleFilter || roleFilter === "Volunteer") {
      for (const vol of Object.values(db.volunteers)) {
        rows.push({
          sub: vol.volunteerId,
          email: vol.email || `${vol.volunteerId}@mock.sheltersync.in`,
          role: "Volunteer",
          name: vol.name,
          phone: vol.phone,
          userStatus: "CONFIRMED",
          enabled: true,
          createdAt: vol.createdAt ?? new Date(0).toISOString(),
        });
      }
    }

    if (!roleFilter || roleFilter === "Shelter") {
      for (const sh of Object.values(db.shelters)) {
        rows.push({
          sub: sh.shelterId,
          email: sh.contactEmail,
          role: "Shelter",
          name: sh.name,
          phone: sh.contactPhone,
          address: sh.address,
          lat: sh.lat,
          lng: sh.lng,
          userStatus: "CONFIRMED",
          enabled: sh.isActive,
          createdAt: sh.createdAt ?? new Date(0).toISOString(),
        });
      }
    }

    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async adminRegisterUser(
    input: AdminRegisterUserInput
  ): Promise<AdminRegisterUserResult> {
    const db = loadDb();
    const normalizedEmail = input.email.trim().toLowerCase();
    const dupVol = Object.values(db.volunteers).some(
      (v) => v.email?.toLowerCase() === normalizedEmail
    );
    const dupSh = Object.values(db.shelters).some(
      (s) => s.contactEmail.toLowerCase() === normalizedEmail
    );
    if (dupVol || dupSh) {
      throw new DomainClientError("USER_ALREADY_EXISTS");
    }

    const now = new Date().toISOString();
    if (input.role === "Volunteer") {
      const sub = `vol_mock_${ulid()}`;
      const item: Volunteer = {
        volunteerId: sub,
        name: input.name.trim(),
        phone: input.phone?.trim() || "+91-98100-00199",
        email: normalizedEmail,
        activeClaims: 0,
        activePickups: 0,
        maxActivePickups: DEFAULT_MAX_ACTIVE_PICKUPS,
        createdAt: now,
        updatedAt: now,
      };
      db.volunteers[sub] = item;
      saveDb(db);
      return {
        user: {
          sub,
          email: normalizedEmail,
          role: "Volunteer",
          name: item.name,
          phone: item.phone,
          userStatus: input.requirePasswordChange
            ? "FORCE_CHANGE_PASSWORD"
            : "CONFIRMED",
          enabled: true,
          createdAt: now,
        },
        profile: item,
      };
    }

    const sub = `shl_mock_${ulid()}`;
    const lat = input.lat ?? 28.6675;
    const lng = input.lng ?? 77.2285;
    const item: Shelter = {
      shelterId: sub,
      name: input.name.trim(),
      address: input.address?.trim() || "New Delhi",
      contactPhone: input.phone?.trim() || "+91-98100-00144",
      contactEmail: normalizedEmail,
      lat,
      lng,
      geohash5: encodeGeohash(lat, lng, 5),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    db.shelters[sub] = item;
    saveDb(db);
    return {
      user: {
        sub,
        email: normalizedEmail,
        role: "Shelter",
        name: item.name,
        phone: item.contactPhone,
        address: item.address,
        lat: item.lat,
        lng: item.lng,
        userStatus: input.requirePasswordChange
          ? "FORCE_CHANGE_PASSWORD"
          : "CONFIRMED",
        enabled: true,
        createdAt: now,
      },
      profile: item,
    };
  },

  async updateVolunteerLocation(
    input: UpdateVolunteerLocationInput
  ): Promise<Volunteer> {
    const db = loadDb();
    const volId = activeActor().sub;
    const volunteer = db.volunteers[volId];
    if (!volunteer) throw new DomainClientError("VOLUNTEER_NOT_FOUND");
    const now = new Date().toISOString();
    volunteer.live_lat = input.live_lat;
    volunteer.live_long = input.live_long;
    volunteer.locationUpdatedAt = now;
    volunteer.updatedAt = now;
    saveDb(db);
    return volunteer;
  },
};
