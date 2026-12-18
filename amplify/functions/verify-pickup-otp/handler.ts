import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getPickup } from "../../shared/queries";
import { TABLE, readIdem, idemPut, receiveStock, transactWithRetry } from "../../shared/lib";
import { checkInlineOtp } from "../../shared/otp";
import { AppSyncEvent } from "../../shared/types";

const OP = "VERIFY_PICKUP";

export const handler = async (ev: AppSyncEvent<{ donorId: string; pickupId: string; otp: string; idempotencyKey: string }>) => {
  const vol = assertGroup(ev, "Volunteer");
  const { donorId, pickupId, otp, idempotencyKey } = ev.arguments;
  if (await readIdem(OP, idempotencyKey)) return getPickup(donorId, pickupId);

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const pickup = await checkInlineOtp(keys.pickup(donorId, pickupId), "PICKUP", pickupId, otp, vol, "AWAITING_OTP", nowMs);

  return transactWithRetry(async () => ({
    items: [
      idemPut(OP, idempotencyKey, pickupId, nowMs),
      {
        Update: {
          TableName: TABLE,
          Key: keys.pickup(donorId, pickupId),
          UpdateExpression:
            "SET #status = :c, confirmedAt = :now, updatedAt = :now, GSI1SK = :g1, GSI4PK = :g4pk, GSI4SK = :g4sk REMOVE otp",
          ConditionExpression: "#status = :w AND volunteerId = :vol",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: {
            ":c": "CONFIRMED",
            ":w": "AWAITING_OTP",
            ":vol": vol,
            ":now": now,
            ":g1": `PICKUP#CONFIRMED#${pickup.createdAt}#${pickupId}`,
            ":g4pk": `CPQ#${pickup.collectionPointId}`,
            ":g4sk": `PICKUP#CONFIRMED#${pickup.createdAt}#${pickupId}`,
          },
        },
      },
      ...Object.entries(pickup.items as Record<string, number>).map(([k, q]) =>
        receiveStock(pickup.collectionPointId, k, q, now)
      ),
    ],
    idemIndex: 0,
    failureMap: { 1: "PICKUP_ALREADY_CONFIRMED" },
    result: { pickupId, status: "CONFIRMED", items: pickup.items },
    replay: () => getPickup(donorId, pickupId),
  }));
};