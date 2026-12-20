import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { geoCells, haversineKm } from "../../shared/geo";
import { assertGroup } from "../../shared/auth";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (
  ev: AppSyncEvent<{ lat: number; lng: number; prefix: "CP#" | "REQ#" | "PICKUP#"; radiusKm?: number }>
) => {
  assertGroup(ev, ["Volunteer", "Admin", "Donor", "Shelter"]);
  const { lat, lng, prefix, radiusKm = 15 } = ev.arguments;
  const cells = geoCells(lat, lng, radiusKm);

  const rawItems: Record<string, any>[] = [];
  for (let i = 0; i < cells.length; i += 30) {
    const chunk = cells.slice(i, i + 30);
    const results = await Promise.all(
      chunk.map((c) =>
        ddb.send(
          new QueryCommand({
            TableName: TABLE,
            IndexName: "GSI4_Geo",
            KeyConditionExpression: "GSI4PK = :pk AND begins_with(GSI4SK, :sk)",
            ExpressionAttributeValues: { ":pk": `GEO#${c}`, ":sk": prefix },
          })
        )
      )
    );
    for (const r of results) {
      if (r.Items) rawItems.push(...r.Items);
    }
  }

  const seen = new Set<string>();
  const out: Array<Record<string, any>> = [];
  for (const raw of rawItems) {
    const key = `${raw.PK}#${raw.SK}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { otp: _removedOtp, ...safe } = raw;
    const distanceKm = haversineKm(lat, lng, safe.lat, safe.lng);
    if (distanceKm <= radiusKm) {
      out.push({ ...safe, distanceKm });
    }
  }

  const nowMs = Date.now();
  const isActivelyRaised = (item: Record<string, any>) =>
    item.entityType === "PickupRequest" &&
    Boolean(item.isEscalated) &&
    (!item.slotEndAt || Date.parse(item.slotEndAt) > nowMs);

  return out.sort((a, b) => {
    const urgDiff = (isActivelyRaised(b) ? 1 : 0) - (isActivelyRaised(a) ? 1 : 0);
    if (urgDiff !== 0) return urgDiff;
    return a.distanceKm - b.distanceKm;
  });
};