import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import { assertGroup } from "../../shared/auth";
import { ALLOWED_ITEMS } from "../../shared/validation";
import { DomainError } from "../../shared/lib";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<{ collectionPointId: string; itemType: string; delta: number }>) => {
  assertGroup(ev, "Admin");
  const { collectionPointId, itemType, delta } = ev.arguments;
  if (!ALLOWED_ITEMS.has(itemType)) throw new DomainError("INVALID_ITEM_TYPE");

  const now = new Date().toISOString();
  const res = await ddb.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.stock(collectionPointId, itemType),
      UpdateExpression: "ADD availableQuantity :d, totalReceived :d SET updatedAt = :now",
      ConditionExpression: delta < 0 ? "availableQuantity >= :min" : undefined,
      ExpressionAttributeValues: delta < 0 ? { ":d": delta, ":min": -delta, ":now": now } : { ":d": delta, ":now": now },
      ReturnValues: "ALL_NEW",
    })
  );
  return res.Attributes;
};