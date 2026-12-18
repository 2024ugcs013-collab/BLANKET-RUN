import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getPickup } from "../../shared/queries";
import { TABLE, transactWithRetry } from "../../shared/lib";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<{ donorId: string; pickupId: string }>) => {
  const vol = assertGroup(ev, "Volunteer");
  const { donorId, pickupId } = ev.arguments;
  const p = await getPickup(donorId, pickupId);
  const now = new Date().toISOString();

  return transactWithRetry(async () => ({
    items: [
      {
        Update: {
          TableName: TABLE,
          Key: keys.pickup(donorId, pickupId),
          UpdateExpression:
            "SET #status = :open, volunteerId = :null, updatedAt = :now, GSI4PK = :g4pk, GSI4SK = :g4sk REMOVE GSI1PK, GSI1SK, otp",
          ConditionExpression: "volunteerId = :vol AND (#status = :acc OR #status = :await)",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: {
            ":open": "OPEN",
            ":acc": "ACCEPTED",
            ":await": "AWAITING_OTP",
            ":vol": vol,
            ":null": null,
            ":now": now,
            ":g4pk": `GEO#${p.geohash5}`,
            ":g4sk": `PICKUP#${p.createdAt}#${pickupId}`,
          },
        },
      },
      {
        Update: {
          TableName: TABLE,
          Key: keys.volunteer(vol),
          UpdateExpression: "ADD activePickups :neg SET updatedAt = :now",
          ConditionExpression: "activePickups >= :one",
          ExpressionAttributeValues: { ":neg": -1, ":one": 1, ":now": now },
        },
      },
    ],
    failureMap: { 0: "PICKUP_NOT_RELEASABLE" },
    result: { pickupId, status: "OPEN" },
  }));
};