import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import { getPickup } from "../../shared/queries";
import {
  getNextPickupRadius,
  INITIAL_PICKUP_RADIUS_KM,
  MAX_PICKUP_RADIUS_KM,
} from "../../shared/escalation";
import { deletePickupRadiusExpansion } from "../../shared/scheduler";

export const handler = async (ev: { donorId: string; pickupId: string }) => {
  const { donorId, pickupId } = ev ?? {};
  if (!donorId || !pickupId) return { skipped: true };

  let pickup: Record<string, any>;
  try {
    pickup = await getPickup(donorId, pickupId);
  } catch (err: any) {
    if (err?.code === "PICKUP_NOT_FOUND") {
      await deletePickupRadiusExpansion(pickupId);
      return { stopped: true, reason: "PICKUP_NOT_FOUND" };
    }
    throw err;
  }

  const nowMs = Date.now();
  const expired =
    typeof pickup.slotEndAt === "string" && Date.parse(pickup.slotEndAt) <= nowMs;
  if (pickup.status !== "OPEN" || pickup.isActivate !== true || expired) {
    await deletePickupRadiusExpansion(pickupId);
    return { stopped: true, reason: expired ? "SLOT_EXPIRED" : "INACTIVE_OR_NOT_OPEN" };
  }

  const currentRadius =
    typeof pickup.searchRadiusKm === "number"
      ? pickup.searchRadiusKm
      : INITIAL_PICKUP_RADIUS_KM;
  const nextRadius = getNextPickupRadius(currentRadius);

  if (nextRadius === null) {
    await deletePickupRadiusExpansion(pickupId);
    return { stopped: true, reason: "MAX_RADIUS_REACHED", searchRadiusKm: currentRadius };
  }

  const nowIso = new Date(nowMs).toISOString();
  try {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: keys.pickup(donorId, pickupId),
        UpdateExpression:
          "SET searchRadiusKm = :next, lastExpandedAt = :now, updatedAt = :now ADD expansionCount :one",
        ConditionExpression:
          "#status = :open AND isActivate = :true AND (attribute_not_exists(searchRadiusKm) OR searchRadiusKm = :cur)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":next": nextRadius,
          ":now": nowIso,
          ":one": 1,
          ":open": "OPEN",
          ":true": true,
          ":cur": currentRadius,
        },
      })
    );
  } catch (err: any) {
    if (err?.name === "ConditionalCheckFailedException") {
      const latest = await getPickup(donorId, pickupId).catch(() => null);
      if (!latest || latest.status !== "OPEN" || latest.isActivate !== true) {
        await deletePickupRadiusExpansion(pickupId);
      }
      return { skipped: true, reason: "CONCURRENT_STATE_CHANGE" };
    }
    throw err;
  }

  if (nextRadius >= MAX_PICKUP_RADIUS_KM) {
    await deletePickupRadiusExpansion(pickupId);
  }

  return { pickupId, previousRadiusKm: currentRadius, searchRadiusKm: nextRadius };
};
