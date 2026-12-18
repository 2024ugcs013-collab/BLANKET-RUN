import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { assertGroup } from "../../shared/auth";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (ev: AppSyncEvent<{ startDate: string; endDate: string }>) => {
  assertGroup(ev, "Admin");
  const dates: string[] = [];
  for (let d = new Date(ev.arguments.startDate); d <= new Date(ev.arguments.endDate); d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
  }

  const pages = await Promise.all(
    dates.map((day) =>
      ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: { ":pk": `LOG#${day}` },
        })
      )
    )
  );

  return pages.flatMap((p) => p.Items || []).sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt));
};