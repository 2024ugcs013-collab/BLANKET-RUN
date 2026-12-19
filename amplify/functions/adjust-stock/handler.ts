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
  try {
    const res = await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: keys.stock(collectionPointId, itemType),
        UpdateExpression:
          "SET entityType = :et, collectionPointId = :cp, itemType = :it, updatedAt = :now, reservedQuantity = if_not_exists(reservedQuantity, :zero), dispatchedQuantity = if_not_exists(dispatchedQuantity, :zero) ADD availableQuantity :d, totalReceived :d",
        ConditionExpression: delta < 0 ? "availableQuantity >= :min" : undefined,
        ExpressionAttributeValues:
          delta < 0
            ? {
                ":et": "Stock",
                ":cp": collectionPointId,
                ":it": itemType,
                ":zero": 0,
                ":d": delta,
                ":min": -delta,
                ":now": now,
              }
            : {
                ":et": "Stock",
                ":cp": collectionPointId,
                ":it": itemType,
                ":zero": 0,
                ":d": delta,
                ":now": now,
              },
        ReturnValues: "ALL_NEW",
      })
    );
    return res.Attributes;
  } catch (err: any) {
    if (err?.name === "ConditionalCheckFailedException") {
      throw new DomainError("INSUFFICIENT_STOCK");
    }
    throw err;
  }
};