import { ulid } from "ulid";
import { PutCommand, QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, DomainError, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import { encodeGeo, geoCells, haversineKm } from "../../shared/geo";
import { assertGroup } from "../../shared/auth";
import { generateOtp, saveOtpNotification } from "../../shared/otp";
import { parseItemsJson } from "../../shared/validation";
import {
  INITIAL_PICKUP_RADIUS_KM,
  isPickupWithinActivationWindow,
  parseOptionalIsoTimestamp,
} from "../../shared/escalation";
import { AppSyncEvent } from "../../shared/types";

const INITIAL_PICKUP_OTP_TTL_MS = 24 * 60 * 60 * 1000;

async function findNearestCollectionPointId(lat: number, lng: number): Promise<string> {
  const cells = geoCells(lat, lng, 35);
  const candidates: Record<string, any>[] = [];

  for (let i = 0; i < cells.length; i += 30) {
    const chunk = cells.slice(i, i + 30);
    const results = await Promise.all(
      chunk.map((c) =>
        ddb.send(
          new QueryCommand({
            TableName: TABLE,
            IndexName: "GSI4_Geo",
            KeyConditionExpression: "GSI4PK = :pk AND begins_with(GSI4SK, :sk)",
            ExpressionAttributeValues: { ":pk": `GEO#${c}`, ":sk": "CP#" },
          })
        )
      )
    );
    for (const r of results) {
      if (r.Items) candidates.push(...r.Items);
    }
  }

  let pool = candidates;
  if (pool.length === 0) {
    const scanRes = await ddb.send(
      new ScanCommand({
        TableName: TABLE,
        FilterExpression: "entityType = :cp",
        ExpressionAttributeValues: { ":cp": "CollectionPoint" },
      })
    );
    pool = scanRes.Items ?? [];
  }

  const seen = new Set<string>();
  let bestId: string | null = null;
  let bestDist = Infinity;

  for (const cp of pool) {
    const id = typeof cp.collectionPointId === "string" ? cp.collectionPointId : null;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (cp.isActive === false) continue;

    const dist =
      typeof cp.lat === "number" && typeof cp.lng === "number"
        ? haversineKm(lat, lng, cp.lat, cp.lng)
        : Infinity;

    if (bestId === null || dist < bestDist) {
      bestId = id;
      bestDist = dist;
    }
  }

  if (!bestId) {
    throw new DomainError("INVALID_STATE", "No active collection point found.");
  }

  return bestId;
}

export const handler = async (ev: AppSyncEvent<any>) => {
  const donorId = assertGroup(ev, "Donor");
  const {
    items: rawItems,
    pickupAddress,
    availabilitySlot: rawSlot,
    slotStartAt: rawSlotStartAt,
    slotEndAt: rawSlotEndAt,
    lat,
    lng,
  } = ev.arguments;
  const items = parseItemsJson(rawItems);
  let availabilitySlot: string | undefined;
  if (rawSlot != null) {
    if (typeof rawSlot !== "string") {
      throw new DomainError("INVALID_PROFILE_INPUT");
    }
    const trimmedSlot = rawSlot.trim();
    if (trimmedSlot.length > 120) {
      throw new DomainError("INVALID_PROFILE_INPUT");
    }
    if (trimmedSlot.length > 0) {
      availabilitySlot = trimmedSlot;
    }
  }
  const slotStartAt = parseOptionalIsoTimestamp(rawSlotStartAt);
  const slotEndAt = parseOptionalIsoTimestamp(rawSlotEndAt);
  if (slotStartAt && slotEndAt && Date.parse(slotEndAt) <= Date.parse(slotStartAt)) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  const totalItems = Object.values(items).reduce((sum, q) => sum + q, 0);
  const collectionPointId = await findNearestCollectionPointId(lat, lng);

  const pickupId = `pck_${ulid()}`;
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const geohash5 = encodeGeo(lat, lng);
  const otpCode = generateOtp();
  const isActivate = slotStartAt
    ? isPickupWithinActivationWindow(slotStartAt, slotEndAt, nowMs)
    : true;

  const item = {
    ...keys.pickup(donorId, pickupId),
    entityType: "PickupRequest",
    pickupId,
    donorId,
    status: "OPEN",
    items,
    totalItems,
    pickupAddress,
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
    lat,
    lng,
    geohash5,
    collectionPointId,
    volunteerId: null,
    otp: {
      code: otpCode,
      expiresAt: nowMs + INITIAL_PICKUP_OTP_TTL_MS,
      attempts: 0,
      maxAttempts: 5,
      resendCount: 0,
    },
    GSI3PK: `PICKUP#${pickupId}`,
    GSI3SK: "METADATA",
    ...(isActivate
      ? {
          GSI4PK: `GEO#${geohash5}`,
          GSI4SK: `PICKUP#${now}#${pickupId}`,
        }
      : {}),
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  await ddb.send(new PutCommand({ TableName: TABLE, Item: item, ConditionExpression: "attribute_not_exists(PK)" }));
  await saveOtpNotification(donorId, pickupId, otpCode, nowMs, "PICKUP", INITIAL_PICKUP_OTP_TTL_MS);

  const { otp: _removedOtp, ...safe } = item;
  return safe;
};