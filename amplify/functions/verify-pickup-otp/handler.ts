import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { TABLE, readIdem, idemPut, receiveStock, sum, transactWithRetry } from "../../shared/lib";
import { checkInlineOtp } from "../../shared/otp";
import { AppSyncEvent } from "../../shared/types";

const OP = "VERIFY_PICKUP";

export const handler = async (ev: AppSyncEvent<{ donorId: string; pickupId: string; otp: string; idempotencyKey: string }>) => {
  const vol = assertGroup(ev, "Volunteer");
  const { donorId, pickupId, otp, idempotencyKey } = ev.arguments;
  if (await readIdem(OP, idempotencyKey)) {
    return { pickupId, status: "VERIFIED", deleted: true, replayed: true };
  }

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const pickup = await checkInlineOtp(
    keys.pickup(donorId, pickupId),
    "PICKUP",
    pickupId,
    otp.trim(),
    vol,
    ["ACCEPTED", "AWAITING_OTP"],
    nowMs
  );

  const items = (pickup.items || {}) as Record<string, number>;
  const totalUnits = sum(items);

  const adminLog = {
    ...keys.adminLog(now, pickupId),
    entityType: "AdminLog",
    logType: "PICKUP_VERIFIED",
    status: "VERIFIED",
    refId: pickupId,
    pickupId,
    donorId,
    volunteerId: vol,
    collectionPointId: pickup.collectionPointId,
    pickupAddress: pickup.pickupAddress || "",
    ...(pickup.availabilitySlot ? { availabilitySlot: pickup.availabilitySlot } : {}),
    ...(typeof pickup.lat === "number" ? { lat: pickup.lat } : {}),
    ...(typeof pickup.lng === "number" ? { lng: pickup.lng } : {}),
    items,
    totalUnits,
    otpVerified: true,
    ...(pickup.createdAt ? { requestCreatedAt: pickup.createdAt } : {}),
    ...(pickup.acceptedAt ? { acceptedAt: pickup.acceptedAt } : {}),
    verifiedAt: now,
    deliveredAt: now,
    GSI1PK: `VOL#${vol}`,
    GSI1SK: `LOG#${now}#${pickupId}`,
    GSI2PK: `DONOR#${donorId}`,
    GSI2SK: `LOG#${now}#${pickupId}`,
  };

  const stockTxs = Object.entries(items).map(([k, q]) =>
    receiveStock(pickup.collectionPointId, k, q, now)
  );
  const volunteerTxIndex = 3 + stockTxs.length;

  return transactWithRetry(async () => ({
    items: [
      idemPut(OP, idempotencyKey, pickupId, nowMs),
      {
        Delete: {
          TableName: TABLE,
          Key: keys.pickup(donorId, pickupId),
          ConditionExpression: "(#status = :acc OR #status = :w) AND volunteerId = :vol",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: {
            ":acc": "ACCEPTED",
            ":w": "AWAITING_OTP",
            ":vol": vol,
          },
        },
      },
      {
        Delete: {
          TableName: TABLE,
          Key: keys.notif(donorId, pickupId),
        },
      },
      ...stockTxs,
      {
        Update: {
          TableName: TABLE,
          Key: keys.volunteer(vol),
          UpdateExpression: "ADD activePickups :neg SET updatedAt = :now",
          ConditionExpression: "activePickups >= :one",
          ExpressionAttributeValues: { ":neg": -1, ":one": 1, ":now": now },
        },
      },
      {
        Put: {
          TableName: TABLE,
          Item: adminLog,
          ConditionExpression: "attribute_not_exists(PK)",
        },
      },
    ],
    idemIndex: 0,
    failureMap: {
      1: "PICKUP_ALREADY_CONFIRMED",
      [volunteerTxIndex]: "INVALID_STATE",
    },
    result: { pickupId, status: "VERIFIED", deleted: true, items, adminLog },
    replay: async () => ({ pickupId, status: "VERIFIED", deleted: true, items, adminLog, replayed: true }),
  }));
};