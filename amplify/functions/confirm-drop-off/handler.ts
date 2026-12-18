import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getPickup } from "../../shared/queries";
import { TABLE, transactWithRetry } from "../../shared/lib";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<{ donorId: string; pickupId: string }>) => {
  assertGroup(ev, "Admin");
  const { donorId, pickupId } = ev.arguments;
  const p = await getPickup(donorId, pickupId);
  const now = new Date().toISOString();

  return transactWithRetry(async () => ({
    items: [
      {
        Update: {
          TableName: TABLE,
          Key: keys.pickup(donorId, pickupId),
          UpdateExpression: "SET #status = :d, droppedOffAt = :now, updatedAt = :now, GSI1SK = :g1 REMOVE GSI4PK, GSI4SK",
          ConditionExpression: "#status = :c",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: {
            ":d": "DROPPED_OFF",
            ":c": "CONFIRMED",
            ":now": now,
            ":g1": `PICKUP#DROPPED_OFF#${p.createdAt}#${pickupId}`,
          },
        },
      },
      {
        Update: {
          TableName: TABLE,
          Key: keys.volunteer(p.volunteerId),
          UpdateExpression: "ADD activePickups :neg SET updatedAt = :now",
          ConditionExpression: "activePickups >= :one",
          ExpressionAttributeValues: { ":neg": -1, ":one": 1, ":now": now },
        },
      },
    ],
    failureMap: { 0: "PICKUP_NOT_CONFIRMED" },
    result: { pickupId, status: "DROPPED_OFF" },
  }));
};