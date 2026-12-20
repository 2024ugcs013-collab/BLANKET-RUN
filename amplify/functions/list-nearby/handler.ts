import { QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../shared/lib";
import { geoCells, haversineKm } from "../../shared/geo";
import { assertGroup } from "../../shared/auth";
import { AppSyncEvent } from "../../shared/types";

export const handler = async (
  ev: AppSyncEvent<{ lat: number; lng: number; prefix: "CP#" | "REQ#" | "PICKUP#"; radiusKm?: number }>
) => {
  assertGroup(ev, ["Volunteer", "Admin", "Donor", "Shelter"]);
  const { lat, lng, prefix, radiusKm = 15 } = ev.arguments;

  if (prefix === "CP#") {
    const rawItems: Record<string, any>[] = [];
    let lastEvaluatedKey: Record<string, any> | undefined;
    do {
      const result = await ddb.send(
        new ScanCommand({
          TableName: TABLE,
          FilterExpression: "entityType = :cp",
          ExpressionAttributeValues: { ":cp": "CollectionPoint" },
          ExclusiveStartKey: lastEvaluatedKey,
        })
      );
      if (result.Items) rawItems.push(...result.Items);
      lastEvaluatedKey = result.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    const seen = new Set<string>();
    const out: Array<Record<string, any>> = [];
    for (const raw of rawItems) {
      const key = `${raw.PK}#${raw.SK}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (raw.isActive === false) continue;
      const { otp: _removedOtp, ...safe } = raw;
      const hasCoords =
        typeof lat === "number" &&
        typeof lng === "number" &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        typeof safe.lat === "number" &&
        typeof safe.lng === "number" &&
        Number.isFinite(safe.lat) &&
        Number.isFinite(safe.lng);
      const distanceKm = hasCoords ? haversineKm(lat, lng, safe.lat, safe.lng) : 0;
      out.push({ ...safe, distanceKm });
    }

    return out.sort((a, b) => a.distanceKm - b.distanceKm || String(a.name || "").localeCompare(String(b.name || "")));
  }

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
  const nowMs = Date.now();
  for (const raw of rawItems) {
    const key = `${raw.PK}#${raw.SK}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { otp: _removedOtp, ...safe } = raw;
    if (safe.entityType === "PickupRequest") {
      if (safe.isActivate !== true) continue;
      if (safe.slotEndAt && Date.parse(safe.slotEndAt) <= nowMs) continue;
    }
    const distanceKm = haversineKm(lat, lng, safe.lat, safe.lng);
    const allowedRadius =
      safe.entityType === "PickupRequest" && typeof safe.searchRadiusKm === "number"
        ? Math.min(radiusKm, safe.searchRadiusKm)
        : radiusKm;
    if (distanceKm <= allowedRadius) {
      out.push({ ...safe, distanceKm });
    }
  }

  return out.sort((a, b) => a.distanceKm - b.distanceKm);
};