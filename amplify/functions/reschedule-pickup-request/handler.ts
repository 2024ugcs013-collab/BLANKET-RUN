import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, DomainError, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import { encodeGeo } from "../../shared/geo";
import { assertGroup } from "../../shared/auth";
import { getPickup } from "../../shared/queries";
import { generateOtp, saveOtpNotification } from "../../shared/otp";
import {
  INITIAL_PICKUP_RADIUS_KM,
  isPickupWithinActivationWindow,
  parseOptionalIsoTimestamp,
} from "../../shared/escalation";
import { AppSyncEvent } from "../../shared/types";

const MIN_OTP_TTL_MS = 24 * 60 * 60 * 1000;

export const handler = async (
  ev: AppSyncEvent<{
    pickupId: string;
    availabilitySlot: string;
    slotStartAt: string;
    slotEndAt: string;
  }>
) => {
  const donorId = assertGroup(ev, "Donor");
  const {
    pickupId,
    availabilitySlot: rawSlot,
    slotStartAt: rawStart,
    slotEndAt: rawEnd,
  } = ev.arguments ?? {};

  if (typeof pickupId !== "string" || !pickupId.trim()) {
    throw new DomainError("PICKUP_NOT_FOUND");
  }
  if (typeof rawSlot !== "string") {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }
  const availabilitySlot = rawSlot.trim();
  if (!availabilitySlot || availabilitySlot.length > 120) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  const slotStartAt = parseOptionalIsoTimestamp(rawStart);
  const slotEndAt = parseOptionalIsoTimestamp(rawEnd);
  const nowMs = Date.now();
  if (
    !slotStartAt ||
    !slotEndAt ||
    Date.parse(slotEndAt) <= Date.parse(slotStartAt) ||
    Date.parse(slotEndAt) <= nowMs
  ) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  const pickup = await getPickup(donorId, pickupId.trim());
  if (pickup.status !== "OPEN") {
    throw new DomainError("INVALID_STATE");
  }

  const nowIso = new Date(nowMs).toISOString();
  const isActivate = isPickupWithinActivationWindow(slotStartAt, slotEndAt, nowMs);
  const geohash5 =
    typeof pickup.geohash5 === "string"
      ? pickup.geohash5
      : encodeGeo(pickup.lat, pickup.lng);

  const otpCode =
    typeof pickup.otp?.code === "string" ? pickup.otp.code : generateOtp();
  const otpTtlMs = Math.max(
    MIN_OTP_TTL_MS,
    Date.parse(slotEndAt) - nowMs + 2 * 60 * 60 * 1000
  );
  const updatedOtp = {
    code: otpCode,
    expiresAt: nowMs + otpTtlMs,
    attempts: 0,
    maxAttempts: 5,
    resendCount: pickup.otp?.resendCount ?? 0,
  };

  let updated: Record<string, any> | undefined;
  try {
    const res = await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: keys.pickup(donorId, pickup.pickupId),
        UpdateExpression: isActivate
          ? "SET availabilitySlot = :slot, slotStartAt = :start, slotEndAt = :end, isActivate = :act, activatedAt = :now, searchRadiusKm = :r, lastExpandedAt = :now, expansionCount = :zero, otp = :otp, updatedAt = :now, #v = #v + :one, GSI4PK = :g4pk, GSI4SK = :g4sk REMOVE isTimedOut, timedOutAt, timeoutMessage"
          : "SET availabilitySlot = :slot, slotStartAt = :start, slotEndAt = :end, isActivate = :act, otp = :otp, updatedAt = :now, #v = #v + :one REMOVE isTimedOut, timedOutAt, timeoutMessage, activatedAt, searchRadiusKm, lastExpandedAt, expansionCount, GSI4PK, GSI4SK",
        ConditionExpression: "#status = :open",
        ExpressionAttributeNames: { "#status": "status", "#v": "version" },
        ExpressionAttributeValues: {
          ":slot": availabilitySlot,
          ":start": slotStartAt,
          ":end": slotEndAt,
          ":act": isActivate,
          ":otp": updatedOtp,
          ":now": nowIso,
          ":one": 1,
          ":open": "OPEN",
          ...(isActivate
            ? {
                ":r": INITIAL_PICKUP_RADIUS_KM,
                ":zero": 0,
                ":g4pk": `GEO#${geohash5}`,
                ":g4sk": `PICKUP#${pickup.createdAt}#${pickup.pickupId}`,
              }
            : {}),
        },
        ReturnValues: "ALL_NEW",
      })
    );
    updated = res.Attributes;
  } catch (err: any) {
    if (err?.name === "ConditionalCheckFailedException") {
      throw new DomainError("INVALID_STATE");
    }
    throw err;
  }

  await saveOtpNotification(
    donorId,
    pickup.pickupId,
    otpCode,
    nowMs,
    "PICKUP",
    otpTtlMs
  );

  const { otp: _removedOtp, ...safe } = updated ?? {};
  return safe;
};
