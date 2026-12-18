import { assertGroup } from "../../shared/auth";
import { keys } from "../../shared/keys";
import { getPickup } from "../../shared/queries";
import { TABLE, transactWithRetry, TxItem } from "../../shared/lib";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<{ pickupId: string }>) => {
  const donorId = assertGroup(ev, "Donor");
  const { pickupId } = ev.arguments;
  const p = await getPickup(donorId, pickupId);
  const now = new Date().toISOString();

  return transactWithRetry(async () => {
    const items: TxItem[] = [
      {
        Update: {
          TableName: TABLE,
          Key: keys.pickup(donorId, pickupId),
          UpdateExpression: "SET #status = :can, updatedAt = :now REMOVE GSI1PK, GSI1SK, GSI4PK, GSI4SK, otp",
          ConditionExpression: "#status IN (:o, :a, :w)",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: { ":can": "CANCELLED", ":o": "OPEN", ":a": "ACCEPTED", ":w": "AWAITING_OTP", ":now": now },
        },
      },
    ];
    if (p.volunteerId) {
      items.push({
        Update: {
          TableName: TABLE,
          Key: keys.volunteer(p.volunteerId),
          UpdateExpression: "ADD activePickups :neg SET updatedAt = :now",
          ConditionExpression: "activePickups >= :one",
          ExpressionAttributeValues: { ":neg": -1, ":one": 1, ":now": now },
        },
      });
    }
    return { items, failureMap: { 0: "CANNOT_CANCEL_AFTER_CONFIRM" }, result: { pickupId, status: "CANCELLED" } };
  });
};