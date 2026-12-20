import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import { getPickup } from "../../shared/queries";
import {
  buildPickupTimeoutMessage,
  getNextPickupRadius,
  INITIAL_PICKUP_RADIUS_KM,
  isPickupWindowExpired,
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

  if (pickup.status !== "OPEN" || pickup.isActivate !== true) {
    await deletePickupRadiusExpansion(pickupId);
    return { stopped: true, reason: "INACTIVE_OR_NOT_OPEN" };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (isPickupWindowExpired(pickup.slotStartAt, pickup.slotEndAt, nowMs)) {
    const timeoutMessage = buildPickupTimeoutMessage(pickup.availabilitySlot);
    try {
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: keys.pickup(donorId, pickupId),
          UpdateExpression:
            "SET isActivate = :false, isTimedOut = :true, timedOutAt = :now, timeoutMessage = :msg, updatedAt = :now REMOVE GSI4PK, GSI4SK",
          ConditionExpression: "#status = :open AND isActivate = :true",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: {
            ":false": false,
            ":true": true,
            ":now": nowIso,
            ":msg": timeoutMessage,
            ":open": "OPEN",
          },
        })
      );
      await deletePickupRadiusExpansion(pickupId);
      return { timedOut: true, pickupId, isActivate: false };
    } catch (err: any) {
      if (err?.name === "ConditionalCheckFailedException") {
        await deletePickupRadiusExpansion(pickupId);
        return { skipped: true, reason: "CONCURRENT_STATE_CHANGE" };
      }
      throw err;
    }
  }

  const currentRadius =
    typeof pickup.searchRadiusKm === "number"
      ? pickup.searchRadiusKm
      : INITIAL_PICKUP_RADIUS_KM;
  const nextRadius = getNextPickupRadius(currentRadius);

  if (nextRadius === null) {
    return { holdingAtMaxRadius: true, searchRadiusKm: currentRadius };
  }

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

  return { pickupId, previousRadiusKm: currentRadius, searchRadiusKm: nextRadius };
};
