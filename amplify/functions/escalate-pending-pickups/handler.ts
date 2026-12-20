import { ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import {
  ACTIVATION_WINDOW_MS,
  INITIAL_PICKUP_RADIUS_KM,
  isPickupWithinActivationWindow,
} from "../../shared/escalation";

export interface ActivationSummary {
  scanned: number;
  eligible: number;
  activated: number;
  skipped: number;
  cutoffIso: string;
}

export const handler = async (): Promise<ActivationSummary> => {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cutoffIso = new Date(nowMs + ACTIVATION_WINDOW_MS).toISOString();

  let scanned = 0;
  let eligible = 0;
  let activated = 0;
  let skipped = 0;
  let exclusiveStartKey: Record<string, any> | undefined;

  do {
    const page = await ddb.send(
      new ScanCommand({
        TableName: TABLE,
        FilterExpression:
          "entityType = :et AND #status = :open AND (isActivate = :false OR attribute_not_exists(isActivate)) AND (attribute_not_exists(isTimedOut) OR isTimedOut = :false) AND attribute_exists(slotStartAt) AND slotStartAt <= :cutoff",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":et": "PickupRequest",
          ":open": "OPEN",
          ":false": false,
          ":cutoff": cutoffIso,
        },
        ProjectionExpression:
          "donorId, pickupId, slotStartAt, slotEndAt, geohash5, createdAt",
        ExclusiveStartKey: exclusiveStartKey,
      })
    );

    const items = page.Items ?? [];
    scanned += page.ScannedCount ?? items.length;

    for (const item of items) {
      if (
        typeof item.donorId !== "string" ||
        typeof item.pickupId !== "string" ||
        !isPickupWithinActivationWindow(item.slotStartAt, item.slotEndAt, nowMs)
      ) {
        continue;
      }

      eligible += 1;
      const hasGeo =
        typeof item.geohash5 === "string" && typeof item.createdAt === "string";

      try {
        await ddb.send(
          new UpdateCommand({
            TableName: TABLE,
            Key: keys.pickup(item.donorId, item.pickupId),
            UpdateExpression: hasGeo
              ? "SET isActivate = :true, activatedAt = :now, searchRadiusKm = :r, lastExpandedAt = :now, expansionCount = :zero, updatedAt = :now, GSI4PK = :g4pk, GSI4SK = :g4sk"
              : "SET isActivate = :true, activatedAt = :now, searchRadiusKm = :r, lastExpandedAt = :now, expansionCount = :zero, updatedAt = :now",
            ConditionExpression:
              "#status = :open AND (isActivate = :false OR attribute_not_exists(isActivate)) AND (attribute_not_exists(isTimedOut) OR isTimedOut = :false)",
            ExpressionAttributeNames: { "#status": "status" },
            ExpressionAttributeValues: {
              ":true": true,
              ":false": false,
              ":now": nowIso,
              ":r": INITIAL_PICKUP_RADIUS_KM,
              ":zero": 0,
              ":open": "OPEN",
              ...(hasGeo
                ? {
                    ":g4pk": `GEO#${item.geohash5}`,
                    ":g4sk": `PICKUP#${item.createdAt}#${item.pickupId}`,
                  }
                : {}),
            },
          })
        );
        activated += 1;
      } catch (err: any) {
        if (err?.name === "ConditionalCheckFailedException") {
          skipped += 1;
          continue;
        }
        throw err;
      }
    }

    exclusiveStartKey = page.LastEvaluatedKey;
  } while (exclusiveStartKey);

  return { scanned, eligible, activated, skipped, cutoffIso };
};
