import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, DomainError, TABLE } from "../../shared/lib";
import { assertGroup } from "../../shared/auth";
import { AppSyncEvent } from "../../shared/types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 62;

export const handler = async (ev: AppSyncEvent<{ startDate: string; endDate: string }>) => {
  assertGroup(ev, "Admin");
  const { startDate, endDate } = ev.arguments;
  if (!DATE_RE.test(startDate) || !DATE_RE.test(endDate) || startDate > endDate) {
    throw new DomainError("INVALID_PROFILE_INPUT");
  }

  const dates: string[] = [];
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    if (dates.length >= MAX_RANGE_DAYS) {
      throw new DomainError("INVALID_PROFILE_INPUT");
    }
    dates.push(d.toISOString().slice(0, 10));
  }

  const pages = await Promise.all(
    dates.map((day) =>
      ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: { ":pk": `LOG#${day}` },
          ScanIndexForward: false,
        })
      )
    )
  );

  return pages
    .flatMap((p) => p.Items || [])
    .sort((a, b) =>
      String(b.verifiedAt || b.deliveredAt || "").localeCompare(
        String(a.verifiedAt || a.deliveredAt || "")
      )
    );
};