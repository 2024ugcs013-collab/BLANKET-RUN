import { ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { keys } from "../../shared/keys";
import {
  ESCALATION_WINDOW_MS,
  isPickupWithinEscalationWindow,
} from "../../shared/escalation";

export interface EscalationSummary {
  scanned: number;
  eligible: number;
  escalated: number;
  skipped: number;
  cutoffIso: string;
}

export const handler = async (): Promise<EscalationSummary> => {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cutoffIso = new Date(nowMs + ESCALATION_WINDOW_MS).toISOString();

  let scanned = 0;
  let eligible = 0;
  let escalated = 0;
  let skipped = 0;
  let exclusiveStartKey: Record<string, any> | undefined;

  do {
    const page = await ddb.send(
      new ScanCommand({
        TableName: TABLE,
        FilterExpression:
          "entityType = :et AND #status = :open AND attribute_not_exists(escalatedAt) AND attribute_exists(slotStartAt) AND slotStartAt <= :cutoff",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":et": "PickupRequest",
          ":open": "OPEN",
          ":cutoff": cutoffIso,
        },
        ProjectionExpression: "donorId, pickupId, slotStartAt, slotEndAt",
        ExclusiveStartKey: exclusiveStartKey,
      })
    );

    const items = page.Items ?? [];
    scanned += page.ScannedCount ?? items.length;

    for (const item of items) {
      if (
        typeof item.donorId !== "string" ||
        typeof item.pickupId !== "string" ||
        !isPickupWithinEscalationWindow(item.slotStartAt, item.slotEndAt, nowMs)
      ) {
        continue;
      }

      eligible += 1;
      try {
        await ddb.send(
          new UpdateCommand({
            TableName: TABLE,
            Key: keys.pickup(item.donorId, item.pickupId),
            UpdateExpression:
              "SET isEscalated = :true, escalatedAt = :now, updatedAt = :now",
            ConditionExpression:
              "#status = :open AND attribute_not_exists(escalatedAt)",
            ExpressionAttributeNames: { "#status": "status" },
            ExpressionAttributeValues: {
              ":true": true,
              ":now": nowIso,
              ":open": "OPEN",
            },
          })
        );
        escalated += 1;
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

  return { scanned, eligible, escalated, skipped, cutoffIso };
};
