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
  const cells = geoCells(lat, lng);

  const results = await Promise.all(
    cells.map((c) =>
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

  return results
    .flatMap((r) => r.Items || [])
    .map((item) => ({ ...item, distanceKm: haversineKm(lat, lng, item.lat, item.lng) }))
    .filter((i) => i.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
};